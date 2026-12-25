import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit } from '../support/browsers.mjs';
import { ROOT } from '../support/paths.mjs';

const buildName = process.env.STUDIO_BUILD || 'studio/dist';
const build = path.resolve(ROOT, buildName);
const appFolder = path.join(build, 'app');
const NODE = process.execPath;
const IDS = ['forbindelse', 'login', 'data', 'e2e', 'udgivelser', 'logbog', 'backup', 'statistik'];
const LABELS = [
  'Forbindelse',
  'Login',
  'Data på serveren',
  'Ende til ende',
  'Udgivelser',
  'Logbog',
  'Backup',
  'Statistik',
];
let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : `: ${String(detail).slice(0, 400)}`}`);
}

const AUTHENTICATOR = {
  protocol: 'ctap2',
  ctap2Version: 'ctap2_1',
  transport: 'internal',
  hasResidentKey: true,
  hasUserVerification: true,
  isUserVerified: true,
  hasPrf: true,
  automaticPresenceSimulation: true,
};

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const b64u = bytes => Buffer.from(bytes).toString('base64url');
const sha = (...parts) => crypto.createHash('sha256').update(Buffer.concat(parts)).digest();
const iso = unix => new Date(unix * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
const message = (nr, tid, key, rod, log) =>
  ['bmo-studio/v1/udgivet', String(nr), tid, String(key), rod, log].join('\n');

function rootHex(leaves) {
  const walk = list => {
    if (list.length === 0) return sha();
    if (list.length === 1) return list[0];
    let size = 1;
    while (size * 2 < list.length) size *= 2;
    return sha(Buffer.of(1), walk(list.slice(0, size)), walk(list.slice(size)));
  };
  return walk(leaves.map(leaf => sha(Buffer.of(0), Buffer.from(leaf)))).toString('hex');
}

function makeTeam(secret) {
  const seed = info =>
    Buffer.from(crypto.hkdfSync('sha256', secret, Buffer.alloc(0), `bmo-studio/v1/${info}`, 32));
  const prefix = Buffer.from('302e020100300506032b657004220420', 'hex');
  const edKey = crypto.createPrivateKey({
    key: Buffer.concat([prefix, seed('sign-ed25519')]),
    format: 'der',
    type: 'pkcs8',
  });
  const mlKey = crypto.createPrivateKey({
    key: seed('sign-ml-dsa-87'),
    format: 'raw-seed',
    asymmetricKeyType: 'ml-dsa-87',
  });
  return {
    ed: text => b64u(crypto.sign(null, Buffer.from(text), edKey)),
    ml: text => b64u(crypto.sign(null, Buffer.from(text), mlKey)),
    edPublic: crypto.createPublicKey(edKey).export({ format: 'jwk' }).x,
    mlPublic: b64u(crypto.createPublicKey(mlKey).export({ format: 'raw-public' })),
  };
}

function portOpen(port) {
  return new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function makeSite(label) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), `studio-security-${label}-`));
  const env = { ...process.env, STUDIO_DATA: data, STUDIO_TEST: '1', STUDIO_NODE: NODE };
  const admin = args => {
    const run = spawnSync('php', [path.join(appFolder, 'studio_admin.php'), ...args], {
      encoding: 'utf8',
      timeout: 120000,
      env,
    });
    return { code: run.status, out: (run.stdout ?? '') + (run.stderr ?? '') };
  };
  const php = (code, args = []) => {
    const run = spawnSync(
      'php',
      ['-r', 'require getenv("STUDIO_APP") . "/start.php"; ' + code, '--', ...args],
      { encoding: 'utf8', env: { ...env, STUDIO_APP: appFolder }, maxBuffer: 64 * 1024 * 1024 },
    );
    try {
      return JSON.parse(run.stdout);
    } catch {
      return { phpFejl: (run.stderr || run.stdout).slice(0, 400) };
    }
  };
  const sql = (query, params = []) =>
    php('echo json_encode(db_run($argv[1], json_decode($argv[2], true))->fetchAll());', [
      query,
      JSON.stringify(params),
    ]);
  const mint = (name, prf = true) => {
    const run = spawnSync(
      'php',
      [path.join(ROOT, 'tests/support/studio-session.php'), '--json', name],
      {
        encoding: 'utf8',
        env: { ...env, STUDIO_APP: appFolder },
      },
    );
    const who = JSON.parse(run.stdout);
    if (!prf)
      php('tx(fn () => db_run("UPDATE passkey SET prf = 0 WHERE id = ?", [$argv[1]])); echo 1;', [
        who.passkey,
      ]);
    return who;
  };
  const file = () => path.join(data, 'udgivet.json');
  const read = () => (fs.existsSync(file()) ? fs.readFileSync(file(), 'utf8') : null);
  return { data, env, admin, php, sql, mint, file, read };
}

function importPlaces(site) {
  const text = execFileSync(NODE, [path.join(ROOT, 'studio/places-to-json.mjs')], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const target = path.join(site.data, 'import.json');
  fs.writeFileSync(target, text);
  const run = site.admin(['importer', target]);
  fs.rmSync(target);
  return run;
}

async function startServer(port, site) {
  const server = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(build, 'public'),
      path.join(ROOT, 'tests/support/studio-router.php'),
    ],
    {
      env: { ...site.env, STUDIO_PORT: String(port), PHP_CLI_SERVER_WORKERS: '4' },
      stdio: 'ignore',
      detached: true,
    },
  );
  for (let attempt = 0; attempt < 100 && !(await portOpen(port)); attempt += 1) await pause(100);
  return async () => {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {}
    for (let attempt = 0; attempt < 50 && (await portOpen(port)); attempt += 1) await pause(100);
    if (await portOpen(port)) {
      try {
        process.kill(-server.pid, 'SIGKILL');
      } catch {}
      for (let attempt = 0; attempt < 30 && (await portOpen(port)); attempt += 1) await pause(100);
    }
  };
}

function client(port) {
  const origin = `http://localhost:${port}`;
  const request = (query, { method = 'GET', body, cookie } = {}) => {
    const head = { 'User-Agent': 'bollekort-build/1.0', 'Sec-Fetch-Site': 'same-origin' };
    if (method === 'POST') {
      head.Origin = origin;
      head['Content-Type'] = 'application/json';
    }
    if (cookie) head.Cookie = `studio=${cookie}`;
    const payload = body === undefined ? undefined : JSON.stringify(body);
    return new Promise((resolve, reject) => {
      const req = http.request(
        { host: '127.0.0.1', port, path: `/api.php?h=${query}`, method, headers: head },
        res => {
          const parts = [];
          res.on('data', part => parts.push(part));
          res.on('end', () => {
            const text = Buffer.concat(parts).toString();
            let json = null;
            try {
              json = JSON.parse(text);
            } catch {}
            resolve({ status: res.statusCode, text, json });
          });
        },
      );
      req.on('error', reject);
      if (payload !== undefined) req.write(payload);
      req.end();
    });
  };
  return {
    get: (query, cookie) => request(query, { cookie }),
    post: (query, body, cookie) => request(query, { method: 'POST', body: body ?? {}, cookie }),
  };
}

