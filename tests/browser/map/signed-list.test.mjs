import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { ROOT, SITE } from '../../support/paths.mjs';
import { emptyFolder, serve } from '../../support/server.mjs';
import * as signed from '../../support/map/signed-publication.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';
import { buildStudio } from '../../../studio/build.mjs';

const work = emptyFolder('signed-list');
const site = path.join(work, 'site');
const data = path.join(work, 'data');
const studioData = path.join(work, 'studio-data');
const studioBuild = path.join(work, 'studio');
const studioApp = path.join(studioBuild, 'app');
const studioDir = path.join(data, 'studio');

const { check, part, finish } = createSuite();

fs.mkdirSync(path.join(studioDir, 'afledt'), { recursive: true });
fs.mkdirSync(studioData, { recursive: true });
buildStudio(studioBuild);

const studioEnv = { ...process.env, STUDIO_DATA: studioData, STUDIO_NODE: process.execPath };

const admin = (...args) =>
  execFileSync('php', [path.join(studioApp, 'studio_admin.php'), ...args], {
    env: studioEnv,
  }).toString();

const importPlaces = () => {
  const file = path.join(work, 'import.json');
  const places = execFileSync(process.execPath, [path.join(ROOT, 'studio/places-to-json.mjs')]);
  fs.writeFileSync(file, places);
  admin('importer', file);
  return JSON.parse(admin('udgivet', 'udkast'));
};

const saysNoKey = () => {
  try {
    admin('udgivet', 'noegle');
    return false;
  } catch (error) {
    return error.status === 1 && String(error.stdout).includes('ingen nøgle');
  }
};

const leaves = importPlaces();
check('studio: udgivet udkast gives the 119 imported places', leaves.length === 119, leaves.length);
check('studio: udgivet noegle without a team says so', saysNoKey());

const candidates = JSON.parse(fs.readFileSync(path.join(SITE, 'api/kandidater.json')));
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
const chainSlug = 'bake-my-day';
const chainLeaf = candidateLeaf.replace(`"slug":"${candidateSlug}"`, `"slug":"${chainSlug}"`);
const badBunLeaf = testLeaf.replace('"bun":3', '"bun":9');

// The number of the list that the copied site is built with, and of the ones it is offered.
const BUILT_IN = 7;
const team = signed.createTeam();
const publish = (blade, options) => team.publish(blade, { nr: BUILT_IN, ...options });
const rondoIndex = leaves.findIndex(leaf => JSON.parse(leaf).slug === 'rondo');
const goodBlade = [...leaves, testLeaf, candidateLeaf];
const keptBlade = goodBlade.filter((_, i) => i !== rondoIndex);
const good = publish(goodBlade);
const tamperedFile = signed.tampered(good, rondoIndex, '"bmo":5.3', '"bmo":6.9');
const badSignatureFile = signed.badlySigned(good);

const studioVerify = text => {
  const script = path.join(work, 'verify.php');
  fs.writeFileSync(
    script,
    `<?php
require getenv('STUDIO_APP') . '/start.php';
require_once getenv('STUDIO_APP') . '/publish-check.php';
$result = publish_verify(file_get_contents($argv[1]), ['nr' => 1, 'ed' => b64u_decode($argv[2]), 'ml' => b64u_decode($argv[3])]);
echo json_encode(['fejl' => $result['fault'], 'blade' => count($result['leaves']), 'faldet' => $result['dropped']]);
`,
  );
  const file = path.join(work, 'udgivet-check.json');
  fs.writeFileSync(file, text);
  const answer = execFileSync('php', [script, file, team.edPublic, team.mlPublic], {
    env: { ...studioEnv, STUDIO_APP: studioApp },
  });
  return JSON.parse(answer.toString());
};

const studiosOwnVerifier = () => {
  const accepted = studioVerify(good);
  check(
    "studio's own verifier accepts the test publication (both signatures, root, every leaf)",
    accepted.fejl === null && accepted.blade === 121 && accepted.faldet.length === 0,
    accepted,
  );
  const dropped = studioVerify(tamperedFile);
  check(
    "studio's own verifier drops the tampered leaf too",
    dropped.fejl === null && dropped.faldet.join() === String(rondoIndex),
    dropped,
  );
};

