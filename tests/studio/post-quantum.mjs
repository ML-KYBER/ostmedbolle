import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit } from '../support/browsers.mjs';
import { ROOT } from '../support/paths.mjs';

const build = path.resolve(ROOT, process.env.STUDIO_BUILD || 'studio/dist');
const ENGINES = ['chromium', 'noble', 'node'];
const SEEDS = [...ENGINES, 'shared'];
let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : `: ${String(detail).slice(0, 300)}`}`);
}

const b64 = bytes => Buffer.from(bytes).toString('base64');
const raw = text => Buffer.from(text, 'base64');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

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

async function startServer() {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-pq-site-'));
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-pq-data-'));
  for (const part of ['public', 'app']) {
    fs.cpSync(path.join(build, part), path.join(site, part), {
      recursive: true,
      filter: source => !path.basename(source).startsWith('._'),
    });
  }
  const port = await freePort();
  const child = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(site, 'public'),
      path.join(ROOT, 'tests/support/studio-router.php'),
    ],
    {
      env: {
        ...process.env,
        STUDIO_DATA: data,
        STUDIO_PORT: String(port),
        STUDIO_NODE: process.execPath,
        PHP_CLI_SERVER_WORKERS: '4',
      },
      stdio: 'ignore',
      detached: true,
    },
  );
  for (let attempt = 0; attempt < 100 && !(await portOpen(port)); attempt += 1) await pause(100);
  const env = {
    ...process.env,
    STUDIO_TEST: '1',
    STUDIO_DATA: data,
    STUDIO_APP: path.join(site, 'app'),
    STUDIO_NODE: process.execPath,
  };
  const php = (args, encoding = 'utf8') => execFileSync('php', args, { env, encoding }).trim();
  return {
    base: `http://localhost:${port}`,
    site,
    env,
    mint: () =>
      JSON.parse(php([path.join(ROOT, 'tests/support/studio-session.php'), 'Test A', '--json'])),
    again: (member, passkey) =>
      php([
        '-r',
        "require getenv('STUDIO_APP') . '/start.php'; echo session_create($argv[1], $argv[2]);",
        '--',
        member,
        passkey,
      ]),
    renew: () =>
      php([
        '-r',
        "require getenv('STUDIO_APP') . '/start.php'; db_run('UPDATE session SET trin = ?', [now()]);",
      ]),
    cli: (...args) =>
      spawnSync('php', [path.join(site, 'app/studio_admin.php'), ...args], {
        env,
        encoding: 'utf8',
      }),
    async stop() {
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {}
      for (let attempt = 0; attempt < 50 && (await portOpen(port)); attempt += 1) await pause(100);
      if (await portOpen(port)) {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {}
      }
      fs.rmSync(site, { recursive: true, force: true });
      fs.rmSync(data, { recursive: true, force: true });
    },
  };
}

async function pageRound(input) {
  const pq = await import('/assets/js/keys/post-quantum.js');
  const d = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));
  const e = bytes => {
    let text = '';
    for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte);
    return btoa(text);
  };
  const out = { engine: await pq.engine(), kem: {}, dsa: {}, enc: {}, dec: {}, sig: null };
  out.times = [];
  out.ver = {};
  for (const [name, seed] of Object.entries(input.kemSeeds ?? {}))
    out.kem[name] = e(await pq.kemPublicKey(d(seed)));
  for (const [name, seed] of Object.entries(input.dsaSeeds ?? {}))
    out.dsa[name] = e(await pq.dsaPublicKey(d(seed)));
  for (const [name, item] of Object.entries(input.encTo ?? {})) {
    const result = await pq.kemEncapsulate(d(out.kem[item] ?? item));
    out.enc[name] = { ct: e(result.ciphertext), ss: e(result.sharedKey) };
  }
  for (const [name, item] of Object.entries(input.dec ?? {}))
    out.dec[name] = e(await pq.kemDecapsulate(d(item.seed), d(item.ct)));
  for (let round = 0; input.sign && round < input.sign.times; round += 1) {
    const start = performance.now();
    out.sig = e(await pq.dsaSign(d(input.sign.seed), input.sign.msg));
    out.times.push(performance.now() - start);
  }
  for (const [name, item] of Object.entries(input.verify ?? {}))
    out.ver[name] = await pq.dsaVerify(d(item.pub), item.msg, d(item.sig));
  return out;
}