const refused = (reply, status, code) =>
  reply?.status === status && reply.json?.ok === false && reply.json.fejl === code;

async function publishWith(api, cookie, team) {
  const start = await api.post('udgiv-start', {}, cookie);
  if (start.status !== 200) return { start, finish: null };
  const rod = rootHex(start.json.blade);
  const text = message(start.json.nr, iso(start.json.tid), start.json.noegle, rod, start.json.log);
  const finish = await api.post(
    'udgiv-slut',
    { nr: start.json.nr, rod, ed: team.ed(text), ml: team.ml(text) },
    cookie,
  );
  return { start, finish };
}

const rowMap = reply => Object.fromEntries((reply.json?.tjek ?? []).map(row => [row.id, row]));
const greens = reply => (reply.json?.tjek ?? []).filter(row => row.ok === true).length;
const withOne = size => b64u(Buffer.concat([Buffer.of(1), crypto.randomBytes(size - 1)]));

async function readSheet(page) {
  await page.waitForFunction(
    () =>
      /af \d tjek er grønne/.test(
        document.querySelector('[data-skaerm="sikkerhed"] .stor-status b')?.textContent ?? '',
      ),
    null,
    { timeout: 30000 },
  );
  return page.evaluate(() => ({
    banner: document.querySelector('[data-skaerm="sikkerhed"] .stor-status b').textContent,
    rows: [...document.querySelectorAll('[data-skaerm="sikkerhed"] li.tjek')].map(item => ({
      label: item.querySelector('b').textContent,
      mark: item.querySelector('.ok').getAttribute('aria-label'),
      stat: item.querySelector('.stat').textContent,
      unlock: item.querySelector('button') !== null,
    })),
  }));
}

async function webkitPass(base, cookie, expectedGreen) {
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies([{ name: 'studio', value: cookie, url: base }]);
    const errors = [];
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/#sikkerhed`);
    const sheet = await readSheet(page);
    const byLabel = Object.fromEntries(sheet.rows.map(row => [row.label, row]));
    check(
      'webkit: banner counts the green rows',
      sheet.banner === `${expectedGreen} af 8 tjek er grønne`,
      sheet.banner,
    );
    check(
      'webkit: Udgivelser is green and says the browser checked it too',
      byLabel.Udgivelser?.mark === 'Grøn' && /igen i browseren/.test(byLabel.Udgivelser.stat),
      JSON.stringify(byLabel.Udgivelser),
    );
    check(
      'webkit: Ende til ende is grey with an unlock button on a locked device',
      byLabel['Ende til ende']?.mark === 'Grå' && byLabel['Ende til ende'].unlock,
      JSON.stringify(byLabel['Ende til ende']),
    );
    await page.fill('.bevis input', 'a');
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('#bevis-steder option')].map(o => o.value),
    );
    check('webkit: the proof card lists the published places', names.length >= 100, names.length);
    await page.fill('.bevis input', names[0]);
    await page.click('.bevis .btn');
    await page.waitForSelector('.bevis-svar .tag.groen', { timeout: 20000 });
    check('webkit: the proof for a place matches the signed root', true);
    check('webkit: no page errors', errors.length === 0, errors.join('|'));
    await context.close();
  } finally {
    await browser.close();
  }
}

