import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require('./silent.cjs');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = process.argv[2];
if (!work || !path.isAbsolute(work)) {
  console.log('usage: node tests/steder_ui.mjs <absolute empty work folder>');
  process.exit(2);
}
const PORT = 8791;
const BASE = `http://127.0.0.1:${PORT}`;
const studioApp = path.join(root, 'studio/dist/app');
const site = path.join(work, 'site');
const data = path.join(work, 'data');
const studioData = path.join(work, 'studio-data');
let ok = 0;
let fail = 0;

const check = (name, passed, info = '') => {
  if (passed) ok += 1;
  else {
    fail += 1;
    console.log(`FAIL ${name}${info === '' ? '' : ` ${String(info).slice(0, 400)}`}`);
  }
};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const b64u = bytes => Buffer.from(bytes).toString('base64url');
const sha = (...parts) => crypto.createHash('sha256').update(Buffer.concat(parts)).digest();
const leafHash = text => sha(Buffer.of(0), Buffer.from(text)).toString('hex');
const merkle = hashes => {
  if (hashes.length === 0) return sha();
  if (hashes.length === 1) return hashes[0];
  let split = 1;
  while (split * 2 < hashes.length) split *= 2;
  return sha(Buffer.of(1), merkle(hashes.slice(0, split)), merkle(hashes.slice(split)));
};

const ed = crypto.generateKeyPairSync('ed25519');
const ml = crypto.generateKeyPairSync('ml-dsa-87');
const edPublic = ed.publicKey.export({ format: 'jwk' }).x;
const mlPublic = b64u(ml.publicKey.export({ format: 'raw-public' }));

const publication = (blade, { nr = 1, noegle = 1, hash, rod } = {}) => {
  const hashes = hash || blade.map(leafHash);
  const rootHex = rod || merkle(hashes.map(item => Buffer.from(item, 'hex'))).toString('hex');
  const tid = '2026-12-05T19:00:00Z';
  const log = sha(Buffer.from('logbog')).toString('hex');
  const message = Buffer.from(['bmo-studio/v1/udgivet', nr, tid, noegle, rootHex, log].join('\n'));
  return JSON.stringify({
    v: 1,
    nr,
    tid,
    noegle,
    rod: rootHex,
    log,
    sig: {
      ed25519: b64u(crypto.sign(null, message, ed.privateKey)),
      mldsa87: b64u(crypto.sign(null, message, ml.privateKey)),
    },
    hash: hashes,
    blade,
  });
};