function nodeRound(input) {
  const kemKey = seed =>
    crypto.createPrivateKey({
      key: raw(seed),
      format: 'raw-seed',
      asymmetricKeyType: 'ml-kem-1024',
    });
  const dsaKey = seed =>
    crypto.createPrivateKey({ key: raw(seed), format: 'raw-seed', asymmetricKeyType: 'ml-dsa-87' });
  const publicOf = key => b64(crypto.createPublicKey(key).export({ format: 'raw-public' }));
  const out = { engine: 'node', kem: {}, dsa: {}, enc: {}, dec: {}, sig: null, ver: {} };
  for (const [name, seed] of Object.entries(input.kemSeeds ?? {}))
    out.kem[name] = publicOf(kemKey(seed));
  for (const [name, seed] of Object.entries(input.dsaSeeds ?? {}))
    out.dsa[name] = publicOf(dsaKey(seed));
  for (const [name, item] of Object.entries(input.encTo ?? {})) {
    const key = crypto.createPublicKey({
      key: raw(out.kem[item] ?? item),
      format: 'raw-public',
      asymmetricKeyType: 'ml-kem-1024',
    });
    const result = crypto.encapsulate(key);
    out.enc[name] = { ct: b64(result.ciphertext), ss: b64(result.sharedKey) };
  }
  for (const [name, item] of Object.entries(input.dec ?? {}))
    out.dec[name] = b64(crypto.decapsulate(kemKey(item.seed), raw(item.ct)));
  if (input.sign)
    out.sig = b64(crypto.sign(null, Buffer.from(input.sign.msg), dsaKey(input.sign.seed)));
  for (const [name, item] of Object.entries(input.verify ?? {})) {
    const key = crypto.createPublicKey({
      key: raw(item.pub),
      format: 'raw-public',
      asymmetricKeyType: 'ml-dsa-87',
    });
    out.ver[name] = crypto.verify(null, Buffer.from(item.msg), key, raw(item.sig));
  }
  return out;
}

const seeds = {
  kem: Object.fromEntries(SEEDS.map(name => [name, b64(crypto.randomBytes(64))])),
  dsa: Object.fromEntries(SEEDS.map(name => [name, b64(crypto.randomBytes(32))])),
};
const messages = Object.fromEntries(
  ENGINES.map(name => [name, `bmo-studio/v1/proeve|${name}|æøå`]),
);

function flipped(text) {
  const bytes = raw(text);
  bytes[100] ^= 1;
  return b64(bytes);
}

function verifyInput(signers, results) {
  const input = {};
  for (const signer of signers) {
    const { sig, dsa } = results[signer];
    const pub = dsa[signer];
    input[signer] = { pub, msg: messages[signer], sig };
    input[`${signer}-tekst`] = { pub, msg: `${messages[signer]}!`, sig };
    input[`${signer}-signatur`] = { pub, msg: messages[signer], sig: flipped(sig) };
  }
  return input;
}

function firstRound(me, results, earlier) {
  const others = ENGINES.filter(name => name !== me);
  return {
    kemSeeds: seeds.kem,
    dsaSeeds: seeds.dsa,
    encTo: Object.fromEntries(others.map(name => [name, name])),
    dec: Object.fromEntries(
      earlier.map(name => [name, { seed: seeds.kem[me], ct: results[name].enc[me].ct }]),
    ),
    sign: { seed: seeds.dsa[me], msg: messages[me], times: me === 'noble' ? 5 : 1 },
    verify: verifyInput(earlier, results),
  };
}

function laterRound(me, results, senders) {
  return {
    dec: Object.fromEntries(
      senders.map(name => [name, { seed: seeds.kem[me], ct: results[name].enc[me].ct }]),
    ),
    verify: verifyInput(senders, results),
  };
}

function merge(target, extra) {
  Object.assign(target.dec, extra.dec);
  Object.assign(target.ver, extra.ver);
}

const sha256 = data => crypto.createHash('sha256').update(data).digest();
const leafHash = text => sha256(Buffer.concat([Buffer.from([0]), Buffer.from(text, 'utf8')]));

