import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRF_INPUT, SoftAuthenticator, b64u } from './studio_authenticator.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const build = path.resolve(root, process.env.STUDIO_BUILD || 'studio/dist');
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
      `fail: ${name}${detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 300)}`,
    );
  }
}

const TEST_ACTIONS = `<?php
declare(strict_types=1);
return [
    'test-ind' => ['method' => 'GET', 'needs' => 'session', 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['medlem' => $s['medlem'], 'passkey' => $s['passkey']]],
    'test-trin' => ['method' => 'POST', 'needs' => 'stepup', 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['tal' => $b['tal'] ?? null]],
];
`;

const site = tempDir('studio-access-site-');
for (const part of ['public', 'app']) {
  fs.cpSync(path.join(build, part), path.join(site, part), {
    recursive: true,
    filter: source => !path.basename(source).startsWith('._'),
  });
}
fs.writeFileSync(path.join(site, 'app/actions/zz-test.php'), TEST_ACTIONS);

const freePort = () =>
  new Promise(resolve => {
    const probe = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
const port = Number(process.argv[2]) || (await freePort());
const data = tempDir('studio-access-data-');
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
const server = spawn(
  'php',
  [
    '-S',
    `127.0.0.1:${port}`,
    '-t',
    path.join(site, 'public'),
    path.join(root, 'tests/studio_router.php'),
  ],
  {
    env: {
      ...process.env,
      STUDIO_DATA: data,
      STUDIO_PORT: String(port),
      PHP_CLI_SERVER_WORKERS: '4',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
    detached: true,
  },
);
let serverLog = '';
server.stderr.on('data', chunk => (serverLog = (serverLog + chunk).slice(-4000)));
const origin = `http://localhost:${port}`;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
for (let i = 0; i < 100 && !(await portOpen()); i++) await pause(100);

const otherPort = await new Promise(resolve => {
  const probe = net.createServer().listen(0, '::1', () => {
    const { port: free } = probe.address();
    probe.close(() => resolve(free));
  });
});
const otherOpen = () =>
  new Promise(resolve => {
    const socket = net.connect(otherPort, '::1', () => resolve(socket.end() && true));
    socket.on('error', () => resolve(false));
  });
const otherServer = spawn(
  'php',
  [
    '-S',
    `[::1]:${otherPort}`,
    '-t',
    path.join(site, 'public'),
    path.join(root, 'tests/studio_router.php'),
  ],
  {
    env: {
      ...process.env,
      STUDIO_DATA: data,
      STUDIO_PORT: String(port),
      PHP_CLI_SERVER_WORKERS: '2',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
    detached: true,
  },
);
otherServer.stderr.on('data', chunk => (serverLog = (serverLog + chunk).slice(-4000)));
for (let i = 0; i < 100 && !(await otherOpen()); i++) await pause(100);
const otherAddress = { host: '::1', port: otherPort };

function request(h, { method = 'POST', body, headers = {}, cookie, via } = {}) {
  const head = { 'User-Agent': 'bollekort-build/1.0', 'Sec-Fetch-Site': 'same-origin', ...headers };
  if (method === 'POST' && !('Origin' in headers)) head.Origin = origin;
  if (method === 'POST' && !('Content-Type' in headers)) head['Content-Type'] = 'application/json';
  if (cookie) head.Cookie = `studio=${cookie}`;
  for (const [name, value] of Object.entries(head)) if (value === null) delete head[name];
  const payload =
    method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body ?? {})) : undefined;
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: via?.host ?? '127.0.0.1',
        port: via?.port ?? port,
        path: `/api.php?h=${h}`,
        method,
        headers: head,
      },
      res => {
        const parts = [];
        res.on('data', part => parts.push(part));
        res.on('end', () => {
          const text = Buffer.concat(parts).toString();
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          const line = (res.headers['set-cookie'] ?? []).find(item => item.startsWith('studio='));
          const cookieValue = line ? line.slice(7).split(';')[0] : null;
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text,
            json,
            line,
            cookie: cookieValue,
          });
        });
      },
    );
    req.on('error', reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}
const getRoute = (h, cookie, headers) => request(h, { method: 'GET', cookie, headers });
const failure = (response, status, code) =>
  response.status === status && response.text === JSON.stringify({ ok: false, fejl: code });

let offset = 0;
const advance = seconds => {
  offset += seconds;
  fs.writeFileSync(path.join(data, 'test-offset'), String(offset));
};
const freshWindow = () => advance(3601);

