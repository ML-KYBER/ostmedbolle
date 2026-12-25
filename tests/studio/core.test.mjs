import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../support/paths.mjs';

const distName =
  process.env.STUDIO_BUILD ??
  process.env.STUDIO_DIST ??
  ['studio/dist', 'studio'].find(name => fs.existsSync(path.join(ROOT, name, 'app/start.php')));
const dist = path.resolve(ROOT, distName);
const temps = [];
const tempDir = prefix => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(dir);
  return dir;
};

let passed = 0;
let failed = 0;
function check(name, condition, detail) {
  if (condition) passed++;
  else {
    failed++;
    console.log(
      `fail: ${name}${detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 400)}`,
    );
  }
}

const TEST_ACTIONS = `<?php
declare(strict_types=1);
return [
    'test-ind' => ['method' => 'GET', 'needs' => 'session', 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['session' => $s]],
    'test-trin' => ['method' => 'GET', 'needs' => 'stepup', 'limit' => null, 'run' => static fn (array $b, ?array $s): array => []],
    'test-mark' => ['method' => 'POST', 'needs' => 'session', 'limit' => null, 'run' => static function (array $b, ?array $s): array { stepup_mark(); return []; }],
    'test-begin' => ['method' => 'POST', 'needs' => null, 'limit' => null, 'run' => static function (array $b, ?array $s): array { session_begin($b['medlem'], $b['passkey']); return []; }],
    'test-end' => ['method' => 'POST', 'needs' => 'session', 'limit' => null, 'run' => static function (array $b, ?array $s): array { session_end(); return []; }],
    'test-graense' => ['method' => 'GET', 'needs' => null, 'limit' => ['test', 3, 60], 'run' => static fn (array $b, ?array $s): array => []],
    'test-kast' => ['method' => 'GET', 'needs' => null, 'limit' => null, 'run' => static function (array $b, ?array $s): array { echo 'LAEK'; throw new RuntimeException('hemmelig detalje'); }],
    'test-ekko' => ['method' => 'POST', 'needs' => null, 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['ekko' => $b]],
];
`;

const site = tempDir('studio-core-site-');
const copy = (from, to) =>
  fs.cpSync(from, to, {
    recursive: true,
    filter: source => !path.basename(source).startsWith('._'),
  });
copy(path.join(dist, 'public'), path.join(site, 'public'));
copy(path.join(dist, 'app'), path.join(site, 'app'));
if (!fs.existsSync(path.join(site, 'app/studio_admin.php')))
  fs.copyFileSync(
    path.join(ROOT, 'studio/studio_admin.php'),
    path.join(site, 'app/studio_admin.php'),
  );
fs.writeFileSync(path.join(site, 'app/actions/zz-test.php'), TEST_ACTIONS);
fs.writeFileSync(path.join(site, 'app/actions/zz-kaputt.php'), "<?php\nreturn ['kaputt' => [\n");
fs.writeFileSync(
  path.join(site, 'app/actions/zz-forkert.php'),
  "<?php\nreturn ['forkert' => ['method' => 'GET']];\n",
);