function treeRoot(hashes) {
  if (hashes.length === 0) return sha256(Buffer.alloc(0));
  if (hashes.length === 1) return hashes[0];
  let split = 1;
  while (split * 2 < hashes.length) split *= 2;
  return sha256(
    Buffer.concat([
      Buffer.from([1]),
      treeRoot(hashes.slice(0, split)),
      treeRoot(hashes.slice(split)),
    ]),
  );
}

const isoTime = unix => `${new Date(unix * 1000).toISOString().slice(0, 19)}Z`;

function inApp(page, fn, arg) {
  return page.evaluate(`(async () => {
    const m = window.__pqTest ?? (window.__pqTest = {
      keys: await import('/assets/js/keys/e2e-keys.js'),
      pq: await import('/assets/js/keys/post-quantum.js'),
      b64: await import('/assets/js/core/base64url.js'),
      state: await import('/assets/js/core/state.js'),
    });
    return (${fn.toString()})(m, ${JSON.stringify(arg ?? null)});
  })()`);
}

function call(page, h, body) {
  return page.evaluate(
    ([action, payload]) =>
      fetch(
        `/api.php?h=${action}`,
        payload === null
          ? {}
          : {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            },
      ).then(async response => ({ status: response.status, body: await response.json() })),
    [h, body ?? null],
  );
}

async function openApp(browser, server, token, problems, vendor) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: 'studio', value: token, url: server.base }]);
  context.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/assets/vendor/')) vendor.push(request);
  });
  const page = await context.newPage();
  page.on('pageerror', error => problems.push(error.message));
  await page.goto(`${server.base}/`);
  await page.waitForSelector('body[data-vis="app"]', { timeout: 20000 });
  return { context, page };
}

async function unlock(page, server, prf) {
  server.renew();
  return inApp(page, (m, bytes) => m.keys.unlock(Uint8Array.from(bytes)), [...prf]);
}

function verifyFile(label, server, run) {
  const { slut, file, keys, message, signed, nr } = run;
  check(
    `${label}: udgiv-slut accepts both signatures`,
    slut?.status === 200 && slut.body.nr === nr,
    JSON.stringify(slut),
  );
  let snapshot = null;
  try {
    snapshot = JSON.parse(file.body.fil);
  } catch {}
  check(
    `${label}: udgivet.json carries the two signatures`,
    snapshot?.nr === nr &&
      snapshot.sig?.ed25519 === signed.ed &&
      snapshot.sig?.mldsa87 === signed.ml,
    file?.body?.fil,
  );
  const team = keys.body.signatur;
  const ed = crypto.createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: team.ed },
    format: 'jwk',
  });
  const ml = crypto.createPublicKey({
    key: Buffer.from(team.ml, 'base64url'),
    format: 'raw-public',
    asymmetricKeyType: 'ml-dsa-87',
  });
  const text = Buffer.from(message);
  check(
    `${label}: Node verifies the Ed25519 signature`,
    crypto.verify(null, text, ed, Buffer.from(signed.ed, 'base64url')),
  );
  check(
    `${label}: Node verifies the ML-DSA-87 signature`,
    crypto.verify(null, text, ml, Buffer.from(signed.ml, 'base64url')),
  );
  const tjek = server.cli('udgivet', 'tjek');
  check(
    `${label}: udgivet tjek accepts the file`,
    tjek.status === 0,
    `${tjek.stdout}${tjek.stderr}`,
  );
}

async function publish(page, server) {
  server.renew();
  const start = await call(page, 'udgiv-start', {});
  if (start.status !== 200)
    return { slut: start, file: { body: {} }, keys: { body: {} }, signed: {} };
  const { nr, tid, noegle, log, blade } = start.body;
  const rod = treeRoot(blade.map(leafHash)).toString('hex');
  const message = ['bmo-studio/v1/udgivet', nr, isoTime(tid), noegle, rod, log].join('\n');
  const signed = await inApp(
    page,
    async (m, text) => {
      const signer = m.keys.signers();
      const begin = performance.now();
      const ml = await signer.ml(text);
      const mlMs = performance.now() - begin;
      const ed = await signer.ed(text);
      return { ed: m.b64.encode(ed), ml: m.b64.encode(ml), mlMs };
    },
    message,
  );
  server.renew();
  const slut = await call(page, 'udgiv-slut', { nr, rod, ed: signed.ed, ml: signed.ml });
  return {
    slut,
    file: await call(page, 'udgivet', null),
    keys: await call(page, 'noegler', null),
    message,
    signed,
    nr,
    leaves: blade.length,
  };
}