// A copy of the site that trusts this run's key instead of the team's.
const stageSite = () => {
  fs.cpSync(SITE, site, {
    recursive: true,
    filter: file => !/^(\._|\.DS_Store)/.test(path.basename(file)),
  });
  const keyFile = path.join(site, 'assets/js/places/publication.js');
  const source = fs.readFileSync(keyFile, 'utf8');
  const keyLine = /export const TEAM_KEYS = \{ 1: '[A-Za-z0-9_-]+' \};/;
  check('staging: the pinned key line is found once', keyLine.test(source));
  fs.writeFileSync(
    keyFile,
    source.replace(keyLine, `export const TEAM_KEYS = { 1: '${team.edPublic}' };`),
  );
  fs.writeFileSync(path.join(site, 'kort/udgivelse.js'), `export const udgivelse = ${BUILT_IN};\n`);
  return keyFile;
};

const MERKLE_VECTORS = [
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
];

const theBrowsersVerifier = async keyFile => {
  const { verifyPublication, merkleRoot, leafHash } = await import(`${keyFile}?test`);
  const local = await verifyPublication(good, { stationCount: 50 });
  check(
    'node: the verifier accepts the publication with every place',
    local.signed && local.places.length === 121 && local.dropped === 0,
    { signed: local.signed, places: local.places.length },
  );
  const { rod } = JSON.parse(good);
  const replaced = { 1: [team.edPublic, rod], 2: signed.createTeam().edPublic };
  const kept = await verifyPublication(good, { stationCount: 50, keys: replaced });
  check('node: a replaced key still counts for the list it is kept for', kept.signed);
  const later = publish(keptBlade);
  const refused = await verifyPublication(later, { stationCount: 50, keys: replaced }).then(
    () => null,
    error => error.message,
  );
  check('node: and for no other list, although the signature is right', refused === 'noegle');
  for (const [name, list, hex] of MERKLE_VECTORS) {
    const hashes = await Promise.all(list.map(text => leafHash(crypto.webcrypto.subtle, text)));
    const root = await merkleRoot(crypto.webcrypto.subtle, hashes);
    check(`node: merkle vector ${name}`, Buffer.from(root).toString('hex') === hex);
  }
};

studiosOwnVerifier();
await theBrowsersVerifier(stageSite());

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

const { address } = await serve({ root: site, env: { BMO_DATA: data }, workers: 6 });

const request = async (method, url, headers = {}, body) => {
  const response = await fetch(`${address}${url}`, { method, headers, body });
  return { status: response.status, headers: response.headers, text: await response.text() };
};

const servedAsIs = async () => {
  setPublication(null);
  const none = await request('GET', '/api/steder.php');
  check(
    'api: no publication answers 204, no-cache',
    none.status === 204 && none.headers.get('cache-control') === 'no-cache',
    `${none.status} ${none.headers.get('cache-control')}`,
  );
  setPublication(good);
  const { status, headers, text } = await request('GET', '/api/steder.php');
  const tag = headers.get('etag');
  check(
    'api: the publication is served as is, json, no-cache, nosniff, with an ETag',
    status === 200 &&
      text === good &&
      headers.get('content-type') === 'application/json; charset=utf-8' &&
      headers.get('cache-control') === 'no-cache' &&
      headers.get('x-content-type-options') === 'nosniff' &&
      /^"[0-9a-f]{32}"$/.test(tag || ''),
    `${status} ${headers.get('content-type')} ${tag}`,
  );
  return tag;
};

const otherRequests = async tag => {
  for (const [label, value, status] of [
    ['the same ETag', tag, 304],
    ['the weak form', `W/${tag}`, 304],
    ['a list with it', `"x", ${tag}`, 304],
    ['another ETag', '"0123"', 200],
  ]) {
    const answer = await request('GET', '/api/steder.php', { 'If-None-Match': value });
    check(
      `api: If-None-Match with ${label} answers ${status}`,
      answer.status === status,
      answer.status,
    );
  }
  const head = execFileSync('curl', [
    ...['-s', '-I', '-o', '/dev/null', '-w', '%{http_code} %{size_download}'],
    `${address}/api/steder.php`,
  ]).toString();
  check('api: HEAD answers 200 without a body', head === '200 0', head);
  const posted = await request(
    'POST',
    '/api/steder.php',
    { 'Content-Type': 'application/json' },
    '{}',
  );
  check(
    'api: POST answers 405 with Allow',
    posted.status === 405 && posted.headers.get('allow') === 'GET, HEAD',
    `${posted.status} ${posted.headers.get('allow')}`,
  );
};

