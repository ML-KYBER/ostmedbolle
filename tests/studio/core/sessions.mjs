import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { emptyFolder } from '../../support/server.mjs';
import { call, check, data, driver, failure, fresh, setOffset, shared } from './common.mjs';

const begin = async cookie => {
  const response = await call('test-begin', {
    method: 'POST',
    body: { medlem: shared.login.medlem, passkey: shared.login.passkey },
    cookie,
  });
  return [response, String(response.headers['set-cookie'] ?? '')];
};

async function sessionsAndStepUpExpire() {
  check('session: no cookie is 401', failure(await call('test-ind'), 401, 'ind'));
  check(
    'session: a made-up cookie is 401',
    failure(
      await call('test-ind', { cookie: crypto.randomBytes(32).toString('base64url') }),
      401,
      'ind',
    ),
  );
  const files = ['studio.sqlite', 'studio.sqlite-wal', 'studio.sqlite-shm']
    .map(name => path.join(data, name))
    .filter(file => fs.existsSync(file));
  const raw = Buffer.from(shared.login.cookie, 'base64url');
  check(
    'session: the token is nowhere in the database files',
    files.length > 0 &&
      files.every(file => {
        const bytes = fs.readFileSync(file);
        return !bytes.includes(shared.login.cookie) && !bytes.includes(raw);
      }),
  );
  let session = fresh();
  setOffset(1000);
  const slide = [(await call('test-ind', { cookie: session.cookie })).status];
  setOffset(2700);
  slide.push((await call('test-ind', { cookie: session.cookie })).status);
  check(
    'session: use keeps it alive',
    slide.every(status => status === 200),
    slide,
  );
  setOffset(2700 + 1801);
  check(
    'session: idle over 30 minutes is 401',
    failure(await call('test-ind', { cookie: session.cookie }), 401, 'ind'),
  );
  fs.rmSync(path.join(data, 'test-offset'));
  session = fresh();
  const steps = [];
  for (let offset = 1700; offset <= 43200; offset += 1700) {
    setOffset(offset);
    steps.push((await call('test-ind', { cookie: session.cookie })).status);
  }
  setOffset(44200);
  check(
    'session: alive until 12 hours',
    steps.every(status => status === 200),
    steps,
  );
  check(
    'session: 12 hours at most',
    failure(await call('test-ind', { cookie: session.cookie }), 401, 'ind'),
  );
  fs.rmSync(path.join(data, 'test-offset'));
  session = fresh();
  check(
    'stepup: fresh login passes',
    (await call('test-trin', { cookie: session.cookie })).status === 200,
  );
  setOffset(301);
  check(
    'stepup: over 300 seconds is 403 trin',
    failure(await call('test-trin', { cookie: session.cookie }), 403, 'trin', { handling: 'ret' }),
  );
  check(
    'stepup: mark',
    (
      await call('test-mark', {
        method: 'POST',
        body: { handling: 'ret' },
        cookie: session.cookie,
      })
    ).status === 200,
  );
  check(
    'stepup: passes after mark',
    (await call('test-trin', { cookie: session.cookie })).status === 200,
  );
  check('stepup: no session is 401', failure(await call('test-trin'), 401, 'ind'));
  fs.rmSync(path.join(data, 'test-offset'));
  let begun;
  [begun, shared.line] = await begin(shared.login.cookie);
  shared.token = /^studio=([A-Za-z0-9_-]{43}); /.exec(shared.line)?.[1];
  check(
    'cookie: test mode attributes',
    begun.status === 200 &&
      shared.line === `studio=${shared.token}; Max-Age=43200; Path=/; HttpOnly; SameSite=Strict`,
    shared.line,
  );
}

/** A Face ID counts for what it was asked for, and once only for what cannot be taken back. */
async function aConfirmationIsForOneThing() {
  const { cookie } = fresh();
  const mark = handling => call('test-mark', { method: 'POST', body: { handling }, cookie });
  const editing = async () => (await call('test-trin', { cookie })).status;
  const once = () => call('test-en-gang', { method: 'POST', body: {}, cookie });
  const isAsked = reply => failure(reply, 403, 'trin', { handling: 'skift' });

  check('stepup: a fresh login is not enough for a one-time action', isAsked(await once()));
  await mark('ret');
  check('stepup: nor is one for editing', isAsked(await once()));
  await mark('adgang');
  check('stepup: nor is one for another one-time action', isAsked(await once()));
  check('stepup: and that one is not good for editing', (await editing()) === 403);
  await mark('skift');
  const both = await Promise.all([once(), once()]);
  check(
    'stepup: the right one is good for one request',
    both
      .map(reply => reply.status)
      .sort()
      .join() === '200,403',
  );
  check('stepup: editing may go on after it', (await editing()) === 200);
  driver(data, 'sql', { sql: 'UPDATE session SET handling = NULL' });
  check('stepup: a session from before the kinds has to confirm', (await editing()) === 403);
}

