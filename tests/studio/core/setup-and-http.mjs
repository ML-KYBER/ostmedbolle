import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../support/paths.mjs';
import { emptyFolder } from '../../support/server.mjs';
import {
  call,
  check,
  data,
  driver,
  failure,
  filler,
  nest,
  php,
  request,
  serverLog,
  shared,
  site,
} from './common.mjs';

export async function theSetupAndSchema() {
  const first = await Promise.all(Array.from({ length: 8 }, () => call('puls')));
  check(
    'setup: 8 parallel first requests answer',
    first.every(r => r.status === 200 && r.json?.ok === true),
    first.map(r => r.text),
  );
  check(
    'puls: pq and moduler',
    first.every(r => r.json?.pq === true && r.json?.moduler === true),
    first[0].json,
  );
  const keyFiles = fs.readdirSync(path.join(data, 'noegler'));
  check('setup: one key file', keyFiles.length === 1 && keyFiles[0] === 'master-1.key', keyFiles);
  const schema = driver(data, 'sql', {
    sql: "SELECT (SELECT COUNT(*) FROM meta WHERE k = 'schema') AS s, (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table') AS t",
  });
  check(
    'setup: one schema with every table',
    schema.raekker?.[0]?.s === 1 && schema.raekker?.[0]?.t === 16,
    schema,
  );
  const oldData = emptyFolder('studio-core-skema-');
  const downgraded = driver(oldData, 'skema-1');
  const upgraded = driver(oldData, 'skema-op');
  check(
    'schema: a version 1 database is brought to version 2 in one step, both chains whole',
    downgraded.ok === true &&
      upgraded.skema === 2 &&
      upgraded.kolonner === true &&
      upgraded.aabne === 3 &&
      upgraded.hel === true &&
      upgraded.ny === 4 &&
      upgraded.stadig === true,
    { downgraded, upgraded },
  );
  const modes = [];
  const walk = dir => {
    modes.push([dir, fs.statSync(dir).mode & 0o777]);
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else modes.push([full, fs.statSync(full).mode & 0o777]);
    }
  };
  walk(data);
  check(
    'setup: folders 700, files 600',
    modes.every(([file, mode]) => mode === (fs.statSync(file).isDirectory() ? 0o700 : 0o600)),
    modes.map(([f, m]) => [path.relative(data, f), m.toString(8)]),
  );
  check(
    'setup: no error in the server log',
    !/studio:/.test(
      serverLog.replace(/studio: springer over actions\/zz-(kaputt|forkert)\.php[^\n]*/g, ''),
    ),
    serverLog,
  );

  shared.puls = await call('puls');
}

async function headersAndOriginsAreChecked() {
  check(
    'http: json headers',
    shared.puls.headers['content-type'] === 'application/json; charset=utf-8' &&
      /no-store/.test(shared.puls.headers['cache-control']) &&
      shared.puls.headers['x-content-type-options'] === 'nosniff',
    shared.puls.headers,
  );
  const put = await call('puls', { method: 'PUT' });
  check(
    'http: PUT is 405',
    put.status === 405 && (put.json === null || put.json.fejl === 'metode'),
    put.text,
  );
  check('http: route method must match', failure(await call('test-ekko'), 405, 'metode'));
  check('http: unknown h', failure(await call('finnes-ikke'), 404, 'mangler'));
  check('http: h with capitals', failure(await call('PULS'), 404, 'mangler'));
  check('http: h too short', failure(await call('p'), 404, 'mangler'));
  check('http: no h', failure(await request('x=1'), 404, 'mangler'));
  check('http: h as array', failure(await request('h[]=puls'), 404, 'mangler'));
  check(
    'http: missing Sec-Fetch-Site',
    failure(await call('puls', { headers: { 'Sec-Fetch-Site': null } }), 403, 'oprindelse'),
  );
  check(
    'http: wrong Sec-Fetch-Site',
    failure(await call('puls', { headers: { 'Sec-Fetch-Site': 'cross-site' } }), 403, 'oprindelse'),
  );
  check(
    'http: same-site is not enough',
    failure(await call('puls', { headers: { 'Sec-Fetch-Site': 'same-site' } }), 403, 'oprindelse'),
  );
  const echo = await call('test-ekko', { method: 'POST', body: { a: [1, { b: 'æø' }] } });
  check('http: a good POST', echo.status === 200 && echo.json?.ekko?.a?.[1]?.b === 'æø', echo.text);
  check(
    'http: missing Origin',
    failure(
      await call('test-ekko', { method: 'POST', body: {}, headers: { Origin: null } }),
      403,
      'oprindelse',
    ),
  );
  check(
    'http: wrong Origin',
    failure(
      await call('test-ekko', {
        method: 'POST',
        body: {},
        headers: { Origin: 'http://localhost:1' },
      }),
      403,
      'oprindelse',
    ),
  );
  check(
    'http: Origin before type',
    failure(
      await call('test-ekko', {
        method: 'POST',
        body: {},
        headers: { Origin: 'https://evil.example', 'Content-Type': 'text/plain' },
      }),
      403,
      'oprindelse',
    ),
  );
}

async function bodiesAreChecked() {
  check(
    'http: wrong type',
    failure(
      await call('test-ekko', {
        method: 'POST',
        body: '{}',
        headers: { 'Content-Type': 'text/plain' },
      }),
      415,
      'type',
    ),
  );
  check(
    'http: json lookalike type',
    failure(
      await call('test-ekko', {
        method: 'POST',
        body: '{}',
        headers: { 'Content-Type': 'application/jsonp' },
      }),
      415,
      'type',
    ),
  );
  check(
    'http: 65,536 bytes pass',
    (await call('test-ekko', { method: 'POST', body: filler(65536) })).status === 200,
  );
  check(
    'http: 65,537 bytes',
    failure(await call('test-ekko', { method: 'POST', body: filler(65537) }), 413, 'stor'),
  );
  check(
    'http: 8 levels pass',
    (await call('test-ekko', { method: 'POST', body: nest(8) })).status === 200,
  );
  check(
    'http: 9 levels',
    failure(await call('test-ekko', { method: 'POST', body: nest(9) }), 400, 'format'),
  );
  check(
    'http: array instead of object',
    failure(await call('test-ekko', { method: 'POST', body: '[1,2]' }), 400, 'format'),
  );
  check(
    'http: broken json',
    failure(await call('test-ekko', { method: 'POST', body: '{"a":' }), 400, 'format'),
  );
  const thrown = await call('test-kast');
  check(
    'http: exception is 500 server and nothing else',
    failure(thrown, 500, 'server'),
    thrown.text,
  );
  check('actions: a broken file is skipped', failure(await call('kaputt'), 404, 'mangler'));
  check('actions: a wrong shape is skipped', failure(await call('forkert'), 404, 'mangler'));

  const made = php(path.join(ROOT, 'tests/support/studio-session.php'), ['--json'], {
    STUDIO_TEST: '1',
    STUDIO_DATA: data,
    STUDIO_APP: path.join(site, 'app'),
  });
  shared.login = JSON.parse(made.stdout);
  const inside = await call('test-ind', { cookie: shared.login.cookie });
  check(
    'session: the cookie opens the session',
    inside.status === 200 &&
      inside.json.session.medlem === shared.login.medlem &&
      inside.json.session.udloeber > 0,
    inside.text,
  );
}

export async function httpIsStrict() {
  await headersAndOriginsAreChecked();
  await bodiesAreChecked();
}