// The endpoints get as far as the missing proof of work when they know the place.
const studiosListsRule = async () => {
  const post = async (endpoint, payload) => {
    const answer = await request(
      'POST',
      endpoint,
      { 'Content-Type': 'application/json', Origin: address },
      JSON.stringify(payload),
    );
    return [answer.status, JSON.parse(answer.text).error].join();
  };
  const device = crypto.createHash('sha256').update('steder-test').digest('hex');
  const grades = { bolle: 4, ost: 5, smor: 4, kaffe: null, sodt: null };
  const rate = slug =>
    post('/api/bedom.php', { action: 'bedom', enhed: device, sted: slug, k: grades, pris: null });
  const voteFor = slug => post('/api/stem.php', { action: 'stem', enhed: device, sted: slug });
  setDerived(null, null);
  check(
    'bedom: without Studio lists a Studio-only place is unknown',
    (await rate('testbageriet')) === '400,input',
  );
  check(
    'bedom: without Studio lists a known place passes the place check',
    (await rate('hart')) === '400,token',
  );
  check(
    'stem: without Studio lists the candidate can be voted on',
    (await voteFor(candidateSlug)) === '400,token',
  );
  setDerived({ testbageriet: 1, hart: 0 }, { testbageriet: 1, [candidateSlug]: 1 });
  check(
    "bedom: Studio's list lets a new place be rated",
    (await rate('testbageriet')) === '400,token',
  );
  check("bedom: Studio's list marks a place closed", (await rate('hart')) === '400,lukket');
  check(
    "bedom: a place left out of Studio's list is unknown",
    (await rate('rondo')) === '400,input',
  );
  check(
    'stem: a candidate BMO has reviewed cannot be voted on',
    (await voteFor(candidateSlug)) === '400,input',
  );
  setDerived(null, null);
};

const SCENARIOS = [
  { name: 'no publication', file: null, fallback: true, pages: true },
  { name: 'signed publication', file: good, blade: goodBlade, pages: true },
  { name: 'a tampered leaf', file: tamperedFile, blade: keptBlade },
  { name: 'an invalid place', file: publish([...leaves, badBunLeaf]), blade: leaves },
  { name: 'a bad signature', file: badSignatureFile, fallback: true, reason: 'ed25519' },
  {
    name: 'an unknown key',
    file: publish(goodBlade, { noegle: 2 }),
    fallback: true,
    reason: 'noegle',
  },
  {
    name: 'a wrong root',
    file: publish(goodBlade, { rod: signed.rootOfReversed(goodBlade) }),
    fallback: true,
    reason: 'rod',
  },
  {
    name: 'an older list',
    file: publish(goodBlade, { nr: BUILT_IN - 1 }),
    fallback: true,
    reason: 'gammel',
  },
  { name: 'a newer list', file: publish(goodBlade, { nr: BUILT_IN + 1 }), blade: goodBlade },
  { name: 'a broken file', file: 'ikke json', fallback: true, reason: 'JSON' },
  { name: 'no Ed25519, signed', file: good, blade: goodBlade, noEd: true },
  { name: 'no Ed25519, bad signature', file: badSignatureFile, blade: goodBlade, noEd: true },
];
const ON_THE_PHONE = [
  'no publication',
  'signed publication',
  'a bad signature',
  'no Ed25519, signed',
];

const noEd25519 = () => {
  const original = SubtleCrypto.prototype.importKey;
  SubtleCrypto.prototype.importKey = function (format, key, algorithm, ...rest) {
    const name = typeof algorithm === 'string' ? algorithm : algorithm?.name;
    if (name === 'Ed25519')
      return Promise.reject(new DOMException('Unrecognized name', 'NotSupportedError'));
    return original.call(this, format, key, algorithm, ...rest);
  };
};

const openScenario = async (browser, device, scenario) => {
  setPublication(scenario.file);
  const visitor = await openVisitor(browser, address, { device });
  if (scenario.noEd) await visitor.context.addInitScript(noEd25519);
  const warnings = [];
  const requests = [];
  visitor.page.on('console', message => {
    if (message.type() === 'warning' && message.text().startsWith('Bollekortet'))
      warnings.push(message.text());
  });
  visitor.page.on('response', answer => {
    const { pathname, search } = new URL(answer.url());
    requests.push(`${answer.status()} ${pathname}${search}`);
  });
  await visitor.page.goto(`${address}/kort/`);
  await visitor.page.waitForSelector('html.klar', { timeout: 30_000 });
  return { visitor, page: visitor.page, warnings, requests };
};