async function cookiesAndTokensAreStrict() {
  check('cookie: no Domain, no Secure on the test server', !/domain|secure/i.test(shared.line));
  check('session: new token at login', shared.token && shared.token !== shared.login.cookie);
  check(
    'session: the old token is gone',
    failure(await call('test-ind', { cookie: shared.login.cookie }), 401, 'ind'),
  );
  const [, secondLine] = await begin(shared.token);
  const second = /^studio=([A-Za-z0-9_-]{43}); /.exec(secondLine)?.[1];
  check(
    'session: another new token',
    second &&
      second !== shared.token &&
      (await call('test-ind', { cookie: second })).status === 200,
  );
  const ended = await call('test-end', { method: 'POST', body: {}, cookie: second });
  check(
    'session: end clears the cookie',
    ended.status === 200 &&
      String(ended.headers['set-cookie']).startsWith(
        'studio=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict',
      ),
    ended.headers['set-cookie'],
  );
  check('session: ended is 401', failure(await call('test-ind', { cookie: second }), 401, 'ind'));
  const production = driver(data, 'cookie');
  check(
    'cookie: production attributes',
    production.linje ===
      '__Host-studio=vaerdi; Max-Age=43200; Path=/; HttpOnly; SameSite=Strict; Secure',
    production,
  );
  const begins = driver(data, 'session-begin');
  check(
    'session: session_begin gives a new token and drops the old row',
    begins.ny === true &&
      begins.raekker === 1 &&
      begins.foerste === begins.medlem &&
      begins.gammel === null,
    begins,
  );
  const given = driver(data, 'hold-pak', { passkey: '1234567890123456' });
  check(
    'team key: a device whose id is only digits gets it too',
    given.fejl === null && given.hold === 'boks',
    given,
  );

  setOffset(61 - (Math.floor(Date.now() / 1000) % 60));
  const limited = [];
  for (let i = 0; i < 4; i++) limited.push(await call('test-graense'));
  const last = limited[3];
  check(
    'limits: three pass',
    limited.slice(0, 3).every(r => r.status === 200),
    limited.map(r => r.status),
  );
  check(
    'limits: the fourth is 429 with vent',
    last.status === 429 &&
      last.json?.fejl === 'ofte' &&
      Number.isInteger(last.json?.vent) &&
      last.json.vent >= 1 &&
      last.json.vent <= 60 &&
      Object.keys(last.json).length === 3,
    last.text,
  );
  fs.rmSync(path.join(data, 'test-offset'));

  const vectorData = emptyFolder('studio-core-vector-');
  fs.mkdirSync(path.join(vectorData, 'noegler'), { mode: 0o700 });
  fs.writeFileSync(path.join(vectorData, 'noegler/master-1.key'), '09'.repeat(32), { mode: 0o600 });
  const vector = driver(vectorData, 'vektor');
  check(
    'vectors: subkey 1',
    vector.felt === '227527cf7fe98871e5a95e3f497b1f078675bc13e56c62134b44c3a513ddd33c',
    vector,
  );
  check(
    'vectors: lookup key',
    vector.opslag === '109a3c815fd7738813ad3a9507f4ec5d8cf13cd8ec8953b57c40b1a26c8a1d64',
    vector,
  );

  shared.work = emptyFolder('studio-core-work-');
  const values =
    '[null,true,false,0,-7,9007199254740993,1.0,0.1,-2.5e-300,"","bolle æøå 🧀","\\u0000\\n\\"",[],{"a":1},[1,[2,{"b":null}]],{"x":{"y":[1.5,"z"]}}]';
  const sealed = driver(shared.work, 'segl', { json: values });
  check(
    'sealing: every JSON type round-trips',
    sealed.resultater?.length === 16 && sealed.resultater.every(r => r.ens === true),
    sealed,
  );
  check('sealing: binary is refused', sealed.binaer_afvist === true);
  shared.broken = driver(shared.work, 'segl-brud');
}

export async function sessionsAreSealed() {
  await sessionsAndStepUpExpire();
  await cookiesAndTokensAreStrict();
  await aConfirmationIsForOneThing();
}
