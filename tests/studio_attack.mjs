import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SoftAuthenticator } from './studio_authenticator.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildName = process.env.STUDIO_BUILD ?? 'studio/dist';
const build = path.resolve(root, buildName);
const port = Number(process.env.STUDIO_PORT ?? /dist-(\d+)$/.exec(buildName)?.[1] ?? 8793);
const origin = `http://localhost:${port}`;
const started = Date.now();

let passed = 0;
let failed = 0;
const table = new Map();
function check(name, condition, detail) {
  const group = name.split(':')[0];
  const row = table.get(group) ?? { ok: 0, fail: 0 };
  if (condition) {
    passed++;
    row.ok++;
  } else {
    failed++;
    row.fail++;
    console.log(
      `fail: ${name}${detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 400)}`,
    );
  }
  table.set(group, row);
}

if (!fs.existsSync(path.join(build, 'app/start.php'))) {
  console.log(`no build in ${buildName}`);
  console.log('ok 0, fail 1');
  process.exit(1);
}

const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-attack-'));
const appFolder = path.join(build, 'app');
const baseEnv = {
  ...process.env,
  STUDIO_DATA: data,
  STUDIO_TEST: '1',
  STUDIO_PORT: String(port),
  STUDIO_NODE: process.execPath,
};
delete baseEnv.STUDIO_TEST_STOP;

const admin = (args, env = baseEnv) =>
  spawnSync('php', [path.join(appFolder, 'studio_admin.php'), ...args], { encoding: 'utf8', env });
const phpRaw = (code, args = []) =>
  spawnSync('php', ['-r', 'require getenv("STUDIO_APP") . "/start.php"; ' + code, '--', ...args], {
    encoding: 'utf8',
    env: { ...baseEnv, STUDIO_APP: appFolder },
    maxBuffer: 64 * 1024 * 1024,
  });
function phpRun(code, args = []) {
  const result = phpRaw(code, args);
  try {
    return JSON.parse(result.stdout);
  } catch {
    return { phpFejl: (result.stderr || result.stdout).slice(0, 400) };
  }
}
const sql = (query, params = []) =>
  phpRun('echo json_encode(db_run($argv[1], json_decode($argv[2], true))->fetchAll());', [
    query,
    JSON.stringify(params),
  ]);
const clearLimits = () => sql('DELETE FROM forsoeg');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const portOpen = () =>
  new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', () => resolve(socket.end() && true));
    socket.on('error', () => resolve(false));
  });

if (await portOpen()) {
  console.log(`port ${port} is busy`);
  console.log('ok 0, fail 1');
  process.exit(1);
}

const mint = name => {
  const result = spawnSync('php', [path.join(root, 'tests/studio_session.php'), '--json', name], {
    encoding: 'utf8',
    env: { ...baseEnv, STUDIO_APP: appFolder },
  });
  return JSON.parse(result.stdout);
};
const memberA = mint('Test A');
const memberB = mint('Test B');
const memberStale = mint('Test A');
sql('UPDATE session SET trin = trin - 400 WHERE medlem = ?', [memberStale.medlem]);
const A = memberA.cookie;
const B = memberB.cookie;
const stale = memberStale.cookie;
const secrets = new Set([A, B, stale]);
const ed = crypto.generateKeyPairSync('ed25519');
const ml = crypto.generateKeyPairSync('ml-dsa-87');
const edPublic = Buffer.from(ed.publicKey.export({ format: 'jwk' }).x, 'base64url').toString(
  'base64url',
);
const mlPublic = ml.publicKey.export({ format: 'raw-public' }).toString('base64url');
phpRun(
  "tx(static function () { db_run('INSERT INTO hold (nr, ed, ml, medlem, oprettet) VALUES (1, ?, ?, ?, ?)', [seal('hold', 'ed', '1', $GLOBALS['argv'][1]), seal('hold', 'ml', '1', $GLOBALS['argv'][2]), $GLOBALS['argv'][3], now()]); foreach (array_slice($GLOBALS['argv'], 4) as $p) { db_run('INSERT INTO e2e (passkey, x, k, sk, hold, hold_nr, oprettet) VALUES (?, ?, ?, ?, ?, 1, ?)', [$p, seal('e2e', 'x', $p, b64u(random_bytes(32))), seal('e2e', 'k', $p, b64u(random_bytes(1568))), seal('e2e', 'sk', $p, b64u(random_bytes(125))), seal('e2e', 'hold', $p, b64u(random_bytes(1661))), now()]); } }); echo '1';",
  [edPublic, mlPublic, memberA.medlem, memberA.passkey, memberB.passkey, memberStale.passkey],
);

const server = spawn(
  'php',
  [
    '-S',
    `127.0.0.1:${port}`,
    '-t',
    path.join(build, 'public'),
    path.join(root, 'tests/studio_router.php'),
  ],
  {
    env: { ...baseEnv, PHP_CLI_SERVER_WORKERS: '4' },
    stdio: ['ignore', 'ignore', 'pipe'],
    detached: true,
  },
);
const serverLog = [];
server.stderr.on('data', chunk => {
  for (const text of String(chunk).split('\n'))
    if (/studio:|Fatal|Warning|Notice|Deprecated|Uncaught/.test(text))
      serverLog.push(text.slice(0, 300));
});
for (let i = 0; i < 100 && !(await portOpen()); i++) await pause(100);

const answers = [];
function raw(target, { method = 'GET', headers = {}, body } = {}) {
  return new Promise(resolve => {
    const clean = Object.fromEntries(Object.entries(headers).filter(([, v]) => v !== null));
    const begun = process.hrtime.bigint();
    const req = http.request(
      { host: '127.0.0.1', port, path: target, method, headers: clean },
      res => {
        const parts = [];
        res.on('data', part => parts.push(part));
        res.on('end', () => {
          const ms = Number(process.hrtime.bigint() - begun) / 1e6;
          const text = Buffer.concat(parts).toString();
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          const answer = {
            target,
            method,
            status: res.statusCode,
            headers: res.headers,
            text,
            json,
            ms,
          };
          answers.push(answer);
          resolve(answer);
        });
      },
    );
    req.on('error', error => {
      const answer = {
        target,
        status: 0,
        headers: {},
        text: `${method} ${error.code}`,
        json: null,
        ms: 0,
      };
      answers.push(answer);
      resolve(answer);
    });
    if (body !== undefined) req.write(body);
    req.end();
  });
}
function request(query, { method = 'GET', body, rawBody, cookie, headers = {} } = {}) {
  const head = { 'User-Agent': 'bollekort-build/1.0', 'Sec-Fetch-Site': 'same-origin' };
  if (method === 'POST') {
    head.Origin = origin;
    head['Content-Type'] = 'application/json';
  }
  if (cookie) head.Cookie = `studio=${cookie}`;
  const payload = rawBody ?? (body === undefined ? undefined : JSON.stringify(body));
  return raw(`/api.php?${query}`, { method, headers: { ...head, ...headers }, body: payload });
}
const get = (h, query = '', cookie = A, headers) =>
  request(`h=${h}${query ? '&' + query : ''}`, { cookie, headers });