const whichList = async ({ page, warnings, requests, scenario, say }) => {
  const places = scenario.fallback ? 119 : scenario.blade.length;
  const visits = scenario.fallback
    ? 121
    : scenario.blade.reduce((sum, leaf) => sum + JSON.parse(leaf).besog.length, 0);
  const count = await page.locator('.tal').textContent();
  say(
    `the map counts ${places} places, ${visits} reviews`,
    count === `${places} steder, ${visits} anmeldelser`,
    count,
  );
  const usedFallback = requests.some(line => line.includes('/kort/steder.js'));
  say(
    scenario.fallback ? 'falls back to the built-in list' : 'uses the publication',
    usedFallback === Boolean(scenario.fallback),
    requests.filter(line => /steder/.test(line)).join(' | '),
  );
  const status = scenario.file === null ? 204 : 200;
  say(
    `the publication request answers ${status}`,
    requests.includes(`${status} /api/steder.php`),
    requests.filter(line => /api/.test(line)).join(' | '),
  );
  say(
    scenario.reason ? `one warning naming ${scenario.reason}` : 'no warning',
    scenario.reason
      ? warnings.length === 1 && warnings[0].includes(scenario.reason)
      : warnings.length === 0,
    warnings.join(' | '),
  );
};

const inTheList = async ({ page, scenario, say }) => {
  await page.click('#liste');
  await page.waitForSelector('#sted.ind .soeg input');
  const rows = page.locator('#sted .indhold .alle li:not([hidden]) button.rad');
  const search = async text => {
    await page.locator('#sted .indhold .soeg input').fill(text);
    await page.waitForTimeout(250);
    return rows.count();
  };
  const shown = !scenario.fallback && scenario.blade.includes(testLeaf);
  say(
    `Testbageriet ${shown ? 'is' : 'is not'} in the list`,
    (await search('Testbageriet')) === (shown ? 1 : 0),
  );
  const rondo = scenario.fallback || scenario.blade.some(leaf => JSON.parse(leaf).slug === 'rondo');
  say(`Rondo ${rondo ? 'is' : 'is not'} in the list`, (await search('Rondo')) === (rondo ? 1 : 0));
  if (!shown) return;
  await search('Testbageriet');
  await rows.first().click();
  await page.waitForTimeout(700);
  const card = await page.locator('#sted').textContent();
  say(
    "the new place's card opens with its name and score",
    card.includes('Testbageriet') && card.includes('5,0'),
    card.slice(0, 200),
  );
};

const readPage = async (page, route) => {
  await page.goto(`${address}${route}`);
  await page.waitForLoadState('load');
  await page.waitForTimeout(1500);
};

const theVote = async ({ page, scenario, say }) => {
  await page.goto(`${address}/kort/#stem`);
  await page.waitForSelector('html.klar', { timeout: 30_000 });
  const total = Object.keys(candidates).length - (scenario.fallback ? 0 : 1);
  const count = page.locator('#sted .antal');
  await count.waitFor({ timeout: 10_000 });
  const text = await count.textContent();
  say(
    `the vote lists ${total} candidates`,
    text === `${total} caféer og bagerier i København og på Frederiksberg`,
    text,
  );
};

const theAccounts = async ({ page, scenario, say }) => {
  await readPage(page, '/regnskab/');
  const story = await page.evaluate(() => document.body.textContent);
  const places = scenario.fallback ? 119 : scenario.blade.length;
  say(
    `Bolleregnskabet counts ${places} places`,
    story.includes(`På ${places} steder`),
    story.match(/På \d+ steder[^.]*/)?.[0],
  );
};

const theIndex = async ({ page, say }) => {
  await readPage(page, '/indeks/');
  const [priced, drawn] = await page.evaluate(async () => {
    const { steder } = await import('/assets/js/places/place-data.js');
    const { pricedVisits } = await import('/indeks/visits.js');
    return [pricedVisits(steder).length, document.querySelectorAll('svg .besog').length];
  });
  say(
    'Bolleindekset draws one mark per priced visit',
    priced > 90 && drawn >= priced,
    `${priced} ${drawn}`,
  );
  return priced;
};

const theFrontPage = async ({ page, say }) => {
  await page.goto(`${address}/`);
  await page.waitForSelector('.borg-banner.klar', { timeout: 15_000, state: 'attached' });
  const status = await page.locator('.borg-banner').textContent();
  say("the front page's open-now line is written", /åbent|Først åbent|bolle/i.test(status), status);
};