const secrets = new Set();
function cli(...args) {
  return cliWith({}, ...args);
}
function cliWith(env, ...args) {
  const run = spawnSync('php', [path.join(site, 'app/studio_admin.php'), ...args], {
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, STUDIO_DATA: data, STUDIO_TEST: '1', ...env },
  });
  return { code: run.status, signal: run.signal, out: run.stdout ?? '', err: run.stderr ?? '' };
}
const refusalLines = () =>
  Number(
    spawnSync(
      'php',
      [
        '-r',
        'require getenv("STUDIO_APP") . "/start.php"; echo db_run("SELECT COUNT(*) FROM logbog WHERE art = \'afvist\'")->fetchColumn();',
      ],
      {
        encoding: 'utf8',
        env: { ...process.env, STUDIO_DATA: data, STUDIO_APP: path.join(site, 'app') },
      },
    ).stdout,
  );
const sessionRows = () =>
  Number(
    spawnSync(
      'php',
      [
        '-r',
        'require getenv("STUDIO_APP") . "/start.php"; echo db_run("SELECT COUNT(*) FROM session")->fetchColumn();',
      ],
      {
        encoding: 'utf8',
        env: { ...process.env, STUDIO_DATA: data, STUDIO_APP: path.join(site, 'app') },
      },
    ).stdout,
  );
function invite(command, name) {
  const run = cli(command, name);
  const match = /#invit=([A-Za-z0-9_-]{43})\n/.exec(run.out);
  if (match) secrets.add(match[1]);
  return { ...run, code: match ? match[1] : null, exit: run.code };
}

const strip = answer => {
  const copy = structuredClone(answer);
  if (copy.clientExtensionResults?.prf) delete copy.clientExtensionResults.prf.results;
  return copy;
};
const remember = response => {
  if (response.cookie) secrets.add(response.cookie);
  return response;
};

async function register(authenticator, code, prf = true) {
  const start = await request('opret-start', { body: { kode: code } });
  const answer = authenticator.register(start.json.valg);
  secrets.add(start.json.valg.challenge);
  return remember(await request('opret-slut', { body: { kode: code, svar: strip(answer), prf } }));
}

async function login(authenticator, tweak = {}, cookie) {
  const start = await request('ind-start');
  secrets.add(start.json.valg.challenge);
  const answer = authenticator.assert(start.json.valg, tweak);
  return remember(await request('ind-slut', { body: { svar: strip(answer) }, cookie }));
}

async function stepUp(authenticator, cookie, tweak = {}) {
  const start = await request('trin-start', { cookie });
  secrets.add(start.json.valg.challenge);
  const answer = authenticator.assert(start.json.valg, tweak);
  return request('trin-slut', { body: { svar: strip(answer) }, cookie });
}