const post = (h, body, cookie = A, headers) =>
  request(`h=${h}`, { method: 'POST', body, cookie, headers });
const refused = (r, status, code, field) =>
  r.status === status &&
  r.json?.ok === false &&
  r.json.fejl === code &&
  (field === undefined || r.json.felt === field);
const brief = r => `${r.status} ${r.text.slice(0, 160)}`;

const routes = [];
for (const file of fs
  .readdirSync(path.join(appFolder, 'actions'))
  .filter(f => f.endsWith('.php'))) {
  const source = fs.readFileSync(path.join(appFolder, 'actions', file), 'utf8');
  const pattern =
    /^ {4}'([a-z-]{2,24})' => \[\s*'method' => '(GET|POST)',\s*'needs' => (null|'session'|'stepup'),\s*'limit' => (null|\['([a-z-]+)', (\d+), (\d+)\])/gm;
  for (const m of source.matchAll(pattern))
    routes.push({ h: m[1], method: m[2], needs: m[3] === 'null' ? null : m[3].slice(1, -1), file });
}

try {
  check('routes: found in actions', routes.length >= 34, routes.length);
  for (const known of ['hold-retur', 'aftryk-gem', 'sikkerhed', 'logbog', 'udgiv-slut', 'ud']) {
    check(
      `routes: ${known} is in the table`,
      routes.some(r => r.h === known),
    );
  }

  for (const route of routes) {
    const { h, method, needs } = route;
    const other = method === 'GET' ? 'POST' : 'GET';
    const wrong = await request(`h=${h}`, {
      method: other,
      body: other === 'POST' ? {} : undefined,
      cookie: A,
    });
    check(`method: ${h} as ${other} is 405 metode`, refused(wrong, 405, 'metode'), brief(wrong));
    const query = `h=${h}`;
    const body = method === 'POST' ? {} : undefined;
    const noFetch = await request(query, {
      method,
      body,
      cookie: A,
      headers: { 'Sec-Fetch-Site': null },
    });
    check(
      `fetch-site: ${h} without Sec-Fetch-Site is 403`,
      refused(noFetch, 403, 'oprindelse'),
      brief(noFetch),
    );
    const cross = await request(query, {
      method,
      body,
      cookie: A,
      headers: { 'Sec-Fetch-Site': 'cross-site' },
    });
    check(`fetch-site: ${h} cross-site is 403`, refused(cross, 403, 'oprindelse'), brief(cross));
    const sameSite = await request(query, {
      method,
      body,
      cookie: A,
      headers: { 'Sec-Fetch-Site': 'same-site' },
    });
    check(
      `fetch-site: ${h} same-site is 403`,
      refused(sameSite, 403, 'oprindelse'),
      brief(sameSite),
    );
    const none = await request(query, {
      method,
      body,
      cookie: A,
      headers: { 'Sec-Fetch-Site': 'none' },
    });
    check(
      `fetch-site: ${h} none (typed address) is 403`,
      refused(none, 403, 'oprindelse'),
      brief(none),
    );
    if (method === 'POST') {
      for (const bad of [
        'https://evil.example',
        `${origin}.evil.example`,
        'null',
        `http://127.0.0.1:${port}`,
        `${origin}/`,
      ]) {
        const r = await request(query, { method, body, cookie: A, headers: { Origin: bad } });
        check(`origin: ${h} with Origin ${bad} is 403`, refused(r, 403, 'oprindelse'), brief(r));
      }
      const noOrigin = await request(query, { method, body, cookie: A, headers: { Origin: null } });
      check(
        `origin: ${h} without Origin is 403`,
        refused(noOrigin, 403, 'oprindelse'),
        brief(noOrigin),
      );
      const form = await request(query, {
        method,
        rawBody: 'a=1',
        cookie: A,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      check(`type: ${h} as a form post is 415`, refused(form, 415, 'type'), brief(form));
      const plain = await request(query, {
        method,
        rawBody: '{}',
        cookie: A,
        headers: { 'Content-Type': 'text/plain' },
      });
      check(`type: ${h} as text/plain is 415`, refused(plain, 415, 'type'), brief(plain));
    }
    if (needs) {
      for (const [label, cookie] of [
        ['no cookie', null],
        ['a made-up cookie', crypto.randomBytes(32).toString('base64url')],
        ['a cookie with quotes', `"${crypto.randomBytes(8).toString('hex')}'--`],
      ]) {
        const r = await request(query, { method, body, cookie });
        check(`session: ${h} with ${label} is 401 ind`, refused(r, 401, 'ind'), brief(r));
      }
    }
    if (needs === 'stepup') {
      const r = await request(query, { method, body: {}, cookie: stale });
      check(
        `step-up: ${h} with a Face ID 400 s old is 403 trin`,
        refused(r, 403, 'trin'),
        brief(r),
      );
    }
  }

  const before = sql('SELECT COUNT(*) AS n FROM sted')[0].n;
  for (const [label, headers, method] of [
    ['X-HTTP-Method-Override POST on GET', { 'X-HTTP-Method-Override': 'POST' }, 'GET'],
    ['X-HTTP-Method POST on GET', { 'X-HTTP-Method': 'POST' }, 'GET'],
    ['X-Method-Override POST on GET', { 'X-Method-Override': 'POST' }, 'GET'],
  ]) {
    const r = await request('h=sted-gem', { method, cookie: A, headers });
    check(`override: ${label} still 405`, refused(r, 405, 'metode'), brief(r));
  }
  const queryOverride = await request('h=sted-gem&_method=POST', { cookie: A });
  check(
    'override: _method=POST in the query still 405',
    refused(queryOverride, 405, 'metode'),
    brief(queryOverride),
  );
  const overridePost = await request('h=steder', {
    method: 'POST',
    body: {},
    cookie: A,
    headers: { 'X-HTTP-Method-Override': 'GET' },
  });
  check(
    'override: POST steder with override GET still 405',
    refused(overridePost, 405, 'metode'),
    brief(overridePost),
  );
  for (const verb of ['PUT', 'DELETE', 'PATCH', 'OPTIONS', 'TRACE']) {
    const r = await request('h=sted-gem', { method: verb, cookie: A, headers: { Origin: origin } });
    check(`override: ${verb} on api.php is refused`, r.status === 405 || r.status === 0, brief(r));
  }
  check('override: nothing was written', sql('SELECT COUNT(*) AS n FROM sted')[0].n === before);

  for (const h of [
    '../start',
    '..%2Fstart',
    'HJEM',
    'hjem%00',
    'hjem%0a',
    'hjem/',
    '%2e%2e',
    'start.php',
    'a',
    'x'.repeat(25),
    'hj%D0%B5m',
    'test-ind',
    'test-session',
    '',
  ]) {
    const r = await request(`h=${h}`, { cookie: A });
    check(`path: h=${h.slice(0, 30)} is 404 mangler`, refused(r, 404, 'mangler'), brief(r));
  }
  const arrayH = await request('h[]=hjem', { cookie: A });
  check('path: h[]=hjem is 404 mangler', refused(arrayH, 404, 'mangler'), brief(arrayH));
  for (const format of [
    '../../app/config.php',
    '..%2F..%2Fapp%2Fconfig',
    'csv%00.php',
    'CSV',
    'csv/../json',
    'json%0a',
    '/etc/passwd',
    'php://filter/resource=index',
  ]) {
    const r = await get('eksport', `format=${format}`);
    check(
      `path: eksport format=${format} is 422 format`,
      refused(r, 422, 'ugyldig', 'format'),
      brief(r),
    );
  }
  const arrayFormat = await get('eksport', 'format[]=csv');
  check(
    'path: eksport format[]=csv is refused',
    arrayFormat.status === 422 || arrayFormat.status === 400,
    brief(arrayFormat),
  );
  for (const target of [
    '/app/config.php',
    '/../app/start.php',
    '/api.php/../../app/config.php',
    '/.htaccess',
    '/.git/config',
    '/studio_admin.php',
    '/index.php',
    '/api.php/x',
    '/assets/../../app/config.php',
    '/%2e%2e/app/config.php',
    '/assets/map/tiles/../../../../coming-soon/api/steder.json',
  ]) {
    const r = await raw(target, { headers: { 'Sec-Fetch-Site': 'same-origin' } });
    check(
      `path: GET ${target} is refused`,
      [403, 404, 400].includes(r.status) && !/<\?php|declare\(strict/.test(r.text),
      brief(r),
    );
  }

  const big = await post('sted-gem', { sted: { navn: 'x'.repeat(70000) } });
  check('format: a body of 70 kB is 413 stor', refused(big, 413, 'stor'), brief(big));
  let deep = {};
  for (let i = 0; i < 9; i++) deep = { a: deep };
  const tooDeep = await post('kladde-gem', deep);
  check('format: 9 levels deep is 400 format', refused(tooDeep, 400, 'format'), brief(tooDeep));
  for (const [label, rawBody] of [
    ['a JSON array', '[1,2]'],
    ['a JSON string', '"x"'],
    ['broken JSON', '{"sted":'],
    ['an empty body', ''],
    [
      'invalid UTF-8',
      Buffer.concat([
        Buffer.from('{"sted":{"navn":"'),
        Buffer.from([0xff, 0xfe, 0xc3]),
        Buffer.from('","by":"Testby","lat":55.6,"lon":12.5,"bun":3}}'),
      ]),
    ],
    [
      'an overlong UTF-8 slash',
      Buffer.concat([
        Buffer.from('{"sted":{"navn":"a'),
        Buffer.from([0xc0, 0xaf]),
        Buffer.from('","by":"Testby","lat":55.6,"lon":12.5,"bun":3}}'),
      ]),
    ],
    [
      'a lone surrogate escape',
      '{"sted":{"navn":"\\ud800","by":"Testby","lat":55.6,"lon":12.5,"bun":3}}',
    ],
  ]) {
    const r = await request('h=sted-gem', { method: 'POST', rawBody, cookie: A });
    check(`format: ${label} is refused`, r.status === 400 || r.status === 422, brief(r));
  }
  check('format: nothing was written', sql('SELECT COUNT(*) AS n FROM sted')[0].n === before);

  const base = { navn: 'Angreb sted', by: 'Testby', lat: 55.68, lon: 12.57, bun: 3 };
  const extra = await post('sted-gem', {
    sted: {
      ...base,
      rev: 99,
      skjult: 1,
      udgivet: 1999999999,
      medlem: memberB.medlem,
      slettet: 1,
      slug: 'kapret',
      oprettet: 1,
    },
    medlem: memberB.medlem,
  });
  check(
    'extra: sted-gem with rev, skjult, udgivet, medlem, slettet creates a plain place',
    extra.status === 200 && extra.json?.ok === true,
    brief(extra),
  );
  const placeId = extra.json?.sted?.id;
  const placeRead = await get('sted', `id=${placeId}`);
  const s = placeRead.json?.sted ?? {};
  check('extra: skjult ignored', s.skjult === false || s.skjult === 0, s.skjult);
  check('extra: udgivet ignored', !s.udgivet, s.udgivet);
  check('extra: rev ignored', s.rev === 1, s.rev);
  check('extra: slug ignored', s.slug !== 'kapret', s.slug);
  const bin = await get('papirkurv');
  check(
    'extra: slettet ignored',
    !(bin.json?.ting ?? []).some(t => t.id === placeId),
    bin.text.slice(0, 200),
  );
  const changeRows = sql('SELECT medlem FROM aendring WHERE raekke = ?', [placeId]);
  check(
    'extra: medlem ignored',
    Array.isArray(changeRows) &&
      changeRows.length > 0 &&
      changeRows.every(r => r.medlem === memberA.medlem),
    changeRows,
  );

  const visitBase = { dato: '2026-11-01', bolle: 4, smor: 4, ost: 4.5, kaffe: 3, sodt: 5 };
  const visitExtra = await post('besoeg-gem', {
    sted: placeId,
    besoeg: {
      ...visitBase,
      uid: crypto.randomBytes(16).toString('hex'),
      skjult: 1,
      slettet: 1,
      medlem: memberB.medlem,
      bmo: 6,
      kit: 6,
      rev: 7,
    },
  });
  check(
    'extra: besoeg-gem with skjult, slettet, bmo, rev creates a plain visit',
    visitExtra.status === 200 && visitExtra.json?.ok === true,
    brief(visitExtra),
  );
  const v = visitExtra.json?.besoeg ?? {};
  check(
    'extra: visit skjult, rev and score are the server own',
    !v.skjult && v.rev === 1 && v.bmo !== 6,
    v,
  );

  const guessed = crypto.randomBytes(8).toString('hex');
  const guessedDraft = crypto.randomBytes(16).toString('hex');
  const missing = await get('sted', `id=${guessed}`);
  check(
    'guess: sted with a guessed id is 404 mangler',
    refused(missing, 404, 'mangler'),
    brief(missing),
  );
  for (const [h, body] of [
    ['skjul', { type: 'sted', id: guessed, rev: 1, skjult: true }],
    ['slet', { type: 'sted', id: guessed, rev: 1 }],
    ['gendan', { type: 'sted', id: guessed }],
    [
      'besoeg-gem',
      { sted: guessed, besoeg: { ...visitBase, uid: crypto.randomBytes(16).toString('hex') } },
    ],
    ['sted-gem', { sted: { ...base, id: guessed, rev: 1 } }],
  ]) {
    const r = await post(h, body);
    check(`guess: ${h} with a guessed id is 404 mangler`, refused(r, 404, 'mangler'), brief(r));
  }
  const draftsBefore = sql('SELECT COUNT(*) AS n FROM kladde')[0].n;
  const draftGuess = await post('kladde-slet', { id: guessedDraft });
  check(
    'guess: kladde-slet with a guessed id answers ok and deletes nothing',
    draftGuess.status === 200 && sql('SELECT COUNT(*) AS n FROM kladde')[0].n === draftsBefore,
    brief(draftGuess),
  );
  const otherMember = await post('skjul', { type: 'besoeg', id: guessed, rev: 1, skjult: true });
  check(
    'guess: skjul besoeg with a guessed id answers like the sted one',
    otherMember.text === missing.text,
    [otherMember.text, missing.text],
  );

  const dupe = await request('h=sted-gem', {
    method: 'POST',
    rawBody: `{"sted":{"id":"${placeId}","rev":1,"navn":"Foerste","by":"Testby","lat":55.68,"lon":12.57,"bun":3,"navn":"Anden"}}`,
    cookie: A,
  });
  const dupeRead = await get('sted', `id=${placeId}`);
  check(
    'dupe: duplicate keys are refused or the last one wins everywhere',
    dupe.status === 400 ||
      (dupe.json?.sted?.navn === 'Anden' && dupeRead.json?.sted?.navn === 'Anden'),
    [brief(dupe), dupeRead.json?.sted?.navn],
  );
  const revNow = dupeRead.json?.sted?.rev;
  const dupeRev = await request('h=skjul', {
    method: 'POST',
    rawBody: `{"type":"sted","id":"${placeId}","rev":${revNow},"skjult":false,"skjult":true,"rev":${revNow}}`,
    cookie: A,
  });
  check(
    'dupe: duplicate skjult keys act on the last value only',
    dupeRev.status === 400 ||
      (dupeRev.status === 200 && Boolean((await get('sted', `id=${placeId}`)).json?.sted?.skjult)),
    brief(dupeRev),
  );
  const unhide = await get('sted', `id=${placeId}`);
  if (unhide.json?.sted?.skjult)
    await post('skjul', { type: 'sted', id: placeId, rev: unhide.json.sted.rev, skjult: false });

  const current = (await get('sted', `id=${placeId}`)).json?.sted;
  for (const [label, body, field] of [
    ['rev as text', { sted: { ...base, id: placeId, rev: String(current.rev) } }, 'rev'],
    ['lat as text', { sted: { ...base, lat: '55.68' } }, 'lat'],
    ['bun as text', { sted: { ...base, bun: '3' } }, 'bun'],
    ['lukket as text', { sted: { ...base, lukket: '1' } }, 'lukket'],
  ]) {
    const r = await post('sted-gem', body);
    check(
      `string-number: sted-gem ${label} is 422`,
      r.status === 422 && r.json?.fejl === 'ugyldig',
      brief(r),
    );
    if (r.status === 200 && r.json?.sted?.id && r.json.sted.id !== placeId)
      await post('slet', { type: 'sted', id: r.json.sted.id, rev: r.json.sted.rev });
  }
  const visitString = await post('besoeg-gem', {
    sted: placeId,
    besoeg: { ...visitBase, uid: crypto.randomBytes(16).toString('hex'), ost: '4.5' },
  });
  check(
    'string-number: besoeg-gem ost as text is 422',
    visitString.status === 422,
    brief(visitString),
  );
  const skjulString = await post('skjul', {
    type: 'sted',
    id: placeId,
    rev: current.rev,
    skjult: 'true',
  });
  check(
    'string-number: skjul with skjult as text is 422',
    skjulString.status === 422,
    brief(skjulString),
  );
  const slutString = await post('udgiv-slut', { nr: '1', rod: '0'.repeat(64), ed: 'x', ml: 'x' });
  check(
    'string-number: udgiv-slut with nr as text is 422',
    slutString.status === 422,
    brief(slutString),
  );

  const nasty = [
    `O'Brien "x"; DROP TABLE sted;--`,
    `' OR '1'='1`,
    `Robert'); DELETE FROM besoeg; --`,
    `%_ 50% \\ \\' x`,
  ];
  const nastyIds = [];
  for (const text of nasty) {
    const r = await post('sted-gem', { sted: { ...base, navn: text, by: text.slice(0, 40) } });
    const id = r.json?.sted?.id;
    nastyIds.push(id);
    const back = (await get('sted', `id=${id}`)).json?.sted;
    check(
      `sql: navn and by ${JSON.stringify(text)} round-trip unchanged`,
      r.status === 200 && back?.navn === text && back?.by === text.slice(0, 40),
      [brief(r), back?.navn],
    );
    const cheese = text.slice(0, 30).trim();
    const visit = await post('besoeg-gem', {
      sted: id,
      besoeg: { ...visitBase, uid: crypto.randomBytes(16).toString('hex'), ostetype: cheese },
    });
    check(
      `sql: ostetype ${JSON.stringify(cheese)} round-trips`,
      visit.status === 200 && visit.json?.besoeg?.ostetype === cheese,
      brief(visit),
    );
  }
  const webText = 'https://eksempel.dk/a;b=1&c=(x)--%27%22?q=1;DROP';
  const webSave = await post('sted-gem', {
    sted: { ...base, navn: 'Web sted', web: webText, menu: webText },
  });
  check(
    'sql: web and menu with quotes round-trip',
    webSave.json?.sted?.web === webText && webSave.json?.sted?.menu === webText,
    brief(webSave),
  );
  const listed = (await get('steder')).json?.steder ?? [];
  check(
    'sql: every nasty name shows in steder',
    nasty.every(t => listed.some(p => p.navn === t)),
    listed.length,
  );
  const exported = (await get('eksport', 'format=json')).json?.indhold ?? '';
  check(
    'sql: every nasty name is in the export',
    nasty.every(t => exported.includes(JSON.stringify(t).slice(1, -1))),
  );
  check(
    'sql: tables intact',
    sql(
      "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('sted','besoeg','medlem','logbog')",
    )[0].n === 4,
  );
  const markup = '<img src=x onerror=alert(1)><b>fed</b>';
  const markupSave = await post('sted-gem', { sted: { ...base, navn: markup } });
  check(
    'markup: a name with markup is stored as text',
    markupSave.status === 200 &&
      (await get('sted', `id=${markupSave.json?.sted?.id}`)).json?.sted?.navn === markup,
    brief(markupSave),
  );

  const invite = name => /#invit=([A-Za-z0-9_-]{43})\n/.exec(admin(['inviter', name]).stdout)?.[1];
  const usedCode = invite('Test C');
  const expiredCode = invite('Test D');
  const freshCode = invite('Test E');
  for (const c of [usedCode, expiredCode, freshCode]) secrets.add(c);
  phpRun(
    "db_run('UPDATE invitation SET brugt = ? WHERE kode_h = ?', [now(), lookup('kode', $argv[1])]); echo '1';",
    [usedCode],
  );
  phpRun(
    "db_run('UPDATE invitation SET udloeber = ? WHERE kode_h = ?', [now() - 1, lookup('kode', $argv[1])]); echo '1';",
    [expiredCode],
  );
  clearLimits();
  const fresh = await post('invit-se', { kode: freshCode }, null);
  check(
    'invite: a live code shows the name',
    fresh.status === 200 && fresh.json?.navn === 'Test E',
    brief(fresh),
  );
  const kinds = {
    unknown: () => crypto.randomBytes(32).toString('base64url').slice(0, 43),
    used: () => usedCode,
    expired: () => expiredCode,
  };
  const times = { unknown: [], used: [], expired: [] };
  const bodies = new Set();
  const headerSets = new Set();
  for (let round = 0; round < 15; round++) {
    clearLimits();
    for (const kind of round % 2
      ? ['expired', 'used', 'unknown']
      : ['unknown', 'used', 'expired']) {
      const r = await post('invit-se', { kode: kinds[kind]() }, null);
      times[kind].push(r.ms);
      bodies.add(`${r.status} ${r.text}`);
      headerSets.add(
        Object.keys(r.headers)
          .filter(k => k !== 'date')
          .sort()
          .join(','),
      );
    }
  }
  check(
    'invite: unknown, used and expired give the same status and body',
    bodies.size === 1 && [...bodies][0] === '404 {"ok":false,"fejl":"mangler"}',
    [...bodies],
  );
  check('invite: and the same headers', headerSets.size === 1, [...headerSets]);
  const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
  const medians = Object.fromEntries(
    Object.entries(times).map(([k, l]) => [k, Math.round(median(l) * 10) / 10]),
  );
  const spreadMs = Math.max(...Object.values(medians)) - Math.min(...Object.values(medians));
  check(
    'invite: unknown, used and expired answer alike in time (medians within 15 ms)',
    spreadMs < 15,
    medians,
  );
  clearLimits();
  for (const kode of [
    'x',
    'a'.repeat(1000),
    5,
    null,
    ['a'],
    { a: 1 },
    '../../etc/passwd',
    "' OR 1=1 --",
  ]) {
    const r = await post('invit-se', { kode }, null);
    check(
      `invite: kode ${JSON.stringify(kode).slice(0, 20)} answers like an unknown one`,
      r.status === 404 && r.text === '{"ok":false,"fejl":"mangler"}',
      brief(r),
    );
    if (r.status === 429) clearLimits();
  }
  clearLimits();

  const authenticator = new SoftAuthenticator({ alg: -8, origin });
  const forged = crypto.randomBytes(32).toString('base64url');
  const startReg = await post('opret-start', { kode: freshCode }, forged);
  const answer = authenticator.register(startReg.json?.valg);
  if (answer.clientExtensionResults?.prf) delete answer.clientExtensionResults.prf.results;
  const reg = await post('opret-slut', { kode: freshCode, svar: answer, prf: true }, forged);
  const setCookie = [reg.headers['set-cookie'] ?? []].flat().join('\n');
  const issued = /studio=([A-Za-z0-9_-]+)/.exec(setCookie)?.[1];
  if (issued) secrets.add(issued);
  check('cookie: registration sets a session', reg.status === 200 && Boolean(issued), brief(reg));
  check('cookie: HttpOnly', /;\s*HttpOnly/i.test(setCookie));
  check('cookie: SameSite=Strict', /;\s*SameSite=Strict/i.test(setCookie));
  check('cookie: Path=/', /;\s*Path=\//i.test(setCookie));
  check('cookie: no Domain', !/;\s*Domain=/i.test(setCookie));
  check('cookie: Max-Age at most 12 hours', Number(/Max-Age=(\d+)/i.exec(setCookie)?.[1]) <= 43200);
  check('fixation: the forged cookie is not the one issued', issued !== forged);
  check(
    'fixation: the forged cookie is still no session',
    refused(await get('hjem', '', forged), 401, 'ind'),
  );
  const reuse = await post('opret-slut', { kode: freshCode, svar: answer, prf: true }, null);
  check(
    'replay: the same registration again is refused',
    reuse.status >= 400 && reuse.status < 500 && !reuse.headers['set-cookie'],
    brief(reuse),
  );
  const logout = await post('ud', {}, issued);
  check(
    'logout: ud answers 200 with Clear-Site-Data',
    logout.status === 200 && /cookies/.test(logout.headers['clear-site-data'] ?? ''),
    brief(logout),
  );
  check('logout: the old cookie is dead', refused(await get('hjem', '', issued), 401, 'ind'));

  const loginWith = async (tweak = {}, before) => {
    clearLimits();
    const start = await post('ind-start', {}, null);
    if (before) before();
    const assertion = authenticator.assert(start.json?.valg, tweak);
    if (assertion.clientExtensionResults?.prf) delete assertion.clientExtensionResults.prf.results;
    const r = await post('ind-slut', { svar: assertion }, null);
    const token = /studio=([A-Za-z0-9_-]+)/.exec(
      [r.headers['set-cookie'] ?? []].flat().join('\n'),
    )?.[1];
    if (token) secrets.add(token);
    return { r, assertion, token };
  };
  const goodLogin = await loginWith({ counter: 50 });
  check(
    'webauthn: a good assertion logs in',
    goodLogin.r.status === 200 && Boolean(goodLogin.token),
    brief(goodLogin.r),
  );
  const replay = await post('ind-slut', { svar: goodLogin.assertion }, null);
  check(
    'webauthn: a replayed assertion is refused',
    refused(replay, 422, 'ugyldig') && !replay.headers['set-cookie'],
    brief(replay),
  );
  for (const [label, tweak] of [
    ['a wrong origin', { origin: 'https://evil.example' }],
    ['a look-alike origin', { origin: `${origin}.evil.example` }],
    ['a wrong rpId', { rpId: 'evil.example' }],
    ['no user-verified flag', { flags: { uv: false } }],
    ['no user-present flag', { flags: { up: false } }],
    ['a create type', { type: 'webauthn.create' }],
    ['crossOrigin true', { crossOrigin: true }],
    ['a counter going back', { counter: 10 }],
    ['a bad signature', { badSignature: true }],
  ]) {
    const attempt = await loginWith(tweak);
    check(
      `webauthn: ${label} is refused`,
      refused(attempt.r, 422, 'ugyldig') && !attempt.token,
      brief(attempt.r),
    );
  }
  const expired = await loginWith({ counter: 60 }, () =>
    fs.writeFileSync(path.join(data, 'test-offset'), '121', { mode: 0o600 }),
  );
  fs.rmSync(path.join(data, 'test-offset'), { force: true });
  check(
    'webauthn: a challenge older than 120 seconds is refused',
    refused(expired.r, 422, 'ugyldig') && !expired.token,
    brief(expired.r),
  );
  const afterAll = await loginWith({ counter: 70 });
  check(
    'webauthn: the passkey still logs in after the attacks',
    afterAll.r.status === 200 && Boolean(afterAll.token),
    brief(afterAll.r),
  );
  if (afterAll.token) await post('ud', {}, afterAll.token);
  if (goodLogin.token) await post('ud', {}, goodLogin.token);
  clearLimits();

  const placeIdx = await post('sted-gem', { sted: { ...base, navn: 'Forsegl en' } });
  const placeIdy = await post('sted-gem', { sted: { ...base, navn: 'Forsegl to' } });
  const [x, y] = [placeIdx.json?.sted?.id, placeIdy.json?.sted?.id];
  const blobs = sql('SELECT id FROM sted WHERE id IN (?, ?)', [x, y]);
  const swap = () =>
    phpRun(
      "$a = db_run('SELECT navn FROM sted WHERE id = ?', [$argv[1]])->fetchColumn(); $b = db_run('SELECT navn FROM sted WHERE id = ?', [$argv[2]])->fetchColumn(); db_run('UPDATE sted SET navn = ? WHERE id = ?', [$b, $argv[1]]); db_run('UPDATE sted SET navn = ? WHERE id = ?', [$a, $argv[2]]); echo '1';",
      [x, y],
    );
  check('seal: two sealed names exist', blobs.length === 2, blobs.length);
  swap();
  const swappedRead = await get('sted', `id=${x}`);
  check(
    'seal: a swapped sealed name is refused on read',
    swappedRead.status === 500 &&
      swappedRead.text === '{"ok":false,"fejl":"server"}' &&
      !swappedRead.text.includes('Forsegl to'),
    brief(swappedRead),
  );
  const swappedList = await get('steder');
  check(
    'seal: steder never shows the swapped name under the other id',
    swappedList.status !== 200 ||
      !(swappedList.json?.steder ?? []).some(p => p.id === x && p.navn === 'Forsegl to'),
    brief(swappedList),
  );
  const direct = phpRaw(
    "try { echo json_encode(open_sealed('sted', 'navn', $argv[1], db_run('SELECT navn FROM sted WHERE id = ?', [$argv[1]])->fetchColumn())); } catch (Throwable $e) { echo 'kastet'; }",
    [x],
  );
  check(
    'seal: open_sealed throws on the swapped value',
    direct.stdout.trim() === 'kastet',
    direct.stdout.slice(0, 80),
  );
  swap();
  check(
    'seal: swapped back it reads again',
    (await get('sted', `id=${x}`)).json?.sted?.navn === 'Forsegl en',
  );

  const leafHash = text =>
    crypto
      .createHash('sha256')
      .update(Buffer.concat([Buffer.from([0]), Buffer.from(text)]))
      .digest();
  const merkle = hashes => {
    if (hashes.length === 0) return crypto.createHash('sha256').digest();
    if (hashes.length === 1) return hashes[0];
    let k = 1;
    while (k * 2 < hashes.length) k *= 2;
    return crypto
      .createHash('sha256')
      .update(
        Buffer.concat([Buffer.from([1]), merkle(hashes.slice(0, k)), merkle(hashes.slice(k))]),
      )
      .digest();
  };
  const iso = t => new Date(t * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const publish = async () => {
    const start = await post('udgiv-start', {});
    const { nr, tid, noegle, log, blade } = start.json ?? {};
    const rod = merkle((blade ?? []).map(leafHash)).toString('hex');
    const message = Buffer.from(
      ['bmo-studio/v1/udgivet', nr, iso(tid), noegle, rod, log].join('\n'),
    );
    const body = {
      nr,
      rod,
      ed: crypto.sign(null, message, ed.privateKey).toString('base64url'),
      ml: crypto.sign(null, message, ml.privateKey).toString('base64url'),
    };
    return { start, body, slut: await post('udgiv-slut', body), message };
  };
  const first = await publish();
  check(
    'publish: a signed publish through the API works',
    first.slut.status === 200 && first.slut.json?.nr === 1,
    brief(first.slut),
  );
  const refusalsBefore = sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n;
  const repeat = await post('udgiv-slut', first.body);
  check('publish: a repeated udgiv-slut is 409 rev', refused(repeat, 409, 'rev'), brief(repeat));
  check(
    'publish: and writes no refusal line',
    sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n === refusalsBefore,
  );
  const flipped = await post('udgiv-start', {});
  const flipNr = flipped.json?.nr;
  const flipRoot = merkle((flipped.json?.blade ?? []).map(leafHash)).toString('hex');
  const flipMessage = Buffer.from(
    [
      'bmo-studio/v1/udgivet',
      flipNr,
      iso(flipped.json?.tid),
      flipped.json?.noegle,
      flipRoot,
      flipped.json?.log,
    ].join('\n'),
  );
  const otherEd = crypto.generateKeyPairSync('ed25519');
  const wrongKey = await post('udgiv-slut', {
    nr: flipNr,
    rod: flipRoot,
    ed: crypto.sign(null, flipMessage, otherEd.privateKey).toString('base64url'),
    ml: crypto.sign(null, flipMessage, ml.privateKey).toString('base64url'),
  });
  check(
    'publish: a signature from another Ed25519 key is refused',
    wrongKey.status === 422 || wrongKey.status === 409,
    brief(wrongKey),
  );

  const fileName = path.join(data, 'udgivet.json');
  const good = fs.readFileSync(fileName, 'utf8');
  check('verify: the untouched file passes udgivet tjek', admin(['udgivet', 'tjek']).status === 0);
  const doc = JSON.parse(good);
  const index = doc.blade.findIndex(t => t.includes('Forsegl'));
  const target = index >= 0 ? index : 0;
  doc.blade[target] = doc.blade[target].replace(/"by":"[^"]*"/, '"by":"Andetsteds"');
  fs.writeFileSync(fileName, JSON.stringify(doc));
  const tampered = admin(['udgivet', 'tjek']);
  check(
    'verify: a changed entry in udgivet.json is dropped',
    tampered.status === 1 &&
      new RegExp(`Sted nr\\. ${target + 1} passer ikke`).test(tampered.stdout),
    tampered.stdout.slice(0, 300),
  );
  check(
    'verify: the other places are kept',
    new RegExp(`${doc.blade.length - 1} af ${doc.blade.length} steder passer`).test(
      tampered.stdout,
    ),
    tampered.stdout.slice(0, 300),
  );
  const status = phpRun(
    'require_once getenv("STUDIO_APP") . "/publish-check.php"; echo json_encode(publish_status()["tjek"]["faldet"] ?? null);',
  );
  check(
    'verify: publish_status drops only that place',
    JSON.stringify(status) === JSON.stringify([target]),
    status,
  );
  doc.hash[target] = leafHash(doc.blade[target]).toString('hex');
  fs.writeFileSync(fileName, JSON.stringify(doc));
  check(
    'verify: a changed hash list breaks the signed root',
    admin(['udgivet', 'tjek']).status === 1,
  );
  fs.writeFileSync(fileName, good);
  check('verify: restored file passes again', admin(['udgivet', 'tjek']).status === 0);

  const chainGood = admin(['logbog', 'tjek']);
  check(
    'chain: the Logbog is whole before the attack',
    chainGood.status === 0,
    chainGood.stdout.slice(0, 200),
  );
  const line = sql('SELECT nr, tid FROM logbog ORDER BY nr LIMIT 1 OFFSET 2')[0];
  sql('UPDATE logbog SET tid = tid + 1 WHERE nr = ?', [line.nr]);
  check(
    'chain: a changed time on a Logbog line breaks the chain',
    admin(['logbog', 'tjek']).status !== 0,
  );
  const view = await get('logbog', 'antal=5');
  check('chain: the logbog route says hel false', view.json?.hel === false, brief(view));
  const security = await get('sikkerhed');
  const logRow = (security.json?.tjek ?? []).find(r => r.id === 'logbog');
  check('chain: the Sikkerhed logbog row is red', logRow?.ok === false, logRow);
  const rechain = () =>
    phpRun(
      "$q = db_run('SELECT kaede, aaben FROM logbog WHERE nr = ?', [(int) $argv[1] - 1])->fetch(); $p = hex2bin($q['kaede']); $o = hex2bin($q['aaben']); foreach (db_run('SELECT nr, tid, medlem, art, tekst FROM logbog WHERE nr >= ? ORDER BY nr', [(int) $argv[1]])->fetchAll() as $r) { $t = log_text($r); $c = log_link($p, (int) $r['nr'], (int) $r['tid'], $r['medlem'], (string) $r['art'], $t); $a = log_open_link($o, (int) $r['nr'], (int) $r['tid'], $r['medlem'], (string) $r['art'], $t); db_run('UPDATE logbog SET kaede = ?, aaben = ? WHERE nr = ?', [$c, $a, $r['nr']]); $p = hex2bin($c); $o = hex2bin($a); $n = (int) $r['nr']; } log_anchor_save($n, bin2hex($p)); echo '1';",
      [line.nr],
    );
  const rechained = rechain();
  const afterRechain = admin(['logbog', 'tjek']);
  check(
    'chain: an attacker with the key rewrites both chains over the change',
    afterRechain.status === 0,
    [rechained, afterRechain.stdout],
  );
  const rewritten = admin(['udgivet', 'tjek']);
  check(
    'chain: udgivet tjek still sees the rewrite under the signed head',
    rewritten.status === 1 && /Logbogen passer ikke/.test(rewritten.stdout),
    rewritten.stdout.slice(-200),
  );
  const rows = (await get('sikkerhed')).json?.tjek ?? [];
  check(
    'chain: Sikkerhed turns udgivelser and logbog red after the rewrite',
    rows.find(r => r.id === 'udgivelser')?.ok === false &&
      rows.find(r => r.id === 'logbog')?.ok === false,
    rows.filter(r => ['udgivelser', 'logbog'].includes(r.id)),
  );
  sql('UPDATE logbog SET tid = ? WHERE nr = ?', [line.tid, line.nr]);
  rechain();
  check('chain: put back, udgivet tjek passes again', admin(['udgivet', 'tjek']).status === 0);
  const art = sql('SELECT nr, art FROM logbog ORDER BY nr DESC LIMIT 1')[0];
  sql("UPDATE logbog SET art = 'trin' WHERE nr = ?", [art.nr]);
  check(
    'chain: a changed kind on the last line breaks the chain',
    admin(['logbog', 'tjek']).status !== 0,
  );
  sql('UPDATE logbog SET art = ? WHERE nr = ?', [art.art, art.nr]);
  const lastNr = sql('SELECT MAX(nr) AS n FROM logbog')[0].n;
  phpRun(
    "db_run('CREATE TABLE angreb_kopi AS SELECT * FROM logbog WHERE nr = ?', [$argv[1]]); db_run('DELETE FROM logbog WHERE nr = ?', [$argv[1]]); echo '1';",
    [lastNr],
  );
  check(
    'chain: a deleted last line is seen',
    admin(['logbog', 'tjek']).status !== 0 || admin(['udgivet', 'tjek']).status !== 0,
  );
  phpRun(
    "db_run('INSERT INTO logbog SELECT * FROM angreb_kopi'); db_run('DROP TABLE angreb_kopi'); echo '1';",
  );
  check('chain: restored it is whole again', admin(['logbog', 'tjek']).status === 0);

  for (const query of [
    'foer=abc',
    'antal=-1',
    'antal=100000',
    'art=..%2F..%2Fetc',
    "art=afvist'--",
    'foer[]=1',
    'antal=1e9',
  ]) {
    const r = await get('logbog', query);
    check(
      `params: logbog ${query} is answered cleanly`,
      [200, 400, 422].includes(r.status),
      brief(r),
    );
  }
  for (const query of ['id[]=x', 'id=%ff%fe', `id=${'a'.repeat(5000)}`, "id='%20OR%20'1'='1"]) {
    const r = await get('sted', query);
    check(
      `params: sted ${query.slice(0, 20)} is answered cleanly`,
      [400, 404, 422].includes(r.status),
      brief(r),
    );
  }

  const draftId = crypto.randomBytes(16).toString('hex');
  const box = () =>
    Buffer.concat([Buffer.from([1, 1]), crypto.randomBytes(80)]).toString('base64url');
  const mine = await post('sted-gem', { sted: { ...base, navn: 'Fortryd mig' } });
  const theirUndo = await post('fortryd', { aendring: mine.json?.aendring }, B);
  check(
    "undo: another member cannot undo A's change",
    theirUndo.status >= 400 && theirUndo.status < 500,
    brief(theirUndo),
  );
  check(
    'undo: the place is still there',
    (await get('sted', `id=${mine.json?.sted?.id}`)).status === 200,
  );
  const fakeUndo = await post('fortryd', { aendring: crypto.randomBytes(8).toString('hex') });
  check(
    'undo: a guessed change id is refused',
    fakeUndo.status >= 400 && fakeUndo.status < 500,
    brief(fakeUndo),
  );
  for (const [label, rawBody] of [
    ['lat 1e400', `{"sted":{"navn":"Stor","by":"Testby","lat":1e400,"lon":12.5,"bun":3}}`],
    [
      'bun 2^63',
      `{"sted":{"navn":"Stor","by":"Testby","lat":55.6,"lon":12.5,"bun":9223372036854775808}}`,
    ],
    [
      'rev -1',
      `{"sted":{"id":"${mine.json?.sted?.id}","rev":-1,"navn":"Stor","by":"Testby","lat":55.6,"lon":12.5,"bun":3}}`,
    ],
    [
      'rev 2^53+1',
      `{"sted":{"id":"${mine.json?.sted?.id}","rev":9007199254740993,"navn":"Stor","by":"Testby","lat":55.6,"lon":12.5,"bun":3}}`,
    ],
  ]) {
    const r = await request('h=sted-gem', { method: 'POST', rawBody, cookie: A });
    check(
      `numbers: sted-gem ${label} is refused cleanly`,
      [400, 409, 422].includes(r.status),
      brief(r),
    );
  }
  const many = await get('logbog', 'antal=100000');
  check(
    'params: logbog never gives more than 100 lines',
    many.status !== 200 || (many.json?.linjer ?? []).length <= 100,
    (many.json?.linjer ?? []).length,
  );

  const otherDraft = await post('kladde-gem', { id: draftId, rev: 0, boks: box() }, B);
  if (otherDraft.status === 200) {
    const overwrite = await post(
      'kladde-gem',
      { id: draftId, rev: otherDraft.json.rev, boks: box() },
      stale,
    );
    check(
      "draft: saving over another member's draft with a stale Face ID is 403 trin",
      refused(overwrite, 403, 'trin'),
      brief(overwrite),
    );
  } else {
    check('draft: a draft can be made to attack', false, brief(otherDraft));
  }

  const rotateEnv = { ...baseEnv, STUDIO_TEST_STOP: 'locked' };
  delete rotateEnv.STUDIO_TEST;
  const keyBefore = phpRun('echo json_encode(key_version());');
  const rotation = admin(['noegler', 'roter'], rotateEnv);
  const keyAfter = phpRun('echo json_encode(key_version());');
  check(
    'hook: STUDIO_TEST_STOP does nothing without STUDIO_TEST=1',
    rotation.status === 0 && keyAfter === keyBefore + 1,
    [rotation.status, keyBefore, keyAfter, rotation.stderr.slice(0, 200)],
  );
  const loginAfter = await post('ind-start', {}, null);
  check(
    'hook: login still starts after that rotation',
    loginAfter.status === 200 && Boolean(loginAfter.json?.valg),
    brief(loginAfter),
  );

  const idle = mint('Test B').cookie;
  secrets.add(idle);
  fs.writeFileSync(path.join(data, 'test-offset'), '1801', { mode: 0o600 });
  const idleRead = await get('hjem', '', idle);
  fs.writeFileSync(path.join(data, 'test-offset'), '43201', { mode: 0o600 });
  const oldRead = await get('hjem', '', A);
  fs.rmSync(path.join(data, 'test-offset'), { force: true });
  check('session: idle for 30 minutes is 401', refused(idleRead, 401, 'ind'), brief(idleRead));
  check('session: older than 12 hours is 401', refused(oldRead, 401, 'ind'), brief(oldRead));

  const apiErrors = answers.filter(
    r => r.target.startsWith('/api.php?') && ['GET', 'POST'].includes(r.method) && r.status >= 400,
  );
  const shapeBad = apiErrors.filter(r => {
    const keys = r.json ? Object.keys(r.json) : null;
    return (
      !keys ||
      r.json.ok !== false ||
      typeof r.json.fejl !== 'string' ||
      keys.some(k => !['ok', 'fejl', 'felt', 'vent'].includes(k))
    );
  });
  check(
    'answers: every API error is {ok:false,fejl} and nothing else',
    shapeBad.length === 0,
    shapeBad.slice(0, 3).map(brief),
  );
  const leak =
    /\/Users\/|\/home\/|\/private\/|\/var\/folders|\.php\b|Stack trace|#0 |SQLSTATE|PDO|sqlite|Fatal error|Warning:|Notice:|Deprecated:|on line \d+|PHP\/\d|PHP \d|X-Powered/i;
  const leaking = answers.filter(r => r.status >= 400 && leak.test(r.text));
  check(
    `answers: no path, stack, SQL or version in ${answers.filter(r => r.status >= 400).length} error bodies`,
    leaking.length === 0,
    leaking.slice(0, 3).map(r => `${r.target} ${brief(r)}`),
  );
  check(
    'answers: no X-Powered-By on any answer',
    answers.every(r => !r.headers['x-powered-by']),
  );
  check(
    'answers: Cache-Control no-store on every API answer',
    answers
      .filter(r => r.target.startsWith('/api.php'))
      .every(r => /no-store/.test(r.headers['cache-control'] ?? '')),
  );
  const sent = answers.map(r => r.text).join('\n');
  const echoed = [...secrets]
    .filter(value => value && sent.includes(value))
    .map(value => [...secrets].indexOf(value));
  check('answers: no session cookie or invite code echoed in a body', echoed.length === 0, echoed);
  const unexpected = serverLog.filter(text => !/RuntimeException: segl/.test(text));
  check(
    'server: the swapped seal is logged as a refusal',
    serverLog.some(text => /RuntimeException: segl/.test(text)),
  );
  check('server: no other error in the log', unexpected.length === 0, unexpected.slice(0, 3));
} finally {
  try {
    process.kill(-server.pid, 'SIGTERM');
  } catch {}
  await pause(400);
  for (let i = 0; i < 30 && (await portOpen()); i++) {
    try {
      process.kill(-server.pid, 'SIGKILL');
    } catch {}
    await pause(200);
  }
  fs.rmSync(data, { recursive: true, force: true });
}

check('port: free again', !(await portOpen()));
if (process.env.STUDIO_ATTACK_TABLE === '1')
  for (const [group, row] of table) console.log(`${group}: ok ${row.ok}, fail ${row.fail}`);
console.log(`time ${Math.round((Date.now() - started) / 1000)} s`);
console.log(`ok ${passed}, fail ${failed}`);
process.exit(failed === 0 ? 0 : 1);