let pricedWithoutPublication;

const otherPages = async (run, onComputer) => {
  await theVote(run);
  await theAccounts(run);
  const priced = await theIndex(run);
  if (onComputer) {
    if (run.scenario.fallback) pricedWithoutPublication = priced;
    else
      run.say(
        'Bolleindekset gains the two test visits',
        priced === pricedWithoutPublication + 2,
        `${priced} vs ${pricedWithoutPublication}`,
      );
  }
  await theFrontPage(run);
};

const scenarioRun = async (browser, label, device, scenario) => {
  const say = part(`${label}, ${scenario.name}`);
  const opened = await openScenario(browser, device, scenario);
  const run = { ...opened, scenario, say };
  await whichList(run);
  await inTheList(run);
  const blocked = await opened.visitor.violations();
  say('no CSP blocks on the map', !blocked.length, blocked);
  if (scenario.pages) await otherPages(run, label === 'chromium desktop');
  const { troubles } = opened.visitor;
  say('no errors', !troubles.length, troubles.slice(0, 4));
  await opened.visitor.close();
};

const votesWithTheReviewed = now => ({
  runde: '2026-12',
  slut: now + 86400,
  aaben: true,
  nu: now,
  stemmer: [
    [chainSlug, 3],
    [candidateSlug, 1],
  ],
  min: 10,
  forrige: { runde: '2026-11', top: [[chainSlug, 12]] },
});

const aReviewedCandidate = async (browser, label, device) => {
  const say = part(`${label}, a reviewed candidate`);
  const file = publish([...leaves, chainLeaf]);
  const { visitor, page } = await openScenario(browser, device, { file });
  const answer = votesWithTheReviewed(Math.floor(Date.now() / 1000));
  await page.route('**/api/stem.php', route => route.fulfill({ json: answer }));
  const sheet = page.locator('#sted .indhold');
  const opensItsCard = async () => {
    await page.waitForFunction(slug => location.hash === `#${slug}`, chainSlug, { timeout: 5000 });
    const name = await sheet.locator('h2').first().textContent();
    return name === 'Kandidatbageriet' && (await sheet.locator('.stem-knap').count()) === 0;
  };
  const isOpened = () => opensItsCard().catch(() => false);
  const voteButtons = async slug => {
    await page.goto(`${address}/kort/#${slug}`);
    await page.reload();
    const card = sheet.locator('.ubesoegt');
    await card.waitFor({ state: 'attached', timeout: 20_000 });
    return card.locator('button', { hasText: 'Stem på' }).count();
  };

  await page.goto(`${address}/kort/#stem/${chainSlug}`);
  say("a shared link to it opens the place's card", await isOpened());
  await page.goto(`${address}/kort/#stem`);
  await sheet.locator('.vinder').waitFor({ timeout: 10_000 });
  const winner = await sheet.locator('.vinder').textContent();
  say('the last winner is told as reviewed', winner.includes('BMO har anmeldt den.'), winner);
  await sheet.locator('.loeb button').first().click();
  say("its row in the race opens the place's card", await isOpened());
  const back = sheet.locator('.tilbage');
  const backText = (await back.count()) ? await back.textContent() : 'no button';
  say('the card has a way back to the vote', backText === 'Folkets næste bolle', backText);
  if (backText !== 'no button') {
    await back.click();
    say(
      'and it leads there',
      await sheet
        .locator('.vinder')
        .waitFor({ timeout: 5000 })
        .then(
          () => true,
          () => false,
        ),
    );
  }
  say(
    'another shop in the chain offers no vote, a chain without a review does',
    (await voteButtons(`${chainSlug}-amager`)) === 0 &&
      (await voteButtons('bagerdygtigt-valby')) === 1,
  );
  say('no errors', !visitor.troubles.length, visitor.troubles.slice(0, 4));
  await visitor.close();
};

await servedAsIs().then(otherRequests);
await studiosListsRule();
for (const [label, engine, device, names] of [
  ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
  ['webkit iPhone', webkit, devices['iPhone 13'], ON_THE_PHONE],
]) {
  const browser = await engine.launch();
  for (const scenario of SCENARIOS)
    if (!names || names.includes(scenario.name))
      await scenarioRun(browser, label, device, scenario);
  await aReviewedCandidate(browser, label, device);
  await browser.close();
}
finish();