const freePort = () =>
  new Promise(resolve => {
    const probe = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
const port = Number(process.argv[2]) || (await freePort());
const data = tempDir('studio-core-data-');
const router = path.join(ROOT, 'tests/support/studio-router.php');
const serverArgs = ['-S', `127.0.0.1:${port}`, '-t', path.join(site, 'public')];
if (fs.existsSync(router)) serverArgs.push(router);
const serverEnv = { ...process.env, STUDIO_DATA: data, STUDIO_PORT: String(port) };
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
const server = spawn('php', serverArgs, {
  env: { ...serverEnv, PHP_CLI_SERVER_WORKERS: '8' },
  stdio: ['ignore', 'ignore', 'pipe'],
  detached: true,
});
let serverLog = '';
server.stderr.on('data', chunk => (serverLog = (serverLog + chunk).slice(-4000)));
const origin = `http://localhost:${port}`;

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
for (let i = 0; i < 100 && !(await portOpen()); i++) await pause(100);

function request(query, { method = 'GET', body, headers = {}, cookie } = {}) {
  const head = { 'User-Agent': 'bollekort-build/1.0', 'Sec-Fetch-Site': 'same-origin', ...headers };
  if (method === 'POST' && !('Origin' in headers)) head.Origin = origin;
  if (method === 'POST' && !('Content-Type' in headers)) head['Content-Type'] = 'application/json';
  if (cookie) head.Cookie = `studio=${cookie}`;
  for (const [name, value] of Object.entries(head)) if (value === null) delete head[name];
  const payload =
    body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path: `/api.php?${query}`, method, headers: head },
      res => {
        const parts = [];
        res.on('data', part => parts.push(part));
        res.on('end', () => {
          const text = Buffer.concat(parts).toString();
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      },
    );
    req.on('error', reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}
const call = (h, options) => request(`h=${h}`, options);
const failure = (response, status, code) =>
  response.status === status && response.text === JSON.stringify({ ok: false, fejl: code });

function php(script, args, env, input) {
  return spawnSync('php', [script, ...args], {
    input,
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, STUDIO_NODE: process.execPath, ...env },
  });
}
const driver = (folder, op, extra = {}, env = {}) => {
  const result = php(
    path.join(ROOT, 'tests/support/studio-core-run.php'),
    [],
    { STUDIO_TEST: '1', STUDIO_DATA: folder, STUDIO_APP: path.join(site, 'app'), ...env },
    JSON.stringify({ op, ...extra }),
  );
  try {
    return JSON.parse(result.stdout);
  } catch {
    return { driverFejl: (result.stderr || result.stdout).slice(0, 400) };
  }
};
const driverLater = (folder, op, extra = {}) =>
  new Promise(resolve => {
    const child = spawn('php', [path.join(ROOT, 'tests/support/studio-core-run.php')], {
      env: {
        ...process.env,
        STUDIO_NODE: process.execPath,
        STUDIO_TEST: '1',
        STUDIO_DATA: folder,
        STUDIO_APP: path.join(site, 'app'),
      },
    });
    let out = '';
    let err = '';
    child.stdout.on('data', chunk => (out += chunk));
    child.stderr.on('data', chunk => (err += chunk));
    child.on('close', () => {
      try {
        resolve(JSON.parse(out));
      } catch {
        resolve({ driverFejl: (err || out).slice(0, 400) });
      }
    });
    child.stdin.end(JSON.stringify({ op, ...extra }));
  });
const admin = (folder, args, env = {}) =>
  php(path.join(site, 'app/studio_admin.php'), args, { STUDIO_DATA: folder, ...env });
const setOffset = seconds =>
  fs.writeFileSync(path.join(data, 'test-offset'), String(seconds), { mode: 0o600 });

try {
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
  const oldData = tempDir('studio-core-skema-');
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

  const puls = await call('puls');
  check(
    'http: json headers',
    puls.headers['content-type'] === 'application/json; charset=utf-8' &&
      /no-store/.test(puls.headers['cache-control']) &&
      puls.headers['x-content-type-options'] === 'nosniff',
    puls.headers,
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
  const filler = size => `{"x":"${'a'.repeat(size - 8)}"}`;
  check(
    'http: 65,536 bytes pass',
    (await call('test-ekko', { method: 'POST', body: filler(65536) })).status === 200,
  );
  check(
    'http: 65,537 bytes',
    failure(await call('test-ekko', { method: 'POST', body: filler(65537) }), 413, 'stor'),
  );
  const nest = levels => '{"a":'.repeat(levels - 1) + '{}' + '}'.repeat(levels - 1);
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
  const login = JSON.parse(made.stdout);
  const inside = await call('test-ind', { cookie: login.cookie });
  check(
    'session: the cookie opens the session',
    inside.status === 200 &&
      inside.json.session.medlem === login.medlem &&
      inside.json.session.udloeber > 0,
    inside.text,
  );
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
  const raw = Buffer.from(login.cookie, 'base64url');
  check(
    'session: the token is nowhere in the database files',
    files.length > 0 &&
      files.every(file => {
        const bytes = fs.readFileSync(file);
        return !bytes.includes(login.cookie) && !bytes.includes(raw);
      }),
  );
  const fresh = () =>
    JSON.parse(
      php(path.join(ROOT, 'tests/support/studio-session.php'), ['--json'], {
        STUDIO_TEST: '1',
        STUDIO_DATA: data,
        STUDIO_APP: path.join(site, 'app'),
      }).stdout,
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
    failure(await call('test-trin', { cookie: session.cookie }), 403, 'trin'),
  );
  check(
    'stepup: mark',
    (await call('test-mark', { method: 'POST', body: {}, cookie: session.cookie })).status === 200,
  );
  check(
    'stepup: passes after mark',
    (await call('test-trin', { cookie: session.cookie })).status === 200,
  );
  check('stepup: no session is 401', failure(await call('test-trin'), 401, 'ind'));
  fs.rmSync(path.join(data, 'test-offset'));

  const begin = async cookie => {
    const response = await call('test-begin', {
      method: 'POST',
      body: { medlem: login.medlem, passkey: login.passkey },
      cookie,
    });
    return [response, String(response.headers['set-cookie'] ?? '')];
  };
  const [begun, line] = await begin(login.cookie);
  const token = /^studio=([A-Za-z0-9_-]{43}); /.exec(line)?.[1];
  check(
    'cookie: test mode attributes',
    begun.status === 200 &&
      line === `studio=${token}; Max-Age=43200; Path=/; HttpOnly; SameSite=Strict`,
    line,
  );
  check('cookie: no Domain, no Secure on the test server', !/domain|secure/i.test(line));
  check('session: new token at login', token && token !== login.cookie);
  check(
    'session: the old token is gone',
    failure(await call('test-ind', { cookie: login.cookie }), 401, 'ind'),
  );
  const [, secondLine] = await begin(token);
  const second = /^studio=([A-Za-z0-9_-]{43}); /.exec(secondLine)?.[1];
  check(
    'session: another new token',
    second && second !== token && (await call('test-ind', { cookie: second })).status === 200,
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

  const vectorData = tempDir('studio-core-vector-');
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

  const work = tempDir('studio-core-work-');
  const values =
    '[null,true,false,0,-7,9007199254740993,1.0,0.1,-2.5e-300,"","bolle æøå 🧀","\\u0000\\n\\"",[],{"a":1},[1,[2,{"b":null}]],{"x":{"y":[1.5,"z"]}}]';
  const sealed = driver(work, 'segl', { json: values });
  check(
    'sealing: every JSON type round-trips',
    sealed.resultater?.length === 16 && sealed.resultater.every(r => r.ens === true),
    sealed,
  );
  check('sealing: binary is refused', sealed.binaer_afvist === true);
  const broken = driver(work, 'segl-brud');
  check('sealing: opens', broken.aaben === 'Testbageriet' && broken.null === true, broken);
  check(
    'sealing: every changed byte throws',
    broken.overlevede === 0 && broken.laengde > 42,
    broken,
  );
  check(
    'sealing: moved to another row, column or table throws',
    broken.raekke && broken.kolonne && broken.tabel,
    broken,
  );
  check('sealing: wrong key version and short values throw', broken.version && broken.kort, broken);
  const lookupA = driver(work, 'opslag');
  const lookupB = driver(work, 'opslag');
  check(
    'lookup: stable',
    /^[0-9a-f]{64}$/.test(lookupA.kode) &&
      lookupA.kode === lookupB.kode &&
      lookupA.kid === lookupB.kid,
    [lookupA, lookupB],
  );
  check(
    'lookup: differs per purpose',
    lookupA.kode !== lookupA.kid && lookupA.ukendt_afvist === true,
  );
  const b64 = driver(work, 'b64u');
  check('b64u: strict', b64.rundtur === true && b64.afvist?.every(Boolean), b64);

  const log = driver(work, 'logbog');
  check(
    'logbog: 50 lines verify',
    log.hel?.hel === true && log.hel.antal === 50 && log.hel.brud === null,
    log.hel ?? log,
  );
  check(
    'logbog: append needs tx and a known kind',
    log.uden_tx_afvist === true && log.ukendt_afvist === true,
  );
  check(
    'logbog: head and lines',
    log.hoved === true &&
      JSON.stringify(log.seneste) === '[[50,50],[49,49],[48,48]]' &&
      log.foer === 45,
    log,
  );
  for (const [name, line] of [
    ['tekst', 25],
    ['felt', 30],
    ['art', 31],
    ['medlem', 32],
    ['fjernet', 20],
    ['byttet', 10],
    ['sidste', 50],
  ])
    check(
      `logbog: ${name} breaks at ${line}`,
      log[name]?.hel === false && log[name].brud === line,
      log[name],
    );
  check('logbog: whole again after restore', log.efter?.hel === true, log.efter);
  const emptied = driver(tempDir('studio-core-empty-'), 'logbog-tom');
  check(
    'logbog: a new database is whole with no lines',
    emptied.ny?.hel === true && emptied.ny.antal === 0 && emptied.fem?.hel === true,
    emptied,
  );
  check(
    'logbog: emptied lines and anchor read as broken',
    emptied.tom?.hel === false && emptied.tom.antal === 0,
    emptied.tom,
  );
  const anchored = tempDir('studio-core-anchor-');
  const anchorRows = driver(anchored, 'sql', {
    sql: "SELECT COUNT(*) AS n FROM meta WHERE k = 'logbog'",
  });
  const newCheck = admin(anchored, ['logbog', 'tjek']);
  check(
    'logbog: a new database gets its anchor when it is made',
    anchorRows.raekker?.[0]?.n === 1 &&
      newCheck.status === 0 &&
      /hel: 0 linjer/.test(newCheck.stdout),
    [anchorRows, newCheck.stdout],
  );
  driver(anchored, 'sql', { sql: "DELETE FROM meta WHERE k = 'logbog'" });
  const noAnchor = admin(anchored, ['logbog', 'tjek']);
  check(
    'cli: logbog tjek calls a missing anchor broken',
    noAnchor.status === 1 && /mangler sit anker/.test(noAnchor.stdout),
    noAnchor.stdout,
  );
  const anchorMade = admin(anchored, ['logbog', 'anker']);
  const anchorAgain = admin(anchored, ['logbog', 'anker']);
  check(
    'cli: logbog anker anchors an empty database once',
    anchorMade.status === 0 &&
      /fået sit anker/.test(anchorMade.stdout) &&
      admin(anchored, ['logbog', 'tjek']).status === 0 &&
      anchorAgain.status === 0 &&
      /allerede/.test(anchorAgain.stdout),
    anchorMade.stdout + anchorMade.stderr + anchorAgain.stdout,
  );
  php(path.join(ROOT, 'tests/support/studio-session.php'), [], {
    STUDIO_TEST: '1',
    STUDIO_DATA: anchored,
    STUDIO_APP: path.join(site, 'app'),
  });
  driver(anchored, 'sql', { sql: "DELETE FROM meta WHERE k = 'logbog'" });
  const anchorRefused = admin(anchored, ['logbog', 'anker']);
  check(
    'cli: logbog anker refuses once a member exists',
    anchorRefused.status === 1 && admin(anchored, ['logbog', 'tjek']).status === 1,
    anchorRefused.stdout,
  );
  const ceiling = tempDir('studio-core-ceiling-');
  const flood = driver(ceiling, 'afvist-loft', { antal: 70 });
  check(
    'logbog: past 60 refusals an hour one line marks the ceiling and the rest write nothing',
    flood.linjer === 61 &&
      flood.tomme === 9 &&
      flood.sidste?.grund === 'loft' &&
      flood.hel === true,
    flood,
  );
  fs.writeFileSync(path.join(ceiling, 'test-offset'), '3600', { mode: 0o600 });
  const nextHour = driver(ceiling, 'afvist-loft', { antal: 5 });
  check(
    'logbog: the next hour writes refusals again',
    nextHour.linjer === 66 && nextHour.tomme === 0 && nextHour.sidste?.grund === 'test',
    nextHour,
  );
  const memberCeiling = driver(tempDir('studio-core-afvist-'), 'afvist-medlem');
  check(
    'logbog: a full ceiling of anonymous refusals still lets a member refusal write its line',
    memberCeiling.anonymeTomme === 1 && memberCeiling.foerste === true,
    memberCeiling,
  );
  check(
    'logbog: a member has a ceiling of its own, marked with the member',
    memberCeiling.egneTomme === 1 &&
      memberCeiling.loft === 'loft' &&
      memberCeiling.loftMedlem === true &&
      memberCeiling.hel === true,
    memberCeiling,
  );
  const tjek = admin(work, ['logbog', 'tjek']);
  check(
    'cli: logbog tjek',
    tjek.status === 0 && /hel: 50 linjer/.test(tjek.stdout),
    tjek.stdout + tjek.stderr,
  );
  check('cli: logbog vis', /Testbageriet 50/.test(admin(work, ['logbog', 'vis', '3']).stdout));

  const turn = tempDir('studio-core-rotation-');
  const before = driver(turn, 'rotation-forbered');
  const rotated = admin(turn, ['noegler', 'roter']);
  check(
    'rotation: runs',
    rotated.status === 0 && /nøgle 2/.test(rotated.stdout),
    rotated.stdout + rotated.stderr,
  );
  const after = driver(turn, 'rotation-tjek');
  const gone = Object.keys(before.vaerdier ?? {}).filter(key => !(key in (after.vaerdier ?? {})));
  check(
    'rotation: only the unused invite is gone',
    gone.length === 1 && gone[0].startsWith('invitation.navn.'),
    gone,
  );
  const keys = Object.keys(before.vaerdier ?? {}).filter(
    key => key !== 'meta.v.logbog' && !gone.includes(key),
  );
  check(
    'rotation: every value opens unchanged',
    keys.length === 40 &&
      keys.every(
        key => JSON.stringify(after.vaerdier?.[key]?.v) === JSON.stringify(before.vaerdier[key].v),
      ),
    keys.filter(
      key => JSON.stringify(after.vaerdier?.[key]?.v) !== JSON.stringify(before.vaerdier[key].v),
    ),
  );
  check(
    'rotation: every value sealed under key 2',
    Object.values(after.vaerdier ?? {}).every(value => value.nv === 2) && after.version === 2,
  );
  check('rotation: lookups recomputed', after.opslag === true);
  check(
    'rotation: chain verifies with a noegle line',
    after.logbog?.hel === true && after.logbog.antal === 6 && after.sidste?.art === 'noegle',
    after,
  );
  check(
    'rotation: sessions, challenges, unused invites gone',
    after.session === 0 &&
      after.udfordring === 0 &&
      after.invitation_ny === 0 &&
      after.invitation_brugt === 1 &&
      after.forsoeg === 0,
    after,
  );
  check(
    'rotation: the old key file moves to noegler/udgaaet/ and is kept',
    fs.existsSync(path.join(turn, 'noegler/udgaaet/master-1.key')) &&
      fs.existsSync(path.join(turn, 'noegler/master-2.key')) &&
      fs.readdirSync(path.join(turn, 'noegler')).sort().join(',') === 'master-2.key,udgaaet' &&
      (fs.statSync(path.join(turn, 'noegler/udgaaet')).mode & 0o777) === 0o700 &&
      /noegler\/udgaaet\/: master-1\.key/.test(rotated.stdout),
    fs.readdirSync(path.join(turn, 'noegler')),
  );
  const retiredFile = ['noegler/udgaaet/master-1.key', 'noegler/master-1.key']
    .map(name => path.join(turn, name))
    .find(file => fs.existsSync(file));
  const forged = driver(turn, 'gammel-segl', {
    noegle: retiredFile ? fs.readFileSync(retiredFile, 'utf8') : '00'.repeat(32),
    nv: 1,
  });
  check(
    'rotation: a value sealed with the retired key is refused',
    forged.afvist === true && forged.nu === true && forged.version === 2,
    forged,
  );
  const shown = admin(turn, ['noegler', 'vis']).stdout;
  check(
    'cli: noegler vis',
    /Nøgle 2  master-2\.key  lavet [^\n]*i brug/.test(shown) &&
      /Nøgle 1  master-1\.key  lavet [^\n]*udgået/.test(shown),
    shown,
  );

  const held = tempDir('studio-core-held-');
  const flags = tempDir('studio-core-flags-');
  driver(held, 'rotation-forbered');
  const holding = driverLater(held, 'halten', {
    klar: path.join(flags, 'klar'),
    gaa: path.join(flags, 'gaa'),
  });
  for (let i = 0; i < 200 && !fs.existsSync(path.join(flags, 'klar')); i++) await pause(50);
  const heldTurn = admin(held, ['noegler', 'roter']);
  fs.writeFileSync(path.join(flags, 'gaa'), '1');
  const heldWrite = await holding;
  check(
    'rotation: a request that loaded its keys before seals and chains under the new key',
    heldTurn.status === 0 &&
      heldWrite.linje === 2 &&
      heldWrite.sted === 2 &&
      heldWrite.aaben === 'Holdt',
    [heldTurn.stdout + heldTurn.stderr, heldWrite],
  );
  const heldCheck = admin(held, ['logbog', 'tjek']);
  check(
    'rotation: logbog tjek is whole after a request held across it',
    heldCheck.status === 0,
    heldCheck.stdout,
  );
  const heldNext = admin(held, ['noegler', 'roter']);
  check(
    'rotation: the next rotation runs',
    heldNext.status === 0 &&
      /nøgle 3/.test(heldNext.stdout) &&
      fs.existsSync(path.join(held, 'noegler/udgaaet')) &&
      fs.readdirSync(path.join(held, 'noegler/udgaaet')).sort().join(',') ===
        'master-1.key,master-2.key',
    heldNext.stdout + heldNext.stderr,
  );

  const pq = (request, env) => driver(work, 'pq', { foresp: request }, env);
  const self = pq({ op: 'selvtest' }).svar;
  check(
    'pq: selvtest',
    self?.ok === true && self.mlkem === true && self.mldsa === true && /^v24/.test(self.node),
    self,
  );
  const dsa = crypto.generateKeyPairSync('ml-dsa-87');
  const message = Buffer.from('udgivelse 1');
  const signature = crypto.sign(null, message, dsa.privateKey);
  const dsaPublic = dsa.publicKey.export({ format: 'raw-public' }).toString('base64url');
  const good = pq({
    op: 'verificer',
    besked: message.toString('base64url'),
    pk: dsaPublic,
    sig: signature.toString('base64url'),
  });
  const flipped = Buffer.from(signature);
  flipped[100] ^= 0x04;
  const bad = pq({
    op: 'verificer',
    besked: message.toString('base64url'),
    pk: dsaPublic,
    sig: flipped.toString('base64url'),
  });
  check(
    'pq: verificer accepts a good signature',
    good.svar?.ok === true && good.svar.gyldig === true,
    good,
  );
  check(
    'pq: verificer refuses a flipped bit',
    bad.svar?.ok === true && bad.svar.gyldig === false,
    bad,
  );

  const xPrivate = crypto.randomBytes(32);
  const xKey = crypto.createPrivateKey({
    key: Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), xPrivate]),
    format: 'der',
    type: 'pkcs8',
  });
  const x = Buffer.from(crypto.createPublicKey(xKey).export({ format: 'jwk' }).x, 'base64url');
  const kemKey = crypto.createPrivateKey({
    key: crypto.randomBytes(64),
    format: 'raw-seed',
    asymmetricKeyType: 'ml-kem-1024',
  });
  const k = crypto.createPublicKey(kemKey).export({ format: 'raw-public' });
  const secret = crypto.randomBytes(32);
  const aad = Buffer.from('bmo-studio/v1/backup|studio-2026-12-03.bmo');
  const wrapped = pq({
    op: 'pak',
    hemmelighed: secret.toString('base64url'),
    x: x.toString('base64url'),
    k: k.toString('base64url'),
    aad: aad.toString('base64url'),
  });
  const unwrap = (box, extraAad = aad) => {
    if (box.length !== 1661 || box[0] !== 1) throw new Error('form');
    const ePk = box.subarray(1, 33);
    const ct = box.subarray(33, 1601);
    const iv = box.subarray(1601, 1613);
    const sealedSecret = box.subarray(1613);
    const sharedX = crypto.diffieHellman({
      privateKey: xKey,
      publicKey: crypto.createPublicKey({
        key: { kty: 'OKP', crv: 'X25519', x: ePk.toString('base64url') },
        format: 'jwk',
      }),
    });
    const sharedK = crypto.decapsulate(kemKey, ct);
    const info = Buffer.concat([
      Buffer.from('bmo-studio/v1/hybrid-pak'),
      crypto
        .createHash('sha512')
        .update(Buffer.concat([ct, ePk, k, x]))
        .digest(),
    ]);
    const wrapKey = Buffer.from(
      crypto.hkdfSync('sha512', Buffer.concat([sharedK, sharedX]), Buffer.alloc(0), info, 32),
    );
    const decipher = crypto.createDecipheriv('aes-256-gcm', wrapKey, iv);
    decipher.setAAD(extraAad);
    decipher.setAuthTag(sealedSecret.subarray(-16));
    return Buffer.concat([decipher.update(sealedSecret.subarray(0, -16)), decipher.final()]);
  };
  const box = Buffer.from(wrapped.svar?.boks ?? '', 'base64url');
  let opened = null;
  try {
    opened = unwrap(box);
  } catch {}
  check(
    'pq: pak opens with the reference unwrap',
    opened !== null && opened.equals(secret),
    wrapped,
  );
  const tamperedBox = Buffer.from(box);
  tamperedBox[700] ^= 1;
  let tamperOpened = true;
  try {
    unwrap(tamperedBox);
  } catch {
    tamperOpened = false;
  }
  check('pq: a changed pak byte does not open', tamperOpened === false);
  const tlsReply = pq({ op: 'tls', vaert: 'localhost' });
  check(
    'pq: tls to an unreachable host is a clean ok:false',
    JSON.stringify(tlsReply.svar) === '{"ok":false}' && tlsReply.sekunder < 5.5,
    tlsReply,
  );
  check('pq: unknown op is PqError', typeof pq({ op: 'hemmelig' }).fejl === 'string');
  const huge = pq({ op: 'pak', hemmelighed: 'A'.repeat(1100000) });
  check('pq: huge input is PqError', huge.fejl === 'stor', huge);
  const helper = spawnSync(process.execPath, [path.join(site, 'app/pq.mjs')], {
    input: 'A'.repeat(1100000),
    encoding: 'utf8',
    timeout: 10000,
  });
  check(
    'pq.mjs: huge input refused by the helper too',
    helper.status === 2 && JSON.parse(helper.stdout).fejl === 'stor',
    helper.stdout,
  );
  const fakes = tempDir('studio-core-fake-');
  fs.writeFileSync(path.join(fakes, 'killed.sh'), '#!/bin/sh\nkill -9 $$\n', { mode: 0o700 });
  fs.writeFileSync(path.join(fakes, 'hangs.sh'), '#!/bin/sh\nexec /bin/sleep 30\n', {
    mode: 0o700,
  });
  const killed = pq({ op: 'selvtest' }, { STUDIO_NODE: path.join(fakes, 'killed.sh') });
  check('pq: a killed process is PqError', typeof killed.fejl === 'string', killed);
  const hangs = pq({ op: 'selvtest' }, { STUDIO_NODE: path.join(fakes, 'hangs.sh') });
  check(
    'pq: a hanging process is PqError, not a hang',
    hangs.fejl === 'tid' && hangs.sekunder < 6,
    hangs,
  );
  const missing = pq({ op: 'selvtest' }, { STUDIO_NODE: path.join(fakes, 'findes-ikke') });
  check('pq: no Node is PqError', typeof missing.fejl === 'string', missing);

  const selftest = admin(data, ['selvtest']);
  check(
    'cli: selvtest passes',
    selftest.status === 0 && !/fejl/.test(selftest.stdout),
    selftest.stdout + selftest.stderr,
  );
  const help = admin(data, []);
  check(
    'cli: lists the commands',
    help.status === 0 &&
      ['noegler vis', 'noegler roter', 'logbog tjek', 'logbog vis', 'selvtest'].every(name =>
        help.stdout.includes(name),
      ),
    help.stdout,
  );
  const refused = php(path.join(ROOT, 'tests/support/studio-session.php'), [], {
    STUDIO_TEST: '',
    STUDIO_DATA: data,
  });
  check(
    'studio-session.php refuses without STUDIO_TEST=1',
    refused.status !== 0 && refused.stdout === '',
  );
} catch (error) {
  check('no crash', false, String(error?.stack ?? error));
} finally {
  process.kill(-server.pid, 'SIGTERM');
  for (let i = 0; i < 30 && (await portOpen()); i++) await pause(100);
  if (await portOpen()) process.kill(-server.pid, 'SIGKILL');
  for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true });
}

if (failed > 0 && process.env.STUDIO_LOG) console.log(serverLog);
console.log(`ok ${passed}, fail ${failed}`);
process.exit(failed > 0 ? 1 : 0);