async function webkitFirst(server, results, report) {
  const browser = await webkit.launch();
  try {
    const plain = await browser.newContext();
    const page = await plain.newPage();
    await page.goto(`${server.base}/`);
    results.noble = await page.evaluate(pageRound, firstRound('noble', results, ['node']));
    await plain.close();

    const problems = [];
    const vendor = [];
    const app = await openApp(browser, server, report.tokenA, problems, vendor);
    check(
      'webkit: the app picks the noble engine',
      (await inApp(app.page, m => m.pq.engine())) === 'noble',
    );
    check(
      'webkit: unlock with a test PRF value',
      (await unlock(app.page, server, report.prf)) === true,
    );
    check(
      'webkit: unlocked',
      (await inApp(app.page, m => m.state.state.locked)) === false,
      await inApp(app.page, m => m.state.state.lockReason),
    );
    const draft = await inApp(
      app.page,
      async (m, id) => {
        const value = { navn: 'Test sted', tekst: 'Smør, ost og æøå' };
        const boks = await m.keys.sealDraft(id, value);
        const send = { method: 'POST', headers: { 'Content-Type': 'application/json' } };
        const saved = await fetch('/api.php?h=kladde-gem', {
          ...send,
          body: JSON.stringify({ id, rev: 0, boks }),
        });
        const list = await (await fetch('/api.php?h=kladder')).json();
        const item = list.kladder.find(entry => entry.id === id);
        const back = await m.keys.openDraft(id, item.boks);
        return { status: saved.status, same: JSON.stringify(back) === JSON.stringify(value) };
      },
      report.draftId,
    );
    check('webkit: a draft round trip', draft.status === 200 && draft.same, JSON.stringify(draft));
    server.renew();
    const place = await call(app.page, 'sted-gem', {
      sted: { navn: 'Test sted', by: 'Testby', lat: 55.68, lon: 12.57, bun: 3 },
    });
    server.renew();
    const visit = await call(app.page, 'besoeg-gem', {
      sted: place.body.sted?.id,
      besoeg: {
        uid: crypto.randomBytes(16).toString('hex'),
        dato: '2026-11-01',
        bolle: 4,
        smor: 4,
        ost: 4.5,
        kaffe: 3,
        sodt: 5,
      },
    });
    check(
      'webkit: a place with a visit is saved',
      place.status === 200 && visit.status === 200,
      JSON.stringify([place, visit]),
    );
    const run = await publish(app.page, server);
    report.webkitPublishMs = run.signed.mlMs;
    check('webkit: the publish holds the new place', run.leaves === 1, run.leaves);
    verifyFile('webkit publish', server, run);
    const statuses = await Promise.all(
      vendor.map(async request => (await request.response())?.status()),
    );
    check(
      'webkit: the vendor files load',
      statuses.length > 0 && statuses.every(status => status === 200),
      statuses.join(','),
    );
    check('webkit: no page errors', problems.length === 0, problems.join(' | '));
    await app.context.close();

    const blocked = await browser.newContext();
    await blocked.route('**/assets/vendor/**', route => route.abort());
    const lockedPage = await blocked.newPage();
    await lockedPage.goto(`${server.base}/`);
    const motor = await inApp(
      lockedPage,
      async (m, bytes) => ({
        unlocked: await m.keys.unlock(Uint8Array.from(bytes)),
        reason: m.state.state.lockReason,
        text: m.keys.lockMessage(),
      }),
      [...report.prf],
    );
    check(
      'webkit: without the library the device is locked with the reason motor',
      motor.unlocked === false &&
        motor.reason === 'motor' &&
        motor.text === 'Denne browser kan ikke låse op endnu.',
      JSON.stringify(motor),
    );
    await blocked.close();

    const tampered = await browser.newContext();
    await tampered.route('**/assets/vendor/noble/hashes/sha3.js', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: `${await response.text()}\n` });
    });
    const tamperedPage = await tampered.newPage();
    await tamperedPage.goto(`${server.base}/`);
    const refused = await tamperedPage.evaluate(() =>
      import('/assets/js/keys/post-quantum.js').then(module =>
        module.engine().then(
          name => name,
          error => `fejl:${error.code ?? error.message}`,
        ),
      ),
    );
    check(
      'webkit: a changed vendor file is refused by its integrity hash',
      refused === 'fejl:motor',
      refused,
    );
    await tampered.close();
  } finally {
    await browser.close();
  }
}