async function runApi(port) {
  const site = makeSite('api');
  const api = client(port);
  let stop = async () => {};
  try {
    check('api: import of 119 places', importPlaces(site).code === 0);
    stop = await startServer(port, site);
    const who = site.mint('Test A');
    const A = who.cookie;
    const team = makeTeam(crypto.randomBytes(32));

    check(
      'api: sikkerhed without a session is 401',
      refused(await api.get('sikkerhed'), 401, 'ind'),
    );
    check('api: logbog without a session is 401', refused(await api.get('logbog'), 401, 'ind'));
    check(
      'api: sikkerhed as POST is 405',
      refused(await api.post('sikkerhed', {}, A), 405, 'metode'),
    );
    check(
      'api: logbog antal 101 is 422',
      refused(await api.get('logbog&antal=101', A), 422, 'ugyldig'),
    );
    check(
      'api: logbog art with an unknown kind is 422',
      refused(await api.get('logbog&art=ind,hack', A), 422, 'ugyldig'),
    );
    check('api: logbog foer 0 is 422', refused(await api.get('logbog&foer=0', A), 422, 'ugyldig'));

    let reply = await api.get('sikkerhed', A);
    const rows = rowMap(reply);
    check(
      'api: eight rows in the spec order',
      JSON.stringify((reply.json?.tjek ?? []).map(row => row.id)) === JSON.stringify(IDS),
      reply.text,
    );
    check(
      'api: every row has ok true, false or null and a stat',
      (reply.json?.tjek ?? []).every(
        row =>
          [true, false, null].includes(row.ok) &&
          typeof row.stat === 'string' &&
          row.stat.length > 0,
      ),
    );
    check('api: tid is the check time', Number.isInteger(reply.json?.tid));
    check('api: forbindelse is grey on the test server', rows.forbindelse?.ok === null);
    check(
      'api: login is green with one passkey',
      rows.login?.ok === true && /1 medlem, 1 passkey/.test(rows.login.stat),
      rows.login?.stat,
    );
    check(
      'api: data is green with a key version',
      rows.data?.ok === true && /nøgle version 1/.test(rows.data.stat),
      rows.data?.stat,
    );
    check('api: e2e is red before any team key exists', rows.e2e?.ok === false, rows.e2e?.stat);
    check(
      'api: udgivelser is grey before the first publish',
      rows.udgivelser?.ok === null,
      rows.udgivelser?.stat,
    );
    check(
      'api: logbog is green',
      rows.logbog?.ok === true && /kæden er hel/.test(rows.logbog.stat),
      rows.logbog?.stat,
    );
    check(
      'api: backup is grey waiting for the key',
      rows.backup?.ok === null && /Venter på backupnøglen/.test(rows.backup.stat),
      rows.backup?.stat,
    );
    check('api: three green rows at the start', greens(reply) === 3, greens(reply));
    for (let again = 0; again < 6; again += 1) {
      const repeat = rowMap(await api.get('sikkerhed', A));
      check(
        `api: data stays green on a sample of 20 values (run ${again + 1})`,
        repeat.data?.ok === true,
        repeat.data?.stat,
      );
    }

    const saved = await api.post(
      'noegler-gem',
      { x: b64u(crypto.randomBytes(32)), k: b64u(crypto.randomBytes(1568)), sk: withOne(125) },
      A,
    );
    const made = await api.post(
      'hold-opret',
      { hold: withOne(1661), ed: team.edPublic, ml: team.mlPublic },
      A,
    );
    check(
      'api: device keys and team key stored',
      saved.status === 200 && made.json?.hold_nr === 1,
      made.text,
    );
    reply = await api.get('sikkerhed', A);
    check(
      'api: e2e is green when this passkey holds the team key',
      rowMap(reply).e2e?.ok === true && /version 1/.test(rowMap(reply).e2e.stat),
      rowMap(reply).e2e?.stat,
    );
    check('api: four green rows with a team key', greens(reply) === 4, greens(reply));

    const other = site.mint('Test B');
    const otherRow = rowMap(await api.get('sikkerhed', other.cookie)).e2e;
    check(
      'api: a device without the team key is grey, not green',
      otherRow?.ok === null,
      otherRow?.stat,
    );
    const noPrf = site.mint('Test B', false);
    const noPrfRow = rowMap(await api.get('sikkerhed', noPrf.cookie)).e2e;
    check('api: a passkey without PRF is grey', noPrfRow?.ok === null, noPrfRow?.stat);

    const published = await publishWith(api, A, team);
    check(
      'api: first publish succeeds',
      published.finish?.status === 200,
      published.finish?.text ?? published.start.text,
    );
    reply = await api.get('sikkerhed', A);
    check(
      'api: udgivelser is green after the publish',
      rowMap(reply).udgivelser?.ok === true &&
        /Udgivelse 1, 119 steder/.test(rowMap(reply).udgivelser.stat),
      rowMap(reply).udgivelser?.stat,
    );
    check('api: five green rows after the publish', greens(reply) === 5, greens(reply));

    const pair = {
      x: crypto.generateKeyPairSync('x25519').publicKey.export({ format: 'jwk' }).x,
      k: b64u(crypto.generateKeyPairSync('ml-kem-1024').publicKey.export({ format: 'raw-public' })),
    };
    check(
      'api: the backup key is stored',
      site.admin(['backup', 'noegle', pair.x, pair.k]).code === 0,
    );
    const waiting = rowMap(await api.get('sikkerhed', A)).backup;
    check(
      'api: backup is grey with a key and no backup yet',
      waiting?.ok === null && /første backup/.test(waiting.stat),
      waiting?.stat,
    );
    const made2 = site.admin(['backup']);
    check('api: a backup is made', made2.code === 0, made2.out);
    const fresh = rowMap(await api.get('sikkerhed', A)).backup;
    check(
      'api: backup is green when the newest is under 8 days old',
      fresh?.ok === true,
      fresh?.stat,
    );
    check('api: six green rows with a fresh backup', greens(await api.get('sikkerhed', A)) === 6);

    const stats = JSON.stringify(rowMap(await api.get('sikkerhed', A)));
    check(
      'api: the reply holds no path, key file or hash',
      !stats.includes(site.data) &&
        !/master|noegler|backup\//.test(stats) &&
        !/[0-9a-f]{32}/.test(stats),
      stats.slice(0, 200),
    );

    await webkitPass(`http://localhost:${port}`, A, 5);

    const files = fs
      .readdirSync(path.join(site.data, 'backup'))
      .filter(name => name.endsWith('.bmo'));
    const backupPath = path.join(site.data, 'backup', files[0]);
    const old = new Date(Date.now() - 9 * 86400 * 1000);
    fs.utimesSync(backupPath, old, old);
    const stale = rowMap(await api.get('sikkerhed', A)).backup;
    check(
      'api: backup turns red when the newest is 9 days old',
      stale?.ok === false && /9 dage/.test(stale.stat),
      stale?.stat,
    );
    const young = new Date(Date.now() - 7 * 86400 * 1000);
    fs.utimesSync(backupPath, young, young);
    check(
      'api: backup is green at 7 days',
      rowMap(await api.get('sikkerhed', A)).backup?.ok === true,
    );
    const truncated = fs.readFileSync(backupPath);
    fs.writeFileSync(backupPath, 'x'.repeat(2000));
    const junk = rowMap(await api.get('sikkerhed', A)).backup;
    check('api: a file that is not a backup is red', junk?.ok === false, junk?.stat);
    fs.writeFileSync(backupPath, truncated);
    check(
      'api: the real backup is green again',
      rowMap(await api.get('sikkerhed', A)).backup?.ok === true,
    );

    const original = site.sql('SELECT art FROM logbog WHERE nr = 1');
    check(
      'api: the first line is the import',
      original[0]?.art === 'import',
      JSON.stringify(original),
    );
    site.php('tx(fn () => db_run("UPDATE logbog SET art = ? WHERE nr = ?", ["vis", 1])); echo 1;');
    const broken = await api.get('sikkerhed', A);
    check(
      'api: a changed Logbog line turns logbog red',
      rowMap(broken).logbog?.ok === false && /brudt ved linje 1/.test(rowMap(broken).logbog.stat),
      rowMap(broken).logbog?.stat,
    );
    check('api: the count follows (five green)', greens(broken) === 5, greens(broken));
    const brokenLog = await api.get('logbog', A);
    check('api: the logbog route says the chain is not whole', brokenLog.json?.hel === false);
    site.php(
      'tx(fn () => db_run("UPDATE logbog SET art = ? WHERE nr = ?", [$argv[1], 1])); echo 1;',
      [original[0]?.art ?? 'import'],
    );
    check(
      'api: logbog is green again when the line is put back',
      rowMap(await api.get('sikkerhed', A)).logbog?.ok === true,
    );

    const goodText = site.read();
    const goodFile = JSON.parse(goodText);
    const change = patch => {
      const copy = JSON.parse(goodText);
      patch(copy);
      fs.writeFileSync(site.file(), JSON.stringify(copy));
    };
    change(file => {
      file.blade[0] = file.blade[0].replace('"navn":"', '"navn":"X');
    });
    const leaf = rowMap(await api.get('sikkerhed', A)).udgivelser;
    check(
      'api: a changed leaf turns udgivelser red',
      leaf?.ok === false && /passer ikke til deres fingeraftryk/.test(leaf.stat),
      leaf?.stat,
    );
    change(file => {
      file.sig.ed25519 = b64u(crypto.randomBytes(64));
    });
    const edBad = rowMap(await api.get('sikkerhed', A)).udgivelser;
    check(
      'api: a changed Ed25519 signature is red',
      edBad?.ok === false && /Ed25519/.test(edBad.stat),
      edBad?.stat,
    );
    change(file => {
      file.sig.mldsa87 = b64u(crypto.randomBytes(4627));
    });
    const mlBad = rowMap(await api.get('sikkerhed', A)).udgivelser;
    check(
      'api: a changed ML-DSA-87 signature is red',
      mlBad?.ok === false && /ML-DSA-87/.test(mlBad.stat),
      mlBad?.stat,
    );
    change(file => {
      file.rod = '0'.repeat(64);
    });
    check(
      'api: a changed root is red',
      rowMap(await api.get('sikkerhed', A)).udgivelser?.ok === false,
    );
    fs.rmSync(site.file());
    const gone = rowMap(await api.get('sikkerhed', A)).udgivelser;
    check(
      'api: a missing file after a publish is red',
      gone?.ok === false && /mangler/.test(gone.stat),
      gone?.stat,
    );
    fs.writeFileSync(site.file(), goodText, { mode: 0o600 });
    const healed = await api.get('sikkerhed', A);
    check(
      'api: the file put back is green and the count is six',
      rowMap(healed).udgivelser?.ok === true && greens(healed) === 6,
      greens(healed),
    );

    const signedHead = site.sql('SELECT log FROM udgivelse WHERE nr = 1')[0]?.log;
    site.php(
      'tx(fn () => db_run("UPDATE udgivelse SET log = ? WHERE nr = 1", [str_repeat("1", 64)])); echo 1;',
    );
    const headBad = await api.get('sikkerhed', A);
    const headText = /Logbogen passer ikke med det, udgivelse 1 har underskrevet/;
    check(
      'api: a signed Logbog head that no longer matches turns udgivelser red with its text',
      rowMap(headBad).udgivelser?.ok === false && headText.test(rowMap(headBad).udgivelser.stat),
      rowMap(headBad).udgivelser?.stat,
    );
    check(
      'api: the same cause turns logbog red with its text',
      rowMap(headBad).logbog?.ok === false && headText.test(rowMap(headBad).logbog.stat),
      rowMap(headBad).logbog?.stat,
    );
    check('api: the count follows (four green)', greens(headBad) === 4, greens(headBad));
    site.php(
      'tx(fn () => db_run("UPDATE udgivelse SET log = ? WHERE nr = 1", [$argv[1]])); echo 1;',
      [signedHead],
    );
    check(
      'api: the head put back is green and the count is six',
      greens(await api.get('sikkerhed', A)) === 6,
    );

    site.php(
      'tx(fn () => log_append("noegle", $argv[1], ["hold" => 1, "passkey" => "abc", "navn" => "Jens", "enhed" => "iPhone", "retur" => true])); tx(fn () => log_append("noegle", $argv[1], ["passkey" => "abc", "aftryk" => "0123456789abcdef"])); for ($n = 0; $n < 62; $n++) { tx(fn () => log_append("afvist", $argv[1], ["grund" => "ukendt"])); } echo 1;',
      [who.medlem],
    );
    const keyLines = (await api.get('logbog&antal=100&art=noegle', A)).json?.linjer ?? [];
    const handBack = keyLines.find(line => line.tekst?.retur === true);
    const deviceKey = keyLines.find(line => line.tekst?.aftryk !== undefined);
    check(
      'api: a hand-back line carries retur, navn and enhed and no passkey id',
      handBack?.tekst.navn === 'Jens' &&
        handBack.tekst.enhed === 'iPhone' &&
        !('passkey' in handBack.tekst),
      JSON.stringify(handBack),
    );
    check(
      'api: a device key line carries the 16 hex fingerprint, the member and no passkey id',
      deviceKey?.tekst.aftryk === '0123456789abcdef' &&
        deviceKey.navn === 'Test A' &&
        !('passkey' in deviceKey.tekst),
      JSON.stringify(deviceKey),
    );
    const refusals = (await api.get('logbog&antal=100&art=afvist', A)).json?.linjer ?? [];
    const memberCeiling = refusals.find(
      line => line.tekst?.grund === 'loft' && line.navn === 'Test A',
    );
    check(
      'api: the ceiling line of a member carries the member',
      memberCeiling?.tekst.loft === 60,
      JSON.stringify(memberCeiling),
    );

    site.php(
      'for ($n = 0; $n < 64; $n++) { tx(fn () => log_append("afvist", null, ["grund" => "ukendt", "passkey" => "abc", "aendring" => "x"])); } echo 1;',
    );
    const page1 = await api.get('logbog&antal=5', A);
    const lines = page1.json?.linjer ?? [];
    check(
      'api: logbog gives 5 lines, newest first',
      lines.length === 5 &&
        lines.every((line, index) => index === 0 || lines[index - 1].nr > line.nr),
      page1.text.slice(0, 200),
    );
    check(
      'api: a line has nr, tid, navn, art, tekst and a 12 hex chain code',
      lines.every(
        line =>
          Number.isInteger(line.nr) &&
          Number.isInteger(line.tid) &&
          /^[0-9a-f]{12}$/.test(line.kaede) &&
          typeof line.art === 'string',
      ),
    );
    check(
      'api: the 61st refusal line is the ceiling line',
      lines[0]?.tekst?.grund === 'loft' && lines[0].tekst.loft === 60,
      JSON.stringify(lines[0]),
    );
    check(
      'api: logbog tekst never holds ids, only display fields',
      !page1.text.includes('"passkey"') &&
        !page1.text.includes('"aendring"') &&
        !page1.text.includes('"raekke"'),
    );
    const second = await api.get(`logbog&antal=5&foer=${lines[4].nr}`, A);
    check(
      'api: foer pages further back with no overlap',
      second.json?.linjer.length === 5 && second.json.linjer[0].nr < lines[4].nr,
      second.text.slice(0, 160),
    );
    const onlyBackup = await api.get('logbog&antal=100&art=backup', A);
    check(
      'api: art filters by kind',
      onlyBackup.json?.linjer.length >= 2 &&
        onlyBackup.json.linjer.every(line => line.art === 'backup'),
      onlyBackup.text.slice(0, 200),
    );
    const kinds = await api.get('logbog&antal=100&art=ind,udgiv', A);
    check(
      'api: art takes several kinds',
      kinds.json?.linjer.every(line => ['ind', 'udgiv'].includes(line.art)) &&
        kinds.json.linjer.some(line => line.art === 'udgiv'),
    );
    const names = (await api.get('logbog&antal=100&art=udgiv', A)).json?.linjer.map(
      line => line.navn,
    );
    check(
      'api: the member name comes through, null for system lines',
      names?.[0] === 'Test A',
      JSON.stringify(names),
    );
    const big = await api.get('logbog&antal=100', A);
    check(
      'api: a page of 100 holds every line here',
      big.json?.linjer.length > 60 && big.json.hel === true,
      big.json?.linjer.length,
    );
    check(
      'api: the data row still opens everything after all that',
      rowMap(await api.get('sikkerhed', A)).data?.ok === true,
    );
  } finally {
    await stop();
    fs.rmSync(site.data, { recursive: true, force: true });
  }
}