const portOpen = () =>
  new Promise(resolve => {
    const socket = net.connect(PORT, '127.0.0.1', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });

fs.mkdirSync(path.join(data, 'studio', 'afledt'), { recursive: true });
fs.mkdirSync(studioData, { recursive: true });
const importFile = path.join(work, 'import.json');
fs.writeFileSync(
  importFile,
  execFileSync(process.execPath, [path.join(root, 'studio/places-to-json.mjs')]),
);
const studioEnv = { ...process.env, STUDIO_DATA: studioData, STUDIO_NODE: process.execPath };
const admin = args =>
  execFileSync('php', [path.join(studioApp, 'studio_admin.php'), ...args], {
    env: studioEnv,
  }).toString();
admin(['importer', importFile]);
const leaves = JSON.parse(admin(['udgivet', 'udkast']));
check('studio: udgivet udkast gives the 119 imported places', leaves.length === 119, leaves.length);
check(
  'studio: udgivet noegle without a team says so',
  (() => {
    try {
      admin(['udgivet', 'noegle']);
      return false;
    } catch (error) {
      return error.status === 1 && String(error.stdout).includes('ingen nøgle');
    }
  })(),
);

const candidates = JSON.parse(fs.readFileSync(path.join(root, 'site/api/kandidater.json')));
const candidateSlug = Object.keys(candidates)[0];
const visit = (dato, bmo, pris) => ({
  dato,
  bolle: 5.0,
  smor: 5.0,
  ost: 5.0,
  kaffe: 4.0,
  sodt: 4.0,
  bmo,
  kit: 4.8,
  ostetype: null,
  pris,
  prisKit: 90.0,
  link: null,
});
const testLeaf = JSON.stringify({
  navn: 'Testbageriet',
  slug: 'testbageriet',
  by: 'Vesterbro',
  lat: 55.6702,
  lon: 12.5521,
  besog: [visit('2026-12-05', 5.0, 30.0)],
  bun: 3,
});
const candidateLeaf = JSON.stringify({
  navn: 'Kandidatbageriet',
  slug: candidateSlug,
  by: 'Nørrebro',
  lat: 55.6935,
  lon: 12.5489,
  besog: [visit('2026-12-04', 4.2, 32.0)],
  bun: 5,
});
const badBunLeaf = testLeaf.replace('"bun":3', '"bun":9');
const rondoIndex = leaves.findIndex(leaf => JSON.parse(leaf).slug === 'rondo');
const goodBlade = [...leaves, testLeaf, candidateLeaf];
const good = publication(goodBlade);
const goodFile = JSON.parse(good);
const tamperedFile = structuredClone(goodFile);
tamperedFile.blade[rondoIndex] = tamperedFile.blade[rondoIndex].replace('"bmo":5.3', '"bmo":6.9');
const badSignatureFile = structuredClone(goodFile);
const signature = Buffer.from(badSignatureFile.sig.ed25519, 'base64url');
signature[10] ^= 1;
badSignatureFile.sig.ed25519 = b64u(signature);
const reversed = [...goodBlade.map(leafHash)].reverse();
const wrongRoot = merkle(reversed.map(item => Buffer.from(item, 'hex'))).toString('hex');

const php = `<?php
require getenv('STUDIO_APP') . '/start.php';
require_once getenv('STUDIO_APP') . '/publish-check.php';
$result = publish_verify(file_get_contents($argv[1]), ['nr' => 1, 'ed' => b64u_decode($argv[2]), 'ml' => b64u_decode($argv[3])]);
echo json_encode(['fejl' => $result['fejl'], 'blade' => count($result['blade']), 'faldet' => $result['faldet']]);
`;
const phpFile = path.join(work, 'verify.php');
fs.writeFileSync(phpFile, php);
const studioVerify = text => {
  const file = path.join(work, 'udgivet-check.json');
  fs.writeFileSync(file, text);
  return JSON.parse(
    execFileSync('php', [phpFile, file, edPublic, mlPublic], {
      env: { ...studioEnv, STUDIO_APP: studioApp },
    }).toString(),
  );
};
const reference = studioVerify(good);
check(
  "studio's own verifier accepts the test publication (both signatures, root, every leaf)",
  reference.fejl === null && reference.blade === 121 && reference.faldet.length === 0,
  JSON.stringify(reference),
);
const referenceTampered = studioVerify(JSON.stringify(tamperedFile));
check(
  "studio's own verifier drops the tampered leaf too",
  referenceTampered.fejl === null && referenceTampered.faldet.join() === String(rondoIndex),
  JSON.stringify(referenceTampered),
);

execFileSync('rsync', [
  '-a',
  '--exclude',
  '._*',
  '--exclude',
  '.DS_Store',
  `${root}/site/`,
  `${site}/`,
]);
const keyFile = path.join(site, 'kort/js/publication.js');
const keySource = fs.readFileSync(keyFile, 'utf8');
const keyLine = /export const TEAM_KEYS = \{ 1: '[A-Za-z0-9_-]+' \};/;
check('staging: the pinned key line is found once', keyLine.test(keySource));
fs.writeFileSync(
  keyFile,
  keySource.replace(keyLine, `export const TEAM_KEYS = { 1: '${edPublic}' };`),
);

const { verifyPublication } = await import(`${keyFile}?test`);
const local = await verifyPublication(good, { stationCount: 50 });
check(
  'node: the verifier accepts the publication with every place',
  local.signed && local.places.length === 121 && local.dropped === 0,
  JSON.stringify({ signed: local.signed, places: local.places.length }),
);
for (const [name, list, hex] of [
  ['[]', [], 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  [
    '["a","b","c"]',
    ['a', 'b', 'c'],
    '36642e73c2540ab121e3a6bf9545b0a24982cd830eb13d3cd19de3ce6c021ec1',
  ],
  [
    '["a"..."e"]',
    ['a', 'b', 'c', 'd', 'e'],
    'fe14a5426fbd70c0fa73f52342afed0da0bd23c4838662ccf6b88a3070ead97b',
  ],
  [
    'blad-0...blad-6',
    Array.from({ length: 7 }, (_, i) => `blad-${i}`),
    '9269b9d2eb99e58d8f20533e3d7d76596774936dc47dc6116ef12febddc9933c',
  ],
]) {
  const { merkleRoot, leafHash: browserLeaf } = await import(`${keyFile}?test`);
  const hashes = await Promise.all(list.map(text => browserLeaf(crypto.webcrypto.subtle, text)));
  const rootBytes = await merkleRoot(crypto.webcrypto.subtle, hashes);
  check(`node: merkle vector ${name}`, Buffer.from(rootBytes).toString('hex') === hex);
}

const studioDir = path.join(data, 'studio');
const setPublication = text => {
  const file = path.join(studioDir, 'udgivet.json');
  if (text === null) fs.rmSync(file, { force: true });
  else fs.writeFileSync(file, text);
};
const setDerived = (open, reviewed) => {
  for (const [name, value] of [
    ['steder.json', open],
    ['anmeldt.json', reviewed],
  ]) {
    const file = path.join(studioDir, 'afledt', name);
    if (value === null) fs.rmSync(file, { force: true });
    else fs.writeFileSync(file, JSON.stringify(value));
  }
};

if (await portOpen()) {
  console.log('FAIL port 8791 is in use');
  process.exit(1);
}
const server = spawn(
  'php',
  ['-S', `127.0.0.1:${PORT}`, '-t', site, path.join(root, 'tests/router.php')],
  {
    env: { ...process.env, BMO_DATA: data, PHP_CLI_SERVER_WORKERS: '6' },
    stdio: 'ignore',
    detached: true,
  },
);
const stopServer = () => {
  try {
    process.kill(-server.pid, 'SIGTERM');
  } catch {}
};
process.on('exit', stopServer);
for (let i = 0; i < 100 && !(await portOpen()); i += 1) await pause(100);

const request = async (method, url, headers = {}, body) => {
  const response = await fetch(`${BASE}${url}`, { method, headers, body });
  return { status: response.status, headers: response.headers, text: await response.text() };
};

try {
  setPublication(null);
  let response = await request('GET', '/api/steder.php');
  check(
    'api: no publication answers 204, no-cache',
    response.status === 204 && response.headers.get('cache-control') === 'no-cache',
    `${response.status} ${response.headers.get('cache-control')}`,
  );
  setPublication(good);
  response = await request('GET', '/api/steder.php');
  const tag = response.headers.get('etag');
  const body = response.text;
  check(
    'api: the publication is served as is, json, no-cache, nosniff, with an ETag',
    response.status === 200 &&
      body === good &&
      response.headers.get('content-type') === 'application/json; charset=utf-8' &&
      response.headers.get('cache-control') === 'no-cache' &&
      response.headers.get('x-content-type-options') === 'nosniff' &&
      /^"[0-9a-f]{32}"$/.test(tag || ''),
    `${response.status} ${response.headers.get('content-type')} ${tag}`,
  );
  for (const [label, value, status] of [
    ['the same ETag', tag, 304],
    ['the weak form', `W/${tag}`, 304],
    ['a list with it', `"x", ${tag}`, 304],
    ['another ETag', '"0123"', 200],
  ]) {
    response = await request('GET', '/api/steder.php', { 'If-None-Match': value });
    check(
      `api: If-None-Match with ${label} answers ${status}`,
      response.status === status,
      response.status,
    );
  }
  const head = execFileSync('curl', [
    '-s',
    '-I',
    '-o',
    '/dev/null',
    '-w',
    '%{http_code} %{size_download}',
    `${BASE}/api/steder.php`,
  ]).toString();
  check('api: HEAD answers 200 without a body', head === '200 0', head);
  response = await request('POST', '/api/steder.php', { 'Content-Type': 'application/json' }, '{}');
  check(
    'api: POST answers 405 with Allow',
    response.status === 405 && response.headers.get('allow') === 'GET, HEAD',
    `${response.status} ${response.headers.get('allow')}`,
  );

  const post = async (endpoint, payload) => {
    const answer = await request(
      'POST',
      endpoint,
      { 'Content-Type': 'application/json', Origin: BASE },
      JSON.stringify(payload),
    );
    return [answer.status, JSON.parse(answer.text).error];
  };
  const device = crypto.createHash('sha256').update('steder-test').digest('hex');
  const grades = { bolle: 4, ost: 5, smor: 4, kaffe: null, sodt: null };
  const rate = slug =>
    post('/api/bedom.php', { action: 'bedom', enhed: device, sted: slug, k: grades, pris: null });
  const voteFor = slug => post('/api/stem.php', { action: 'stem', enhed: device, sted: slug });
  setDerived(null, null);
  check(
    'bedom: without Studio lists a Studio-only place is unknown',
    (await rate('testbageriet')).join() === '400,input',
  );
  check(
    'bedom: without Studio lists a known place passes the place check',
    (await rate('hart')).join() === '400,token',
  );
  check(
    'stem: without Studio lists the candidate can be voted on',
    (await voteFor(candidateSlug)).join() === '400,token',
  );
  setDerived({ testbageriet: 1, hart: 0 }, { testbageriet: 1, [candidateSlug]: 1 });
  check(
    "bedom: Studio's list lets a new place be rated",
    (await rate('testbageriet')).join() === '400,token',
  );
  check("bedom: Studio's list marks a place closed", (await rate('hart')).join() === '400,lukket');
  check(
    "bedom: a place left out of Studio's list is unknown",
    (await rate('rondo')).join() === '400,input',
  );
  check(
    'stem: a candidate BMO has reviewed cannot be voted on',
    (await voteFor(candidateSlug)).join() === '400,input',
  );
  setDerived(null, null);

  const placesCount = list => list.length;
  const visitsCount = list => list.reduce((sum, leaf) => sum + JSON.parse(leaf).besog.length, 0);
  const keptBlade = goodBlade.filter((_, i) => i !== rondoIndex);
  const scenarios = [
    { name: 'no publication', file: null, fallback: true },
    { name: 'signed publication', file: good, fallback: false, blade: goodBlade },
    {
      name: 'a tampered leaf',
      file: JSON.stringify(tamperedFile),
      fallback: false,
      blade: keptBlade,
    },
    {
      name: 'an invalid place',
      file: publication([...leaves, badBunLeaf]),
      fallback: false,
      blade: leaves,
    },
    {
      name: 'a bad signature',
      file: JSON.stringify(badSignatureFile),
      fallback: true,
      reason: 'ed25519',
    },
    {
      name: 'an unknown key',
      file: publication(goodBlade, { noegle: 2 }),
      fallback: true,
      reason: 'noegle',
    },
    {
      name: 'a wrong root',
      file: publication(goodBlade, { rod: wrongRoot }),
      fallback: true,
      reason: 'rod',
    },
    { name: 'a broken file', file: 'ikke json', fallback: true, reason: 'JSON' },
    { name: 'no Ed25519, signed', file: good, fallback: false, blade: goodBlade, noEd: true },
    {
      name: 'no Ed25519, bad signature',
      file: JSON.stringify(badSignatureFile),
      fallback: false,
      blade: goodBlade,
      noEd: true,
    },
  ];
  const fallbackCounts = [119, 121];
  const init = () => {
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    sessionStorage.setItem('bmo-nyhed-vist', '1');
    document.addEventListener('securitypolicyviolation', event =>
      (window.__csp = window.__csp || []).push(`${event.violatedDirective} ${event.blockedURI}`),
    );
  };
  const noEd25519 = () => {
    const original = SubtleCrypto.prototype.importKey;
    SubtleCrypto.prototype.importKey = function (format, key, algorithm, ...rest) {
      const name = typeof algorithm === 'string' ? algorithm : algorithm?.name;
      if (name === 'Ed25519')
        return Promise.reject(new DOMException('Unrecognized name', 'NotSupportedError'));
      return original.call(this, format, key, algorithm, ...rest);
    };
  };
  const timings = {};

  for (const [label, engine, options, wanted] of [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }, null],
    [
      'webkit iPhone',
      webkit,
      (({ defaultBrowserType, ...rest }) => rest)(devices['iPhone 13']),
      ['no publication', 'signed publication', 'a bad signature', 'no Ed25519, signed'],
    ],
  ]) {
    const browser = await engine.launch();
    for (const scenario of scenarios) {
      if (wanted && !wanted.includes(scenario.name)) continue;
      setPublication(scenario.file);
      const context = await browser.newContext(options);
      await context.addInitScript(init);
      if (scenario.noEd) await context.addInitScript(noEd25519);
      const page = await context.newPage();
      const errors = [];
      const warnings = [];
      const requests = [];
      page.on('pageerror', error => errors.push(`pageerror ${error.message}`));
      page.on('console', message => {
        if (message.type() === 'error') errors.push(`console ${message.text().slice(0, 160)}`);
        if (message.type() === 'warning' && message.text().startsWith('Bollekortet'))
          warnings.push(message.text());
      });
      page.on('response', answer => {
        requests.push(
          `${answer.status()} ${new URL(answer.url()).pathname}${new URL(answer.url()).search}`,
        );
        if (answer.status() >= 400) errors.push(`${answer.status()} ${answer.url()}`);
      });
      const tag = `${label}, ${scenario.name}:`;
      await page.goto(`${BASE}/kort/`);
      await page.waitForSelector('html.klar', { timeout: 30000 });
      timings[`${label} ${scenario.name}`] = Math.round(
        await page.evaluate(() => performance.now()),
      );
      const expected = scenario.fallback
        ? fallbackCounts
        : [placesCount(scenario.blade), visitsCount(scenario.blade)];
      const count = await page.locator('.tal').textContent();
      check(
        `${tag} the map counts ${expected[0]} places, ${expected[1]} reviews`,
        count === `${expected[0]} steder, ${expected[1]} anmeldelser`,
        count,
      );
      const usedFallback = requests.some(line => line.includes('/kort/steder.js?v=7'));
      check(
        `${tag} ${scenario.fallback ? 'falls back to the built-in list' : 'uses the publication'}`,
        usedFallback === scenario.fallback,
        requests.filter(line => /steder/.test(line)).join(' | '),
      );
      check(
        `${tag} the publication request answers ${scenario.file === null ? 204 : 200}`,
        requests.includes(`${scenario.file === null ? 204 : 200} /api/steder.php`),
        requests.filter(line => /api/.test(line)).join(' | '),
      );
      check(
        `${tag} ${scenario.reason ? `one warning naming ${scenario.reason}` : 'no warning'}`,
        scenario.reason
          ? warnings.length === 1 && warnings[0].includes(scenario.reason)
          : warnings.length === 0,
        warnings.join(' | '),
      );
      await page.click('#liste');
      await page.waitForSelector('#sted.ind .soeg input');
      const rows = page.locator('#sted .indhold .alle li:not([hidden]) button.rad');
      const search = async text => {
        await page.locator('#sted .indhold .soeg input').fill(text);
        await page.waitForTimeout(250);
        return rows.count();
      };
      const shown = !scenario.fallback && scenario.blade.includes(testLeaf);
      check(
        `${tag} Testbageriet ${shown ? 'is' : 'is not'} in the list`,
        (await search('Testbageriet')) === (shown ? 1 : 0),
      );
      const rondo =
        scenario.fallback || scenario.blade.some(leaf => JSON.parse(leaf).slug === 'rondo');
      check(
        `${tag} Rondo ${rondo ? 'is' : 'is not'} in the list`,
        (await search('Rondo')) === (rondo ? 1 : 0),
      );
      if (shown) {
        await search('Testbageriet');
        await rows.first().click();
        await page.waitForTimeout(700);
        const card = await page.locator('#sted').textContent();
        check(
          `${tag} the new place's card opens with its name and score`,
          card.includes('Testbageriet') && card.includes('5,0'),
          card.slice(0, 200),
        );
      }
      const mapCsp = await page.evaluate(() => window.__csp || []);
      check(`${tag} no CSP blocks on the map`, mapCsp.length === 0, mapCsp.join(' | '));
      if (scenario.name === 'no publication' || scenario.name === 'signed publication') {
        await page.goto(`${BASE}/kort/#stem`);
        await page.waitForSelector('html.klar', { timeout: 30000 });
        const total = Object.keys(candidates).length - (scenario.fallback ? 0 : 1);
        const voteCount = page.locator('#sted .antal');
        await voteCount.waitFor({ timeout: 10000 });
        const text = await voteCount.textContent();
        check(
          `${tag} the vote lists ${total} candidates`,
          text === `${total} caféer og bagerier i København og på Frederiksberg`,
          text,
        );
        await page.goto(`${BASE}/regnskab/`);
        await page.waitForLoadState('load');
        await page.waitForTimeout(1500);
        const story = await page.evaluate(() => document.body.textContent);
        const places = scenario.fallback ? 119 : placesCount(scenario.blade);
        check(
          `${tag} Bolleregnskabet counts ${places} places`,
          story.includes(`På ${places} steder`),
          story.match(/På \d+ steder[^.]*/)?.[0],
        );
        await page.goto(`${BASE}/indeks/`);
        await page.waitForLoadState('load');
        await page.waitForTimeout(1500);
        const dots = await page.evaluate(async () => {
          const { steder } = await import('/kort/js/place-data.js');
          const { pricedVisits } = await import('/indeks/visits.js');
          return [pricedVisits(steder).length, document.querySelectorAll('svg .besog').length];
        });
        timings[`${label} ${scenario.name} indeks`] = dots.join('/');
        check(
          `${tag} Bolleindekset draws one mark per priced visit`,
          dots[0] > 90 && dots[1] >= dots[0],
          dots.join(' '),
        );
        if (label === 'chromium desktop') {
          const before = scenario.fallback ? dots[0] : null;
          if (before !== null) timings.pricedFallback = before;
          else
            check(
              `${tag} Bolleindekset gains the two test visits`,
              dots[0] === timings.pricedFallback + 2,
              `${dots[0]} vs ${timings.pricedFallback}`,
            );
        }
        await page.goto(`${BASE}/`);
        await page.waitForSelector('.borg-banner.klar', { timeout: 15000, state: 'attached' });
        const status = await page.locator('.borg-banner').textContent();
        check(
          `${tag} the front page's open-now line is written`,
          /åbent|Først åbent|bolle/i.test(status),
          status,
        );
      }
      check(`${tag} no errors`, errors.length === 0, errors.slice(0, 4).join(' | '));
      await context.close();
    }
    await browser.close();
  }
  console.log('timings (ms to html.klar, and index marks):', JSON.stringify(timings));
} finally {
  stopServer();
}
console.log(`steder: ${ok} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