try {
  const badName = cli('inviter', '<script>');
  check('cli: inviter refuses a bad name', badName.code === 2, badName.out);
  const first = invite('inviter', 'Test A');
  check(
    'cli: inviter prints a link with the code in the fragment',
    first.exit === 0 &&
      first.code !== null &&
      /https:\/\/studio\.ostmedbolle\.dk\/#invit=/.test(first.out),
    first.out,
  );
  const seen = await request('invit-se', { body: { kode: first.code } });
  check(
    'invit-se: names the invitee',
    seen.status === 200 && seen.json.navn === 'Test A',
    seen.json,
  );
  const unknown = await request('invit-se', { body: { kode: b64u(randomBytes(32)) } });
  const malformed = await request('invit-se', { body: { kode: 'abc' } });
  const missing = await request('invit-se', { body: {} });
  check(
    'invit-se: unknown, malformed and missing codes answer 404 mangler',
    failure(unknown, 404, 'mangler') &&
      failure(malformed, 404, 'mangler') &&
      failure(missing, 404, 'mangler'),
  );

  const start = await request('opret-start', { body: { kode: first.code } });
  const valg = start.json?.valg;
  check(
    'opret-start: creation options as the spec',
    start.status === 200 &&
      valg.rp.id === 'localhost' &&
      valg.rp.name === 'BMO Studio' &&
      valg.user.name === 'Test A' &&
      valg.user.displayName === 'Test A' &&
      Buffer.from(valg.user.id, 'base64url').length === 16 &&
      Buffer.from(valg.challenge, 'base64url').length === 32,
    valg,
  );
  check(
    'opret-start: algorithms -8, -7, -257 in order',
    JSON.stringify(valg.pubKeyCredParams.map(item => item.alg)) === '[-8,-7,-257]',
  );
  check(
    'opret-start: resident key, UV required, no attestation, 120 s',
    valg.authenticatorSelection.residentKey === 'required' &&
      valg.authenticatorSelection.userVerification === 'required' &&
      valg.attestation === 'none' &&
      valg.timeout === 120000 &&
      Array.isArray(valg.excludeCredentials) &&
      valg.excludeCredentials.length === 0,
  );
  check('opret-start: PRF input', valg.extensions?.prf?.eval?.first === PRF_INPUT);

  const authA = new SoftAuthenticator({ origin });
  const raw = authA.register(valg);
  check(
    'authenticator gives PRF results to strip',
    typeof raw.clientExtensionResults.prf.results.first === 'string',
  );
  const withResults = await request('opret-slut', {
    body: { kode: first.code, svar: raw, prf: true },
  });
  check(
    'opret-slut: refuses a body that carries PRF results',
    failure(withResults, 400, 'format'),
    withResults.text,
  );
  const noPrfFlag = await request('opret-slut', { body: { kode: first.code, svar: strip(raw) } });
  check('opret-slut: prf flag required', failure(noPrfFlag, 400, 'format'));
  const notObject = await request('opret-slut', {
    body: { kode: first.code, svar: 'x', prf: true },
  });
  check('opret-slut: svar must be an object', failure(notObject, 400, 'format'));

  const consumed = [];
  for (const [name, tweak] of [
    ['wrong origin', { origin: 'http://evil.example' }],
    ['wrong rpId', { rpId: 'evil.example' }],
    ['no UV', { flags: { uv: false } }],
  ]) {
    const again = await request('opret-start', { body: { kode: first.code } });
    consumed.push(again.json.valg);
    const bad = await request('opret-slut', {
      body: { kode: first.code, svar: strip(authA.register(again.json.valg, tweak)), prf: true },
    });
    check(`opret-slut: ${name} refused`, failure(bad, 422, 'ugyldig'), bad.text);
  }
  const replayRegistration = await request('opret-slut', {
    body: { kode: first.code, svar: strip(authA.register(consumed[0])), prf: true },
  });
  check(
    'opret-slut: a used challenge is refused',
    failure(replayRegistration, 422, 'ugyldig'),
    replayRegistration.text,
  );

  const created = await register(authA, first.code);
  const me = created.json;
  check(
    'opret-slut: answers as mig and sets the session',
    created.status === 200 &&
      me.inde === true &&
      me.medlem.navn === 'Test A' &&
      /^[0-9a-f]{16}$/.test(me.passkey.id) &&
      me.passkey.prf === true &&
      me.trin <= 1 &&
      created.cookie?.length === 43,
    created.text,
  );
  check(
    'session cookie attributes',
    /^studio=[A-Za-z0-9_-]{43}; Max-Age=43200; Path=\/; HttpOnly; SameSite=Strict$/.test(
      created.line ?? '',
    ),
    created.line,
  );
  const cookieA = created.cookie;
  const mine = await getRoute('mig', cookieA);
  check(
    'mig: logged in',
    mine.json?.inde === true && mine.json.medlem.id === me.medlem.id && mine.json.udloeber > 0,
    mine.json,
  );
  const anonymous = await getRoute('mig');
  check(
    'mig: no cookie is inde:false',
    anonymous.status === 200 &&
      anonymous.json.inde === false &&
      Object.keys(anonymous.json).length === 2,
  );

  const usedSee = await request('invit-se', { body: { kode: first.code } });
  const usedStart = await request('opret-start', { body: { kode: first.code } });
  check(
    'a used invite answers 404 mangler',
    failure(usedSee, 404, 'mangler') && failure(usedStart, 404, 'mangler'),
  );
  const again = invite('inviter', 'Test A');
  check(
    'cli: inviter refuses an existing member',
    again.exit === 1 && again.code === null,
    again.out,
  );

  const second = invite('inviter', 'Test B');
  advance(86401);
  const expired = await request('invit-se', { body: { kode: second.code } });
  check('an expired invite answers 404 mangler', failure(expired, 404, 'mangler'));
  check(
    'unknown, used and expired answer alike',
    expired.text === unknown.text && usedSee.text === unknown.text,
  );
  const resent = invite('inviter', 'Test B');
  const oldSee = await request('invit-se', { body: { kode: second.code } });
  check(
    'cli: a new invite for the same name replaces the old one',
    resent.exit === 0 && failure(oldSee, 404, 'mangler'),
  );
  const authB = new SoftAuthenticator({ origin, alg: -7, counter: 5 });
  const createdB = await register(authB, resent.code);
  check(
    'second member registers with ES256 and a counter',
    createdB.status === 200 && createdB.json.medlem.navn === 'Test B',
    createdB.text,
  );

  freshWindow();
  const loginStart = await request('ind-start');
  const options = loginStart.json?.valg;
  check(
    'ind-start: request options as the spec',
    loginStart.status === 200 &&
      options.rpId === 'localhost' &&
      options.userVerification === 'required' &&
      options.timeout === 120000 &&
      Array.isArray(options.allowCredentials) &&
      options.allowCredentials.length === 0 &&
      options.extensions?.prf?.eval?.first === PRF_INPUT &&
      Buffer.from(options.challenge, 'base64url').length === 32,
    options,
  );
  const answer = authA.assert(options);
  const loggedIn = remember(await request('ind-slut', { body: { svar: strip(answer) } }));
  check(
    'ind-slut: logs in',
    loggedIn.status === 200 &&
      loggedIn.json.inde === true &&
      loggedIn.json.medlem.navn === 'Test A' &&
      loggedIn.cookie &&
      loggedIn.cookie !== cookieA,
    loggedIn.text,
  );
  const replay = await request('ind-slut', { body: { svar: strip(answer) } });
  check('ind-slut: a replayed challenge is refused', failure(replay, 422, 'ugyldig'), replay.text);

  const late = await request('ind-start');
  advance(121);
  const lateAnswer = await request('ind-slut', {
    body: { svar: strip(authA.assert(late.json.valg)) },
  });
  check(
    'ind-slut: an expired challenge is refused',
    failure(lateAnswer, 422, 'ugyldig'),
    lateAnswer.text,
  );
  const wrongOrigin = await login(authA, { origin: 'http://evil.example' });
  check('ind-slut: wrong origin refused', failure(wrongOrigin, 422, 'ugyldig'), wrongOrigin.text);
  const wrongRp = await login(authA, { rpId: 'evil.example' });
  check('ind-slut: wrong rpId refused', failure(wrongRp, 422, 'ugyldig'), wrongRp.text);

  advance(601);
  const noUv = await login(authA, { flags: { uv: false } });
  check('ind-slut: no UV refused', failure(noUv, 422, 'ugyldig'), noUv.text);
  const badSignature = await login(authA, { badSignature: true });
  check(
    'ind-slut: a bad signature is refused',
    failure(badSignature, 422, 'ugyldig'),
    badSignature.text,
  );
  const wrongHandle = await login(authA, { userHandle: Buffer.from(createdB.json.medlem.id) });
  check(
    'ind-slut: a foreign user handle is refused',
    failure(wrongHandle, 422, 'ugyldig'),
    wrongHandle.text,
  );

  const loginB = await login(authB);
  check(
    'ind-slut: counter 6 over 5 passes',
    loginB.status === 200 && loginB.json.medlem.navn === 'Test B',
    loginB.text,
  );
  const cookieB = loginB.cookie;
  const backwards = await login(authB, { counter: 3 });
  check(
    'ind-slut: a counter going back is refused',
    failure(backwards, 422, 'ugyldig'),
    backwards.text,
  );

  advance(601);
  const planted = b64u(randomBytes(32));
  const adopted = await login(authA, {}, planted);
  check(
    'a cookie set before login is not adopted',
    adopted.status === 200 && adopted.cookie && adopted.cookie !== planted,
    adopted.line,
  );
  const plantedUse = await getRoute('test-ind', planted);
  check('the planted cookie stays logged out', failure(plantedUse, 401, 'ind'));
  const cookieA2 = adopted.cookie;
  const oldSession = await getRoute('test-ind', loggedIn.cookie);
  check('the earlier session still works', oldSession.status === 200);
  const swapped = await login(authA, {}, loggedIn.cookie);
  const swappedOld = await getRoute('test-ind', loggedIn.cookie);
  check(
    'a new login deletes the session it was sent with',
    swapped.status === 200 && failure(swappedOld, 401, 'ind'),
  );
  const cookieA3 = swapped.cookie;

  const fresh = await request('test-trin', { cookie: cookieA2, body: { tal: 1 } });
  check(
    'step-up: fresh login counts as Face ID',
    fresh.status === 200 && fresh.json.tal === 1,
    fresh.text,
  );
  advance(301);
  const stale = await request('test-trin', { cookie: cookieA2, body: { tal: 2 } });
  check('step-up: older than 5 minutes needs Face ID', failure(stale, 403, 'trin'), stale.text);
  const trinStart = await request('trin-start', { cookie: cookieA2 });
  const allowed = trinStart.json?.valg?.allowCredentials ?? [];
  check(
    'trin-start: allowCredentials are the passkeys of the member',
    allowed.length === 1 &&
      allowed[0].type === 'public-key' &&
      Buffer.from(allowed[0].id, 'base64url').equals(authA.credentialId),
    allowed,
  );
  const crossSession = await request('trin-slut', {
    cookie: cookieA3,
    body: { svar: strip(authA.assert(trinStart.json.valg)) },
  });
  check(
    'trin-slut: a challenge from another session is refused',
    failure(crossSession, 422, 'ugyldig'),
    crossSession.text,
  );
  const asLogin = await request('trin-start', { cookie: cookieA2 });
  const loginWithTrin = await request('ind-slut', {
    body: { svar: strip(authA.assert(asLogin.json.valg)) },
  });
  check(
    'ind-slut: a step-up challenge is refused for login',
    failure(loginWithTrin, 422, 'ugyldig'),
    loginWithTrin.text,
  );

  advance(601);
  const foreign = await stepUp(authB, cookieA2, { ignoreAllowList: true });
  check(
    'trin-slut: a passkey of another member is refused',
    failure(foreign, 422, 'ugyldig'),
    foreign.text,
  );
  const stepped = await stepUp(authA, cookieA2);
  check(
    'trin-slut: answers trin 0',
    stepped.status === 200 && stepped.json.trin === 0,
    stepped.text,
  );
  const afterStep = await request('test-trin', { cookie: cookieA2, body: { tal: 3 } });
  check(
    'step-up: the request passes after Face ID',
    afterStep.status === 200 && afterStep.json.tal === 3,
  );
  const trinMe = await getRoute('mig', cookieA2);
  check(
    'mig: trin counts seconds since Face ID',
    trinMe.json.trin >= 0 && trinMe.json.trin <= 2,
    trinMe.json,
  );
  const noSessionTrin = await request('trin-start');
  check('trin-start needs a session', failure(noSessionTrin, 401, 'ind'));

  const noOrigin = await request('ind-start', { headers: { Origin: null } });
  const otherOrigin = await request('ind-start', { headers: { Origin: 'http://evil.example' } });
  const crossSite = await request('ind-start', { headers: { 'Sec-Fetch-Site': 'cross-site' } });
  const crossSiteGet = await getRoute('mig', cookieA2, { 'Sec-Fetch-Site': 'cross-site' });
  check('a request without Origin is refused', failure(noOrigin, 403, 'oprindelse'));
  check('a request with another Origin is refused', failure(otherOrigin, 403, 'oprindelse'));
  check(
    'Sec-Fetch-Site: cross-site is refused',
    failure(crossSite, 403, 'oprindelse') && failure(crossSiteGet, 403, 'oprindelse'),
  );

  advance(601);
  const idle = await login(authA);
  advance(1801);
  const idleUse = await getRoute('test-ind', idle.cookie);
  check('a session ends after 30 idle minutes', failure(idleUse, 401, 'ind'));
  const long = await login(authA);
  let alive = true;
  for (let step = 0; step < 25; step++) {
    advance(1700);
    alive = alive && (await getRoute('mig', long.cookie)).json.inde === true;
  }
  check('an active session lives 12 hours', alive);
  advance(1700);
  const longUse = await getRoute('test-ind', long.cookie);
  check('a session ends after 12 hours', failure(longUse, 401, 'ind'));

  freshWindow();
  const limits = [];
  for (let i = 0; i < 11; i++) limits.push(await request('ind-start'));
  check(
    'ind-start: 10 per 10 minutes per client',
    limits.slice(0, 10).every(item => item.status === 200) &&
      limits[10].status === 429 &&
      limits[10].json?.fejl === 'ofte' &&
      limits[10].json.vent > 0,
    limits[10].text,
  );
  freshWindow();
  const perPasskey = [];
  for (let i = 0; i < 6; i++) perPasskey.push(await login(authA));
  check(
    'ind-slut: 5 per 10 minutes per passkey',
    perPasskey.slice(0, 5).every(item => item.status === 200) &&
      perPasskey[5].status === 429 &&
      perPasskey[5].json.fejl === 'ofte',
    perPasskey.map(item => item.status),
  );
  const otherKey = await login(authB);
  check('the passkey limit leaves other passkeys alone', otherKey.status === 200, otherKey.text);

  freshWindow();
  const junk = [];
  for (let i = 0; i < 6; i++)
    junk.push(
      await request('ind-slut', {
        body: { svar: { rawId: b64u(authA.credentialId) } },
        via: otherAddress,
      }),
    );
  check(
    'passkey limit: credential-id junk from another address is counted there',
    junk.slice(0, 5).every(item => failure(item, 422, 'ugyldig')) && junk[5].status === 429,
    junk.map(item => item.status),
  );
  const despiteJunk = await login(authA);
  check(
    'passkey limit: junk from another address leaves the login of that passkey alone',
    despiteJunk.status === 200,
    despiteJunk.text,
  );
  const stepDespiteJunk = despiteJunk.cookie
    ? await stepUp(authA, despiteJunk.cookie)
    : despiteJunk;
  check('passkey limit: and its step-up', stepDespiteJunk.status === 200, stepDespiteJunk.text);
  const anonymousStarts = [];
  for (let i = 0; i < 11; i++) anonymousStarts.push(await request('trin-start'));
  check(
    'trin-start: posts without a cookie are 401 and use no budget',
    anonymousStarts.every(item => failure(item, 401, 'ind')),
    anonymousStarts.map(item => item.status),
  );
  const ownStarts = [];
  for (let i = 0; i < 11; i++)
    ownStarts.push(await request('trin-start', { cookie: despiteJunk.cookie }));
  check(
    'trin-start: 10 per 10 minutes per session, not per address',
    ownStarts.slice(0, 9).every(item => item.status === 200) &&
      ownStarts[9].status === 429 &&
      ownStarts[10].status === 429,
    ownStarts.map(item => item.status),
  );
  const secondSession = await login(authB);
  const secondStart = await request('trin-start', { cookie: secondSession.cookie });
  check(
    'trin-start: another session on the same address still starts',
    secondStart.status === 200,
    secondStart.text,
  );
  freshWindow();
  const junkSession = await login(authA);
  const linesBefore = refusalLines();
  const junkSteps = [];
  for (let i = 0; i < 12; i++)
    junkSteps.push(
      await request('trin-slut', {
        cookie: junkSession.cookie,
        body: { svar: { rawId: b64u(randomBytes(16)) } },
      }),
    );
  const linesAfter = refusalLines();
  check(
    'trin-slut: 10 per 10 minutes per session',
    junkSteps.slice(0, 10).every(item => failure(item, 422, 'ugyldig')) &&
      junkSteps.slice(10).every(item => item.status === 429),
    junkSteps.map(item => item.status),
  );
  check(
    'trin-slut: junk posts write at most 10 Logbog lines',
    linesAfter - linesBefore === 10,
    linesAfter - linesBefore,
  );
  const writer = await login(authB);
  const writes = [];
  for (let i = 0; i < 301; i++)
    writes.push((await request('test-trin', { cookie: writer.cookie, body: { tal: i } })).status);
  const otherWriter = await request('test-trin', { cookie: junkSession.cookie, body: { tal: 1 } });
  check(
    'writes: 300 per 5 minutes per session',
    writes.slice(0, 300).every(status => status === 200) && writes[300] === 429,
    writes.filter(status => status !== 200).length,
  );
  check('writes: another session still writes', otherWriter.status === 200, otherWriter.text);
  for (let i = 0; i < 4; i++)
    await request('test-trin', { cookie: writer.cookie, body: { tal: i } });
  const sessionsBefore = sessionRows();
  const floodedOut = await request('ud', { cookie: writer.cookie });
  check(
    'writes: after 305 posts on one session ud answers 200 with Clear-Site-Data',
    floodedOut.status === 200 &&
      floodedOut.headers['clear-site-data'] === '"cache", "cookies", "storage"',
    floodedOut.text,
  );
  check(
    'writes: and the session row is gone',
    sessionRows() === sessionsBefore - 1 &&
      (await request('test-ind', { method: 'GET', cookie: writer.cookie })).status === 401,
    sessionRows(),
  );
  freshWindow();
  const invites = [];
  for (let i = 0; i < 11; i++)
    invites.push(await request('invit-se', { body: { kode: b64u(randomBytes(32)) } }));
  check(
    'invit-se: 10 per hour per client',
    invites.slice(0, 10).every(item => item.status === 404) &&
      invites[10].status === 429 &&
      invites[10].json.vent > 0,
  );
  const starts = [];
  for (let i = 0; i < 11; i++)
    starts.push(await request('opret-start', { body: { kode: b64u(randomBytes(32)) } }));
  check(
    'opret-start: 10 per hour per client',
    starts.slice(0, 10).every(item => item.status === 404) && starts[10].status === 429,
  );

  freshWindow();
  const keepA = await login(authA);
  const keepB = await login(authB);
  const device = invite('inviter-enhed', 'Test A');
  const deviceStart = await request('opret-start', { body: { kode: device.code } });
  const excluded = deviceStart.json?.valg?.excludeCredentials ?? [];
  check(
    'inviter-enhed: excludeCredentials lists the passkeys of the member',
    excluded.length === 1 &&
      Buffer.from(excluded[0].id, 'base64url').equals(authA.credentialId) &&
      deviceStart.json.valg.user.id === valg.user.id,
    deviceStart.json,
  );
  const authA2 = new SoftAuthenticator({ origin, alg: -257 });
  const answerA2 = authA2.register(deviceStart.json.valg);
  const createdA2 = remember(
    await request('opret-slut', { body: { kode: device.code, svar: strip(answerA2), prf: false } }),
  );
  check(
    'inviter-enhed: a second passkey for the same member',
    createdA2.status === 200 &&
      createdA2.json.medlem.id === me.medlem.id &&
      createdA2.json.passkey.id !== me.passkey.id &&
      createdA2.json.passkey.prf === false,
    createdA2.text,
  );
  const loginA2 = await login(authA2);
  check(
    'login with the RS256 passkey',
    loginA2.status === 200 && loginA2.json.passkey.id === createdA2.json.passkey.id,
    loginA2.text,
  );
  const list = cli('medlemmer');
  check(
    'cli: medlemmer lists names, devices and last use',
    list.code === 0 &&
      list.out.includes('Test A') &&
      list.out.includes('Test B') &&
      list.out.includes(me.passkey.id) &&
      list.out.includes(createdA2.json.passkey.id) &&
      /sidst brugt \d{4}-\d\d-\d\d/.test(list.out),
    list.out,
  );

  const dropKey = cli('fjern-passkey', createdA2.json.passkey.id);
  const droppedUse = await getRoute('test-ind', loginA2.cookie);
  const keptUse = await getRoute('test-ind', keepA.cookie);
  check(
    'cli: fjern-passkey ends the sessions of that passkey at once',
    dropKey.code === 0 && failure(droppedUse, 401, 'ind') && keptUse.status === 200,
    dropKey.out,
  );
  const droppedLogin = await login(authA2);
  check('a removed passkey cannot log in', failure(droppedLogin, 422, 'ugyldig'));

  const deviceB = invite('inviter-enhed', 'Test B');
  const beforeRemove = await getRoute('test-ind', keepB.cookie);
  const removed = cli('fjern', 'Test B');
  const deviceBSee = await request('invit-se', { body: { kode: deviceB.code } });
  check(
    'cli: fjern also deletes the waiting device invitation and says so',
    deviceB.exit === 0 &&
      failure(deviceBSee, 404, 'mangler') &&
      /Den ventende invitation til Test B er også slettet/.test(removed.out),
    removed.out,
  );
  const waitingC = invite('inviter', 'Test C');
  const removedC = cli('fjern', 'Test C');
  const waitingCSee = await request('invit-se', { body: { kode: waitingC.code } });
  check(
    'cli: fjern of an unopened invitation deletes it and says so',
    waitingC.exit === 0 &&
      removedC.code === 0 &&
      /Invitationen til Test C er slettet/.test(removedC.out) &&
      failure(waitingCSee, 404, 'mangler'),
    removedC.out,
  );
  const afterRemove = await getRoute('test-ind', keepB.cookie);
  const removedMe = await getRoute('mig', keepB.cookie);
  check(
    'cli: after fjern the cookie of the member gets 401',
    beforeRemove.status === 200 &&
      removed.code === 0 &&
      failure(afterRemove, 401, 'ind') &&
      removedMe.json.inde === false,
    removed.out,
  );
  const removedLogin = await login(authB);
  check('a removed member cannot log in', failure(removedLogin, 422, 'ugyldig'));
  check('cli: fjern of an unknown name fails', cli('fjern', 'Test Z').code === 1);
  check('cli: fjern-passkey refuses a bad id', cli('fjern-passkey', 'xyz').code === 2);

  const out = await request('ud', { cookie: keepA.cookie });
  check(
    'ud: clears the site',
    out.status === 200 &&
      out.headers['clear-site-data'] === '"cache", "cookies", "storage"' &&
      /^studio=; Max-Age=0;/.test(out.line ?? ''),
    out.headers,
  );
  const afterOut = await getRoute('test-ind', keepA.cookie);
  check('ud: the cookie is dead', failure(afterOut, 401, 'ind'));
  const outAgain = await request('ud', { cookie: keepA.cookie });
  check('ud needs a session', failure(outAgain, 401, 'ind'));

  const verify = cli('logbog', 'tjek');
  check(
    'logbog: the chain verifies',
    verify.code === 0 && verify.out.startsWith('Logbogen er hel'),
    verify.out,
  );
  const lines = cli('logbog', 'vis', '500').out;
  const kinds = new Set([...lines.matchAll(/^\s*\d+\s+\S+ \S+\s+(\S+)/gm)].map(match => match[1]));
  for (const kind of ['invit', 'opret', 'ind', 'trin', 'ud', 'afvist', 'fjern']) {
    check(`logbog: has ${kind} lines`, kinds.has(kind), [...kinds]);
  }
  check('logbog: the counter refusal says klon', /afvist\s+\S+\s+\{"grund":"klon"/.test(lines));
  for (const reason of [
    'udfordring',
    'oprindelse',
    'rpid',
    'uv',
    'signatur',
    'haandtag',
    'ukendt',
    'invit',
  ]) {
    check(`logbog: afvist ${reason}`, lines.includes(`"grund":"${reason}"`));
  }
  const leaked = [...secrets].filter(secret => lines.includes(secret));
  check(
    'logbog: no codes, cookies or challenges',
    secrets.size > 20 && leaked.length === 0,
    leaked.length,
  );

  const keysDir = path.join(data, 'noegler');
  const keyFiles = () =>
    fs
      .readdirSync(keysDir)
      .filter(name => !name.startsWith('._'))
      .sort();
  const versionNow = Math.max(
    ...keyFiles()
      .map(name => /^master-(\d+)\.key$/.exec(name)?.[1])
      .filter(Boolean)
      .map(Number),
  );
  const leftover = path.join(keysDir, `master-${versionNow + 1}.key`);
  fs.writeFileSync(leftover, randomBytes(32).toString('hex'), { mode: 0o600 });
  advance(601);
  const withLeftover = await login(authA);
  check(
    'rotation: a key file left by a rotation that died before its commit leaves login working',
    withLeftover.status === 200,
    withLeftover.text,
  );
  fs.rmSync(leftover);
  for (const step of ['locked', 'key-written', 'resealed', 'renamed', 'committed']) {
    const stopped = cliWith({ STUDIO_TEST_STOP: step }, 'noegler', 'roter');
    advance(601);
    const after = await login(authA);
    const whole = cli('logbog', 'tjek');
    check(
      `rotation stopped at ${step}: login works and the Logbog is whole`,
      stopped.signal === 'SIGKILL' && after.status === 200 && whole.code === 0,
      [stopped.code, stopped.signal, after.text, whole.out],
    );
  }
  const finished = cli('noegler', 'roter');
  const finalVersion = /nøgle (\d+)/.exec(finished.out)?.[1];
  advance(601);
  const afterFinish = await login(authA);
  const retired = fs.existsSync(path.join(keysDir, 'udgaaet'))
    ? fs.readdirSync(path.join(keysDir, 'udgaaet'))
    : [];
  check(
    'rotation: after the stops the next rotation finishes and retires every older key',
    finished.code === 0 &&
      afterFinish.status === 200 &&
      cli('logbog', 'tjek').code === 0 &&
      keyFiles().join(',') === `master-${finalVersion}.key,udgaaet` &&
      retired.includes('master-1.key') &&
      !keyFiles().some(name => name.endsWith('.ny')),
    [finished.out + finished.err, keyFiles(), retired],
  );
} catch (error) {
  check('no exception', false, String(error?.stack ?? error));
} finally {
  for (const child of [server, otherServer]) {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {}
  }
  for (let i = 0; i < 50 && ((await portOpen()) || (await otherOpen())); i++) await pause(100);
  for (const [child, open] of [
    [server, portOpen],
    [otherServer, otherOpen],
  ]) {
    if (await open()) {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {}
    }
  }
  for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true });
}

if (failed > 0 && serverLog.includes('studio:'))
  console.log(
    serverLog
      .split('\n')
      .filter(line => line.includes('studio:'))
      .slice(-5)
      .join('\n'),
  );
console.log(`ok ${passed}, fail ${failed}`);
process.exit(failed > 0 ? 1 : 0);