async function runSmall(port) {
  const site = makeSite('small');
  const api = client(port);
  let stop = async () => {};
  try {
    stop = await startServer(port, site);
    const who = site.mint('Test A');
    const row = rowMap(await api.get('sikkerhed', who.cookie)).data;
    check(
      'small: every value is opened on a small database',
      row?.ok === true && /^Alle \d+ værdier åbnede/.test(row.stat),
      row?.stat,
    );
    site.php(
      'tx(fn () => db_run("UPDATE passkey SET enhed = ? WHERE id = ?", [random_bytes(80), $argv[1]])); echo 1;',
      [who.passkey],
    );
    const broken = await api.get('sikkerhed', who.cookie);
    check(
      'small: a changed sealed value turns data red',
      rowMap(broken).data?.ok === false && /kunne ikke åbnes/.test(rowMap(broken).data.stat),
      rowMap(broken).data?.stat,
    );
    check('small: the count follows', greens(broken) === 2, greens(broken));
  } finally {
    await stop();
    fs.rmSync(site.data, { recursive: true, force: true });
  }
}

function pathLength(count, index) {
  if (count === 1) return 0;
  let size = 1;
  while (size * 2 < count) size *= 2;
  return index < size ? 1 + pathLength(size, index) : 1 + pathLength(count - size, index - size);
}