async function chromiumRun(server, results, report) {
  const browser = await chromium.launch();
  try {
    const problems = [];
    const vendor = [];
    const app = await openApp(browser, server, report.tokenB, problems, vendor);
    check(
      'chromium: the app picks the native engine',
      (await inApp(app.page, m => m.pq.engine())) === 'native',
    );
    check(
      'chromium: unlocks the keys the noble engine made',
      (await unlock(app.page, server, report.prf)) === true,
    );
    const draft = await inApp(
      app.page,
      async (m, id) => {
        const list = await (await fetch('/api.php?h=kladder')).json();
        const item = list.kladder.find(entry => entry.id === id);
        return JSON.stringify(await m.keys.openDraft(id, item.boks));
      },
      report.draftId,
    );
    check(
      'chromium: opens the draft sealed in webkit',
      draft === JSON.stringify({ navn: 'Test sted', tekst: 'Smør, ost og æøå' }),
      draft,
    );
    const run = await publish(app.page, server);
    check('chromium: the second publish has the next number', run.nr === 2, run.nr);
    verifyFile('chromium publish', server, run);
    results.chromium = await app.page.evaluate(
      pageRound,
      firstRound('chromium', results, ['node', 'noble']),
    );
    check(
      'chromium: no request goes to /assets/vendor/',
      vendor.length === 0,
      vendor.map(request => request.url()).join(' '),
    );
    check('chromium: no page errors', problems.length === 0, problems.join(' | '));
    await app.context.close();
  } finally {
    await browser.close();
  }
}