async function runBrowser(port) {
  const site = makeSite('ui');
  const base = `http://localhost:${port}`;
  const errors = [];
  const violations = [];
  let stop = async () => {};
  const browser = await chromium.launch();
  try {
    check('ui: import of 119 places', importPlaces(site).code === 0);
    stop = await startServer(port, site);
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.exposeBinding('__securityViolation', (source, value) => violations.push(value));
    await context.addInitScript(() =>
      document.addEventListener('securitypolicyviolation', event =>
        window.__securityViolation(`${event.violatedDirective} ${event.blockedURI}`),
      ),
    );
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on(
      'response',
      response =>
        response.status() >= 400 && errors.push(`http ${response.status()} ${response.url()}`),
    );
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: AUTHENTICATOR });
    const code = /#invit=([A-Za-z0-9_-]{43})/.exec(site.admin(['inviter', 'Test A']).out)?.[1];
    await page.goto(`${base}/#invit=${code}`);
    await page.waitForSelector('#invit:not([hidden])', { timeout: 15000 });
    const loginLabels = await page.evaluate(() =>
      [...document.querySelectorAll('#login dl.lag dt')].map(item => item.textContent),
    );
    check(
      'ui: the login page lists the eight labels',
      JSON.stringify(loginLabels) === JSON.stringify(LABELS),
      JSON.stringify(loginLabels),
    );
    await page.click('#invit-knap');
    await page.waitForSelector('body[data-vis="app"]', { timeout: 30000 });
    await page.waitForFunction(
      () => import('/assets/js/core/state.js').then(({ state }) => state.locked === false),
      null,
      { timeout: 30000 },
    );

    await page.evaluate(() => {
      location.hash = '#hjem';
    });
    const publish = page.locator('button', { hasText: 'Udgiv nu' });
    await publish.waitFor({ timeout: 30000 });
    await publish.click();
    await page.waitForSelector('.udgiv-ark', { timeout: 30000 });
    await page.click('.udgiv-ark .knapper .btn:not(.papir)');
    await page.waitForSelector('.udgiv-ark', { state: 'detached', timeout: 30000 });
    await page.waitForFunction(
      () => document.getElementById('toast')?.textContent.includes('Udgivet'),
      null,
      { timeout: 30000 },
    );
    check('ui: the first publish went through', JSON.parse(site.read() ?? '{"nr":0}').nr === 1);
    const memberId = site.sql('SELECT id FROM medlem')[0]?.id;
    site.php(
      'tx(fn () => log_append("noegle", $argv[1], ["hold" => 1, "passkey" => "x", "navn" => "Jens", "enhed" => "iPhone", "retur" => true])); tx(fn () => log_append("noegle", $argv[1], ["hold" => 1, "passkey" => "x", "navn" => "Test A", "enhed" => "iPad", "retur" => true])); tx(fn () => log_append("noegle", $argv[1], ["passkey" => "x", "aftryk" => "0123456789abcdef"])); for ($n = 0; $n < 62; $n++) { tx(fn () => log_append("afvist", $argv[1], ["grund" => "ukendt"])); } echo 1;',
      [memberId],
    );
    site.php(
      'for ($n = 0; $n < 25; $n++) { tx(fn () => log_append("ind", $argv[1], ["passkey" => "x", "enhed" => "Test"])); } for ($n = 0; $n < 62; $n++) { tx(fn () => log_append("afvist", null, ["grund" => "ukendt"])); } echo 1;',
      [memberId],
    );

    await page.evaluate(() => {
      location.hash = '#sikkerhed';
    });
    let sheet = await readSheet(page);
    let by = Object.fromEntries(sheet.rows.map(row => [row.label, row]));
    check(
      'ui: the screen shows the same eight labels as the login page',
      JSON.stringify(sheet.rows.map(row => row.label)) === JSON.stringify(loginLabels),
    );
    check('ui: six of eight are green', sheet.banner === '6 af 8 tjek er grønne', sheet.banner);
    check(
      'ui: Forbindelse and Backup are grey',
      by.Forbindelse.mark === 'Grå' && by.Backup.mark === 'Grå',
      JSON.stringify([by.Forbindelse, by.Backup]),
    );
    check(
      'ui: Ende til ende is green and says it opened on this device',
      by['Ende til ende'].mark === 'Grøn' && /åbnet på denne enhed/.test(by['Ende til ende'].stat),
      JSON.stringify(by['Ende til ende']),
    );
    check(
      'ui: Udgivelser is green and says the browser checked again',
      by.Udgivelser.mark === 'Grøn' && /igen i browseren/.test(by.Udgivelser.stat),
      JSON.stringify(by.Udgivelser),
    );
    check(
      'ui: the Ende til ende text ends with the team fingerprint in four groups',
      /åbnet på denne enhed\. Holdets fingeraftryk: ([0-9a-f]{4} ){3}[0-9a-f]{4}$/.test(
        by['Ende til ende'].stat,
      ),
      by['Ende til ende'].stat,
    );
    const printStyle = await page.evaluate(() => {
      const mark = document.querySelector('[data-skaerm="sikkerhed"] li.tjek:nth-child(4) .aftryk');
      if (!mark) return null;
      const own = getComputedStyle(mark);
      const around = getComputedStyle(mark.closest('.stat'));
      return {
        nowrap: own.whiteSpace === 'nowrap',
        sameFont: own.fontFamily === around.fontFamily && own.fontSize === around.fontSize,
        sameColor: own.color === around.color,
        sameWeight: own.fontWeight === around.fontWeight,
        oneLine: mark.getClientRects().length === 1,
      };
    });
    check(
      'ui: the fingerprint stays on one line, in the row type and colour (desktop)',
      printStyle !== null && Object.values(printStyle).every(Boolean),
      JSON.stringify(printStyle),
    );
    const shared = await page.evaluate(() =>
      import('/assets/js/core/state.js').then(({ state }) => state.checks),
    );
    check(
      'ui: state.checks is {ok: 6, total: 8}',
      shared?.ok === 6 && shared.total === 8,
      JSON.stringify(shared),
    );
    check(
      'ui: the sidebar shows the same number',
      /6 af 8 tjek er grønne/.test(await page.textContent('#side-status')),
      await page.textContent('#side-status'),
    );
    check(
      'ui: no sealed or secret word on the screen',
      !/master|noegler\/|[0-9a-f]{40}/.test(
        await page.textContent('[data-skaerm="sikkerhed"] .tjekliste'),
      ),
    );

    const file = JSON.parse(site.read());
    const first = JSON.parse(file.blade[0]);
    await page.fill('.bevis input', first.navn);
    await page.click('.bevis .btn');
    await page.waitForSelector('.bevis-svar .tag.groen', { timeout: 20000 });
    const shown = await page.evaluate(() => ({
      codes: [...document.querySelectorAll('.bevis-svar .hel-kode')].map(item => item.textContent),
      steps: document.querySelectorAll('.bevis-svar .vej li').length,
    }));
    const wanted = file.blade.findIndex(text => JSON.parse(text).navn === first.navn);
    check(
      'ui: the proof shows the leaf hash worked out in the browser',
      shown.codes[0] === sha(Buffer.of(0), Buffer.from(file.blade[wanted])).toString('hex'),
      shown.codes[0],
    );
    check('ui: the proof ends at the signed root', shown.codes[1] === file.rod);
    check(
      'ui: the proof has one step per level of the tree',
      shown.steps === pathLength(file.blade.length, wanted),
      `${shown.steps} vs ${pathLength(file.blade.length, wanted)}`,
    );
    const lastPlace = JSON.parse(file.blade[file.blade.length - 1]);
    await page.setViewportSize({ width: 320, height: 640 });
    const narrow = await page.evaluate(() => {
      const wide = [];
      for (const node of document.querySelectorAll('[data-skaerm="sikkerhed"] *')) {
        const box = node.getBoundingClientRect();
        if (
          box.width > 0 &&
          (box.right > innerWidth + 1 || box.left < -1) &&
          !node.closest('svg')
        ) {
          wide.push(
            `${node.tagName.toLowerCase()}.${node.className} ${Math.round(box.left)}..${Math.round(box.right)}`,
          );
        }
      }
      return { side: document.documentElement.scrollWidth - innerWidth, wide: wide.slice(0, 5) };
    });
    const narrowPrint = await page.evaluate(() => {
      const mark = document.querySelector('[data-skaerm="sikkerhed"] li.tjek:nth-child(4) .aftryk');
      const boxes = mark ? [...mark.getClientRects()] : [];
      return { lines: boxes.length, right: boxes[0]?.right ?? 0, width: innerWidth };
    });
    check(
      'ui: at 320 px the fingerprint stays on one line inside the screen',
      narrowPrint.lines === 1 && narrowPrint.right <= narrowPrint.width,
      JSON.stringify(narrowPrint),
    );
    check(
      'ui: at 320 px the proof and the Logbog stay inside the screen',
      narrow.side <= 0 && narrow.wide.length === 0,
      JSON.stringify(narrow),
    );
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.fill('.bevis input', lastPlace.navn);
    await page.press('.bevis input', 'Enter');
    await page.waitForFunction(
      name => document.querySelector('.bevis-svar p b')?.textContent.startsWith(name),
      lastPlace.navn,
    );
    check(
      'ui: the last place of the tree proves too (Enter works)',
      (await page.locator('.bevis-svar .tag.groen').count()) === 1,
    );
    await page.fill('.bevis input', 'Et sted som ikke findes');
    await page.click('.bevis .btn');
    check(
      'ui: an unknown name gets a plain message',
      /Vælg et sted fra listen/.test(await page.textContent('.bevis-svar')),
    );
    await page.goto(`${base}/#sikkerhed?sted=${first.slug}`);
    await page.reload();
    await page.waitForSelector('.bevis-svar .tag.groen', { timeout: 30000 });
    check('ui: #sikkerhed?sted=<slug> opens the proof by itself', true);

    await page.goto(`${base}/#sikkerhed`);
    await page.reload();
    sheet = await readSheet(page);
    by = Object.fromEntries(sheet.rows.map(row => [row.label, row]));
    check(
      'ui: after a reload the locked device turns Ende til ende grey',
      by['Ende til ende'].mark === 'Grå' &&
        by['Ende til ende'].unlock &&
        sheet.banner === '4 af 8 tjek er grønne',
      JSON.stringify([sheet.banner, by['Ende til ende']]),
    );
    await page.click('[data-skaerm="sikkerhed"] .tjek button');
    await page.waitForSelector('.trin-ark', { timeout: 10000 });
    await page.click('.trin-ark .knapper .btn:not(.papir)');
    await page.waitForFunction(
      () =>
        document.querySelector('[data-skaerm="sikkerhed"] .stor-status b')?.textContent ===
        '6 af 8 tjek er grønne',
      null,
      { timeout: 30000 },
    );
    check('ui: unlocking makes Ende til ende green by itself', true);

    const items = () => page.locator('[data-skaerm="sikkerhed"] .logbog .log li');
    check(
      'ui: the Logbog starts with 20 lines and a chain tag',
      (await items().count()) === 20 && /Kæden er hel/.test(await page.textContent('.logbog .tag')),
    );
    check(
      'ui: every line has a short chain code',
      (await page.locator('.logbog .log li code').allTextContents()).every(text =>
        /^[0-9a-f]{4}( [0-9a-f]{4}){2}$/.test(text),
      ),
    );
    await page.click('.logbog > .btn');
    await page.waitForFunction(() => document.querySelectorAll('.logbog .log li').length > 20);
    check('ui: Hent flere adds lines', (await items().count()) > 20);
    await page.click('.logbog .chip:has-text("Login")');
    await page.waitForFunction(
      () =>
        document.querySelectorAll('.logbog .log li').length > 0 &&
        [...document.querySelectorAll('.logbog .log li span')].every(s =>
          /Face ID|oprettede adgang/.test(s.textContent),
        ),
    );
    check('ui: the Login filter shows only login lines', (await items().count()) === 20);
    await page.click('.logbog .chip:has-text("Afvist")');
    await page.waitForFunction(() =>
      /Mere end 60 forsøg/.test(document.querySelector('.logbog .log li')?.textContent ?? ''),
    );
    check(
      'ui: the ceiling line reads in plain words',
      !/loft|grund/.test(await page.textContent('.logbog .log li')),
    );
    check(
      'ui: the Afvist filter has only refusals',
      (await page.locator('.logbog .log li span').allTextContents()).every(text =>
        /afvist|Mere end 60/.test(text),
      ),
    );
    await page.click('.logbog .chip:has-text("Udgivelser")');
    await page.waitForFunction(() =>
      /udgav kortet/.test(document.querySelector('.logbog .log li')?.textContent ?? ''),
    );
    check(
      'ui: the Udgivelser filter names the publish',
      /udgivelse 1, 119 steder/.test(await page.textContent('.logbog .log li')),
    );

    await page.click('.logbog .chip:has-text("Nøgler og adgang")');
    await page.waitForFunction(() =>
      /enhedsnøgle/.test(document.querySelector('.logbog .log')?.textContent ?? ''),
    );
    const keyTexts = await page.locator('.logbog .log li span').allTextContents();
    check(
      'ui: a hand-back reads in plain Danish, with the genitive of a name ending in s',
      keyTexts.some(text =>
        text.startsWith("Jens' iPhone gav en nøgle tilbage, som ikke var holdets"),
      ),
      keyTexts.join('|'),
    );
    check(
      'ui: a hand-back from a name not ending in s takes an s',
      keyTexts.some(text =>
        text.startsWith('Test As iPad gav en nøgle tilbage, som ikke var holdets'),
      ),
    );
    check(
      'ui: a new device key line names the member and shows the fingerprint in groups',
      keyTexts.some(text =>
        text.startsWith('Test A fik en ny enhedsnøgle, fingeraftryk 0123 4567 89ab cdef'),
      ),
      keyTexts.join('|'),
    );
    const raw = await page.evaluate(async () => {
      const { lineParts } = await import('/assets/js/security/log-lines.js');
      const reply = await (await fetch('/api.php?h=logbog&antal=100&art=afvist')).json();
      const text = parts =>
        parts.map(part => (typeof part === 'string' ? part : part.textContent)).join('');
      const fabricated = [
        { art: 'noegle', navn: null, tekst: {} },
        { art: 'noegle', navn: null, tekst: { retur: true } },
        { art: 'noegle', navn: 'Jens', tekst: { aftryk: 'abcd' } },
        { art: 'afvist', navn: null, tekst: { grund: 'loft', loft: 60 } },
        { art: 'afvist', navn: null, tekst: { grund: 'noget nyt' } },
        { art: 'hvadsomhelst', navn: null, tekst: { a: 1 } },
        { art: 'ret', navn: null, tekst: null },
      ];
      return {
        member: reply.linjer
          .map(line => text(lineParts(line)))
          .find(line => line.startsWith('For mange afvisninger')),
        all: [...reply.linjer, ...fabricated].map(line => text(lineParts(line))),
      };
    });
    check(
      'ui: the ceiling line of a member names the member',
      raw.member === 'For mange afvisninger for Test A i denne time, resten skrives ikke',
      raw.member,
    );
    check(
      'ui: no line ever shows raw JSON or an empty value',
      raw.all.every(text => !/[{}\[\]"]|undefined|null|object/.test(text)),
      raw.all.find(text => /[{}\[\]"]|undefined|null|object/.test(text)),
    );

    await page.evaluate(() => {
      location.hash = '#hjem';
    });
    await page.waitForSelector('[data-skaerm="hjem"] a.rund[href="#sikkerhed"]');
    check(
      'ui: the lock on Hjem carries the same number',
      /6 af 8 tjek er grønne/.test(
        (await page.getAttribute('[data-skaerm="hjem"] a.rund[href="#sikkerhed"]', 'aria-label')) ??
          '',
      ),
    );

    const goodText = site.read();
    const broken = JSON.parse(goodText);
    broken.blade[3] = broken.blade[3].replace('"navn":"', '"navn":"X');
    fs.writeFileSync(site.file(), JSON.stringify(broken));
    await page.goto(`${base}/#sikkerhed`);
    await page.reload();
    sheet = await readSheet(page);
    by = Object.fromEntries(sheet.rows.map(row => [row.label, row]));
    check(
      'ui: a changed snapshot turns Udgivelser red and the count follows',
      by.Udgivelser.mark === 'Rød' && sheet.banner === '3 af 8 tjek er grønne',
      JSON.stringify([sheet.banner, by.Udgivelser]),
    );
    check(
      'ui: the proof card is closed while the file does not pass',
      (await page.locator('.bevis .bevis-form').isHidden()) === true,
    );
    fs.writeFileSync(site.file(), goodText, { mode: 0o600 });

    const signedHead = site.sql('SELECT log FROM udgivelse WHERE nr = 1')[0]?.log;
    site.php(
      'tx(fn () => db_run("UPDATE udgivelse SET log = ? WHERE nr = 1", [str_repeat("1", 64)])); echo 1;',
    );
    await page.goto(`${base}/#sikkerhed`);
    await page.reload();
    sheet = await readSheet(page);
    by = Object.fromEntries(sheet.rows.map(row => [row.label, row]));
    const headText = /Logbogen passer ikke med det, udgivelse 1 har underskrevet/;
    check(
      'ui: a signed Logbog head that no longer matches shows Udgivelser and Logbog red with the text',
      by.Udgivelser.mark === 'Rød' &&
        by.Logbog.mark === 'Rød' &&
        headText.test(by.Udgivelser.stat) &&
        headText.test(by.Logbog.stat) &&
        sheet.banner === '2 af 8 tjek er grønne',
      JSON.stringify([sheet.banner, by.Udgivelser, by.Logbog]),
    );
    site.php(
      'tx(fn () => db_run("UPDATE udgivelse SET log = ? WHERE nr = 1", [$argv[1]])); echo 1;',
      [signedHead],
    );

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => {
      location.hash = '#mere';
    });
    await page.waitForSelector('[data-skaerm="mere"] h1');
    const help = await page.evaluate(() => ({
      heading: document.querySelector('[data-skaerm="mere"] h1').textContent,
      title: document.title,
      rows: [...document.querySelectorAll('[data-skaerm="mere"] a.rad')].filter(link =>
        link.checkVisibility(),
      ).length,
    }));
    check(
      'ui: on computers the page is Hjælp and leaves out the side column rows',
      help.heading === 'Hjælp' && help.title.startsWith('Hjælp,') && help.rows === 0,
      JSON.stringify(help),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(
      () => document.querySelector('[data-skaerm="mere"] h1')?.textContent === 'Mere',
    );
    const more = await page.evaluate(() => ({
      links: [...document.querySelectorAll('[data-skaerm="mere"] a.rad')].map(link =>
        link.getAttribute('href'),
      ),
      subs: [...document.querySelectorAll('[data-skaerm="mere"] a.rad .sub')].map(
        node => node.textContent,
      ),
      help: document.querySelector('[data-skaerm="mere"] .hjaelp')?.textContent ?? '',
      theme: document.querySelectorAll('[data-skaerm="mere"] [data-tema]').length,
      logout: document.querySelectorAll('[data-skaerm="mere"] a[href="#login"]').length,
    }));
    check(
      'ui: Mere links to Nyhedsbrev, Sikkerhed, Papirkurv and Eksport',
      JSON.stringify(more.links) ===
        JSON.stringify(['#nyhedsbrev', '#sikkerhed', '#papirkurv', '#eksport']),
      JSON.stringify(more.links),
    );
    check(
      'ui: Mere shows the check count on the Sikkerhed row',
      /tjek er grønne/.test(more.subs[1]),
      more.subs[1],
    );
    check(
      'ui: Mere has a short Hjælp text, the theme button and Log ud',
      /Udgiv/.test(more.help) && more.theme === 1 && more.logout === 1,
    );
    const before = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    await page.click('[data-skaerm="mere"] [data-tema]');
    check(
      'ui: the theme button switches dark and light',
      (await page.evaluate(() => document.documentElement.classList.contains('dark'))) !== before,
    );
    await page.click('[data-skaerm="mere"] a[href="#login"]');
    await page.waitForSelector('body[data-vis="login"]', { timeout: 15000 });
    check('ui: Log ud on Mere signs out', true);
    check('ui: no page error or failed request', errors.length === 0, errors.join('|'));
    check('ui: no content policy violation', violations.length === 0, violations.join('|'));
    await context.close();
  } finally {
    await browser.close();
    await stop();
    fs.rmSync(site.data, { recursive: true, force: true });
  }
}

async function main() {
  const port =
    Number(process.env.STUDIO_PORT ?? /dist-(\d+)$/.exec(buildName)?.[1] ?? 0) ||
    (await freePort());
  if (!fs.existsSync(path.join(appFolder, 'start.php'))) {
    console.log(`no build in ${buildName}`);
    console.log('ok 0, fail 1');
    process.exit(1);
  }
  if (await portOpen(port)) {
    console.log(`port ${port} is busy`);
    console.log('ok 0, fail 1');
    process.exit(1);
  }
  const started = Date.now();
  for (const [name, run] of [
    ['api', runApi],
    ['small', runSmall],
    ['ui', runBrowser],
  ]) {
    try {
      await run(port);
      if (process.env.STUDIO_VERBOSE)
        console.log(`${name} done at ${Math.round((Date.now() - started) / 1000)} s, ok ${ok}`);
    } catch (error) {
      check(`${name}: no exception`, false, error?.stack ?? error);
    }
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
}

main();