async function webkitSecond(server, results) {
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${server.base}/`);
    merge(
      results.noble,
      await page.evaluate(pageRound, laterRound('noble', results, ['chromium'])),
    );
    await context.close();
  } finally {
    await browser.close();
  }
}

function checkImportMap() {
  const html = fs.readFileSync(path.join(build, 'public/index.html'), 'utf8');
  const map = JSON.parse(/<script type="importmap">([^<]+)<\/script>/.exec(html)?.[1] ?? '{}');
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'studio/vendor.lock.json'), 'utf8'));
  const scripts = Object.entries(lock.files).filter(([name]) => name.endsWith('.js'));
  const covered = scripts.filter(
    ([name, hash]) => map.integrity?.[`/assets/vendor/noble/${name}`] === hash,
  );
  check(
    'import map: every vendor file has the integrity vendor.mjs recorded',
    scripts.length > 0 && covered.length === scripts.length,
    `${covered.length} of ${scripts.length}`,
  );
  check(
    'import map: the noble engine module is covered',
    Boolean(map.integrity?.['/assets/js/keys/post-quantum-noble.js']),
  );
  check(
    'vendor.lock.json: the four pinned packages',
    Object.keys(lock.packages).sort().join() ===
      '@noble/ciphers,@noble/curves,@noble/hashes,@noble/post-quantum',
  );
}

function checkVendor() {
  const realWork = path.join(ROOT, '.tmp/studio-vendor');
  if (!fs.existsSync(path.join(realWork, 'package-lock.json'))) {
    check('vendor: the offline work folder exists', false);
    return;
  }
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-vendor-test-'));
  try {
    const tool = path.join(top, 'studio/vendor.mjs');
    const lockPath = path.join(top, 'studio/vendor.lock.json');
    const work = path.join(top, '.tmp/studio-vendor');
    fs.mkdirSync(path.join(top, 'studio'));
    fs.copyFileSync(process.env.STUDIO_VENDOR_TOOL || path.join(ROOT, 'studio/vendor.mjs'), tool);
    fs.cpSync(realWork, work, {
      recursive: true,
      filter: source => !path.basename(source).startsWith('._'),
    });
    const lockText = fs.readFileSync(path.join(ROOT, 'studio/vendor.lock.json'), 'utf8');
    const run = () =>
      spawnSync(process.execPath, [tool], {
        encoding: 'utf8',
        env: { ...process.env, npm_config_offline: 'true' },
      });
    fs.writeFileSync(lockPath, lockText);
    const same = run();
    check(
      'vendor: a rerun offline gives the same lock',
      same.status === 0 && fs.readFileSync(lockPath, 'utf8') === lockText,
      same.stderr,
    );
    const changed = lockText.replace(/"sha384-[^"]+"/, `"sha384-${'A'.repeat(64)}"`);
    fs.writeFileSync(lockPath, changed);
    const refused = run();
    check(
      'vendor: a new lock that differs from the one on disk is refused and nothing is written',
      refused.status !== 0 && fs.readFileSync(lockPath, 'utf8') === changed,
      refused.stderr,
    );
    fs.writeFileSync(lockPath, lockText);
    const packageLock = path.join(work, 'package-lock.json');
    const lock = JSON.parse(fs.readFileSync(packageLock, 'utf8'));
    lock.packages['node_modules/@noble/curves'].integrity =
      `sha512-${Buffer.alloc(64).toString('base64')}`;
    fs.writeFileSync(packageLock, JSON.stringify(lock));
    const pinned = run();
    check(
      'vendor: every package is pinned, a changed curves integrity is refused',
      pinned.status !== 0 && /curves integrity differs/.test(pinned.stderr),
      pinned.stderr,
    );
  } finally {
    fs.rmSync(top, { recursive: true, force: true });
  }
}

function checkAgreement(results) {
  check(
    'engines: chromium native, webkit noble',
    results.chromium?.engine === 'native' && results.noble?.engine === 'noble',
    `${results.chromium?.engine} ${results.noble?.engine}`,
  );
  for (const seed of SEEDS) {
    const kem = ENGINES.map(engine => results[engine]?.kem[seed]);
    const dsa = ENGINES.map(engine => results[engine]?.dsa[seed]);
    check(
      `same ML-KEM-1024 seed, same public key in all three (${seed})`,
      new Set(kem).size === 1 && raw(kem[0]).length === 1568,
      kem.map(item => item?.slice(0, 12)),
    );
    check(
      `same ML-DSA-87 seed, same public key in all three (${seed})`,
      new Set(dsa).size === 1 && raw(dsa[0]).length === 2592,
      dsa.map(item => item?.slice(0, 12)),
    );
  }
  for (const from of ENGINES) {
    for (const to of ENGINES.filter(name => name !== from)) {
      const sent = results[from]?.enc[to]?.ss;
      check(
        `ML-KEM-1024: ${from} encapsulates, ${to} decapsulates`,
        sent && raw(sent).length === 32 && sent === results[to]?.dec[from],
      );
      const ver = results[to]?.ver ?? {};
      check(
        `ML-DSA-87: ${from} signs, ${to} verifies`,
        ver[from] === true && raw(results[from].sig).length === 4627,
      );
      check(
        `ML-DSA-87: ${to} refuses ${from}'s signature on a changed text or with a changed byte`,
        ver[`${from}-tekst`] === false && ver[`${from}-signatur`] === false,
      );
    }
  }
}

async function main() {
  const server = await startServer();
  const results = {};
  const minted = server.mint();
  const report = {
    tokenA: minted.cookie,
    tokenB: server.again(minted.medlem, minted.passkey),
    prf: crypto.randomBytes(32),
    draftId: crypto.randomBytes(16).toString('hex'),
  };
  try {
    checkImportMap();
    checkVendor();
    results.node = nodeRound(firstRound('node', results, []));
    await webkitFirst(server, results, report);
    await chromiumRun(server, results, report);
    await webkitSecond(server, results);
    merge(results.node, nodeRound(laterRound('node', results, ['chromium', 'noble'])));
    checkAgreement(results);
    const times = [...(results.noble?.times ?? [])].sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)];
    check(
      'webkit: an ML-DSA-87 signature takes under a second',
      times.length === 5 && times.at(-1) < 1000 && report.webkitPublishMs < 1000,
      times.join(','),
    );
    console.log(
      `webkit ML-DSA-87 sign: median ${median?.toFixed(1)} ms, max ${times.at(-1)?.toFixed(1)} ms over ${times.length}, in the publish ${report.webkitPublishMs?.toFixed(1)} ms`,
    );
  } catch (error) {
    check('no exception', false, error?.stack ?? error);
  } finally {
    await server.stop();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
}

main();
