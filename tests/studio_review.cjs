'use strict';

const { spawn, spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('./silent.cjs');

const root = path.resolve(__dirname, '..');
const build = path.resolve(process.env.STUDIO_BUILD || path.join(root, 'studio', 'dist'));
let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : `: ${detail}`}`);
}

async function step(name, fn) {
  try {
    await fn();
  } catch (error) {
    fail += 1;
    const where = String(error.stack)
      .split('\n')
      .filter(line => line.includes('studio_review.cjs'))
      .map(line => line.replace(/^.*studio_review\.cjs:/, '').replace(')', ''))
      .join(' ');
    console.log(`FAIL ${name}: ${String(error.message).split('\n')[0]} at ${where}`);
  }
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
  const port = await freePort();
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-review-'));
  const child = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(build, 'public'),
      path.join(root, 'tests', 'studio_router.php'),
    ],
    {
      env: {
        ...process.env,
        STUDIO_DATA: data,
        STUDIO_PORT: String(port),
        PHP_CLI_SERVER_WORKERS: '4',
      },
      stdio: 'ignore',
      detached: true,
    },
  );
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const reachable = await new Promise(resolve => {
      const socket = net.connect(port, '127.0.0.1', () => {
        socket.destroy();
        resolve(true);
      });
      socket.on('error', () => resolve(false));
    });
    if (reachable) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const env = {
    ...process.env,
    STUDIO_TEST: '1',
    STUDIO_DATA: data,
    STUDIO_APP: path.join(build, 'app'),
  };
  return {
    base: `http://localhost:${port}`,
    data,
    env,
    token: execFileSync('php', [path.join(root, 'tests', 'studio_session.php'), 'Test A'], {
      env,
      encoding: 'utf8',
    }).trim(),
    stop() {
      process.kill(-child.pid, 'SIGTERM');
      fs.rmSync(data, { recursive: true, force: true });
    },
  };
}

function seed(server) {
  const text = execFileSync('node', [path.join(root, 'studio', 'places-to-json.mjs')], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-review-seed-'));
  const file = path.join(folder, 'steder.json');
  fs.writeFileSync(file, text);
  const result = spawnSync('php', [path.join(build, 'app', 'studio_admin.php'), 'importer', file], {
    env: server.env,
    encoding: 'utf8',
  });
  fs.rmSync(folder, { recursive: true, force: true });
  if (result.status !== 0)
    throw new Error(`importer: ${(result.stdout + result.stderr).slice(0, 160)}`);
}

async function api(server, handling, query = '') {
  const reply = await fetch(`${server.base}/api.php?h=${handling}${query}`, {
    headers: { 'Sec-Fetch-Site': 'same-origin', Cookie: `studio=${server.token}` },
  });
  return reply.json();
}

async function newPage(browser, server, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  await context.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
  const page = await context.newPage();
  const problems = [];
  page.on('console', message => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', error => problems.push(`pageerror ${error.message}`));
  page.on('requestfailed', request => problems.push(`failed ${request.url()}`));
  page.on('response', response => {
    if (response.status() >= 400) problems.push(`http ${response.status()} ${response.url()}`);
  });
  await page.addInitScript(() => {
    window.violations = [];
    document.addEventListener('securitypolicyviolation', event => {
      window.violations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  return { context, page, problems };
}

async function open(page, server, hash) {
  await page.goto('about:blank');
  await page.goto(`${server.base}/${hash}`, { waitUntil: 'load' });
  await page.waitForSelector('body[data-klar]', { timeout: 8000 });
}

const skaerm = (page, name) =>
  page.waitForSelector(`#indhold > section[data-skaerm="${name}"] h2`, { timeout: 6000 });
const slider = (page, label) => page.locator(`[role="slider"][aria-label="${label}"]`);
const value = (page, label) => slider(page, label).getAttribute('aria-valuenow');
const forward = page => page.locator('#handling .btn').first();
const hashOf = page => page.evaluate(() => location.hash);
const text = (page, selector) => page.locator(selector).first().innerText();

async function tapTo(page, label, target) {
  const whole = Math.ceil(target);
  const bun = slider(page, label)
    .locator('.b')
    .nth(whole - 1);
  await bun.click();
  if (target !== whole) await bun.click();
}

async function setGrades(page, grades) {
  for (const [label, target] of Object.entries(grades)) await tapTo(page, label, target);
}

async function walkSteps(view, server, placeId, measure) {
  await open(view, server, `#ny?sted=${placeId}`);
  await skaerm(view, 'ny-karakterer');
  await view.locator('header.top a.rund').click();
  await skaerm(view, 'ny-sted');
  const seen = [await measure()];
  await forward(view).click({ force: true });
  await skaerm(view, 'ny-karakterer');
  seen.push(await measure());
  await setGrades(view, { Bollen: 4, Osten: 4, Smørret: 4, Kaffen: 4, 'Det søde': 4 });
  await forward(view).click({ force: true });
  await skaerm(view, 'ny-detaljer');
  seen.push(await measure());
  await forward(view).click({ force: true });
  await skaerm(view, 'ny-udgiv');
  seen.push(await measure());
  return seen;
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

async function stepUpCase() {
  const server = await startServer();
  const browser = await chromium.launch();
  try {
    seed(server);
    const invite = spawnSync(
      'php',
      [path.join(build, 'app', 'studio_admin.php'), 'inviter', 'Test B'],
      {
        env: server.env,
        encoding: 'utf8',
      },
    );
    const code = /#invit=([A-Za-z0-9_-]{43})/.exec(invite.stdout)?.[1];
    check('step-up: the invite link is made', Boolean(code), invite.stdout);
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', error => problems.push(`pageerror ${error.message}`));
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: AUTHENTICATOR });
    await page.goto(`${server.base}/#invit=${code}`);
    await page.waitForSelector('#invit:not([hidden])', { timeout: 10000 });
    await page.click('#invit-knap');
    await page.waitForSelector('body[data-vis="app"]', { timeout: 15000 });
    await page.waitForSelector('body[data-klar]');
    const call = (handling, query = '') =>
      page.evaluate(
        async url => (await fetch(url, { headers: { 'Sec-Fetch-Site': 'same-origin' } })).json(),
        `/api.php?h=${handling}${query}`,
      );
    const advance = seconds =>
      fs.writeFileSync(path.join(server.data, 'test-offset'), String(seconds));

    await step('step-up: write a review on a new place with a real passkey', async () => {
      await page.goto(`${server.base}/#ny`);
      await skaerm(page, 'ny-sted');
      await page.getByRole('button', { name: 'Nyt sted' }).click();
      await page.fill('#f-navn', 'Trin Bageri');
      await page.fill('#f-by', 'Østerbro');
      await page.fill('#f-lat', '55.71');
      await page.fill('#f-lon', '12.58');
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-karakterer');
      await setGrades(page, { Bollen: 4, Osten: 5, Smørret: 4.5, Kaffen: 3, 'Det søde': 5 });
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-detaljer');
      await page.waitForSelector('#f-note', { timeout: 10000 });
      check(
        'step-up: unlocked, the note field is open',
        (await page.locator('.hemmelig .laast').count()) === 0,
      );
      await page.fill('#f-note', 'Bager selv om søndagen');
      await page.waitForTimeout(1400);
      const drafts = (await call('kladder')).kladder ?? [];
      check('step-up: the draft is on the server', drafts.length === 1, drafts.length);
      check(
        'step-up: the server copy is sealed',
        drafts.length === 1 &&
          !JSON.stringify(drafts[0]).includes('Trin Bageri') &&
          !JSON.stringify(drafts[0]).includes('søndagen'),
      );
      check(
        'step-up: the quiet line says the draft is saved',
        (await text(page, '.flow > .gemt')).startsWith('Krypteret kladde, gemt'),
        await text(page, '.flow > .gemt'),
      );
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-udgiv');
    });

    await step('step-up: a cancelled Face ID keeps everything', async () => {
      advance(400);
      await forward(page).click({ force: true });
      await page.waitForSelector('.trin-ark', { timeout: 5000 });
      check(
        'step-up: the Face ID sheet asks',
        (await text(page, '.trin-ark h2')) === 'Bekræft med Face ID',
      );
      await page.getByRole('button', { name: 'Annuller' }).click();
      await page.waitForSelector('#handling .besked:not([hidden])', { timeout: 5000 });
      const message = await text(page, '#handling .besked');
      check(
        'step-up: the message says it plainly',
        message.startsWith('Face ID blev ikke bekræftet'),
        message,
      );
      check(
        'step-up: the member stays on step 4',
        /\/4$/.test(await hashOf(page)),
        await hashOf(page),
      );
      check('step-up: the main button works again', await forward(page).isEnabled());
      const list = (await call('steder')).steder;
      check('step-up: no place was made', !list.some(place => place.navn === 'Trin Bageri'));
      await page.locator('header.top a.rund').click();
      await skaerm(page, 'ny-detaljer');
      check(
        'step-up: the typed note is still there',
        (await page.inputValue('#f-note')) === 'Bager selv om søndagen',
      );
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-udgiv');
    });

    await step('step-up: a confirmed Face ID lets the place and the visit land', async () => {
      await forward(page).click({ force: true });
      await page.waitForSelector('.trin-ark', { timeout: 5000 });
      await page.getByRole('button', { name: 'Brug Face ID' }).click();
      await page.waitForSelector('.udgiv-ark', { timeout: 15000 });
      check(
        'publish: the sheet names the new place',
        (await text(page, '.udgiv-ark')).includes('Trin Bageri'),
        await text(page, '.udgiv-ark'),
      );
      const list = (await call('steder')).steder;
      const made = list.find(place => place.navn === 'Trin Bageri');
      check('step-up: the place landed', Boolean(made) && made.besog === 1, JSON.stringify(made));
      const detail = (await call('sted', `&id=${made?.id}`)).sted;
      const visit = detail?.besog?.[0];
      check(
        'step-up: the visit landed with its grades',
        visit?.bolle === 4 &&
          visit?.ost === 5 &&
          visit?.smor === 4.5 &&
          visit?.kaffe === 3 &&
          visit?.sodt === 5,
        JSON.stringify(visit),
      );
      check(
        'step-up: the note went in sealed',
        typeof visit?.note === 'string' &&
          visit.note.length > 20 &&
          !visit.note.includes('søndagen'),
      );
      const left = (await call('kladder')).kladder ?? [];
      check('step-up: the draft became the visit', left.length === 0, left.length);
      await page.getByRole('button', { name: 'Signer og udgiv' }).click();
      await page.waitForSelector('.faerdig', { timeout: 20000 });
      check(
        'publish: a signed publish says it is live',
        (await text(page, '.faerdig h2')) === 'Udgivet. Nu er den på kortet.',
        await text(page, '.faerdig h2'),
      );
      check('publish: a new place gets confetti', (await page.locator('.konfetti').count()) === 1);
      check(
        'publish: the done card links to the cards with the place',
        (await page.locator('.faerdig a.btn.ost').getAttribute('href')) ===
          `#instagram/${visit?.id}?sted=${made?.id}`,
        await page.locator('.faerdig a.btn.ost').getAttribute('href'),
      );
      check('publish: nothing is waiting afterwards', (await call('hjem')).venter === 0);
      check(
        'publish: the map has the new place',
        (await call('udgivet')).fil?.includes('Trin Bageri') === true,
      );
      await page.waitForSelector('.konfetti', { state: 'detached', timeout: 5000 });
      await page.evaluate(id => {
        location.hash = `#ny?sted=${id}`;
      }, made?.id);
      await skaerm(page, 'ny-karakterer');
      await setGrades(page, { Bollen: 3, Osten: 3, Smørret: 3, Kaffen: 3, 'Det søde': 3 });
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-detaljer');
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-udgiv');
      await forward(page).click({ force: true });
      await page.waitForSelector('.udgiv-ark', { timeout: 15000 });
      await page.locator('.udgiv-ark').getByRole('button', { name: 'Annuller' }).click();
      await page.waitForSelector('.faerdig', { timeout: 10000 });
      check(
        'publish: a cancelled sheet leaves the review saved and waiting',
        (await text(page, '.faerdig h2')) === 'Gemt. Venter på udgivelse.',
        await text(page, '.faerdig h2'),
      );
      check(
        'publish: a cancelled sheet makes no confetti',
        (await page.locator('.konfetti').count()) === 0,
      );
      const again = (await call('sted', `&id=${made?.id}`)).sted;
      check('publish: the second visit is saved', again?.besog?.length === 2, again?.besog?.length);
    });
    await step('a full draft shelf says so and the review goes on', async () => {
      const full = route =>
        route.fulfill({
          status: 409,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ ok: false, fejl: 'fuld' }),
        });
      const matches = url =>
        url.pathname === '/api.php' && url.searchParams.get('h') === 'kladde-gem';
      await page.route(matches, full);
      await page.goto(`${server.base}/#ny`);
      await skaerm(page, 'ny-sted');
      await page.getByRole('button', { name: 'Nyt sted' }).click();
      await page.fill('#f-navn', 'Fuld Bageri');
      await page.fill('#f-by', 'Vesterbro');
      await page.fill('#f-lat', '55.67');
      await page.fill('#f-lon', '12.55');
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-karakterer');
      await setGrades(page, { Bollen: 3, Osten: 3, Smørret: 3, Kaffen: 3, 'Det søde': 3 });
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-detaljer');
      await page.waitForSelector('#f-note', { timeout: 10000 });
      await page.fill('#f-note', 'Skal ikke kunne gemmes');
      await page.waitForFunction(
        () => document.querySelector('.flow > .gemt')?.textContent.startsWith('Du har 100 kladder'),
        null,
        { timeout: 6000 },
      );
      check(
        'full: a refused save shows the 100 drafts line in the quiet line',
        (await text(page, '.flow > .gemt')) ===
          'Du har 100 kladder. Slet en, før du starter en ny.',
        await text(page, '.flow > .gemt'),
      );
      check('full: the quiet line stays visible', await page.locator('.flow > .gemt').isVisible());
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-udgiv');
      check(
        'full: the review goes on to step 4',
        (await hashOf(page)).endsWith('/4'),
        await hashOf(page),
      );
      await page.unroute(matches, full);
    });
    check('step-up: no page errors', problems.length === 0, problems.join(' | '));
    await context.close();
  } finally {
    await browser.close();
    server.stop();
  }
}

async function run() {
  const { bmoScore, kitScore, today } = await import(
    pathToFileURL(path.join(build, 'public', 'assets', 'js', 'score-rule.js')).href
  );
  const server = await startServer();
  let chromiumBrowser = null;
  let webkitBrowser = null;
  try {
    seed(server);
    const places = (await api(server, 'steder')).steder;
    check('seed: the places are in', places.length === 119, places.length);
    const rondo = places.find(place => place.navn === 'Rondo');
    const sentToApi = [];
    let cardWidth = 0;

    chromiumBrowser = await chromium.launch();
    const desktop = await newPage(chromiumBrowser, server);
    const { page } = desktop;
    page.on('request', request => {
      if (request.method() === 'POST') {
        sentToApi.push({ url: request.url(), body: request.postData() });
      }
    });

    await step('existing place: step 1', async () => {
      await open(page, server, '#ny');
      await skaerm(page, 'ny-sted');
      check(
        'step 1: the address carries the draft',
        /^#ny\/[0-9a-f]{32}\/1$/.test(await hashOf(page)),
        await hashOf(page),
      );
      check(
        'step 1: a quiet line says the draft is not saved while locked',
        (await text(page, '.flow > .gemt')).includes('låst op'),
        await text(page, '.flow > .gemt'),
      );
      check(
        'step 1: the action bar holds the main button',
        (await forward(page).innerText()) === 'Videre',
      );
      check(
        'step 1: Videre looks unfinished with no place, yet stays a live button',
        (await forward(page).getAttribute('aria-disabled')) === 'true' &&
          (await forward(page).getAttribute('class')).includes('ufaerdig') &&
          (await forward(page).evaluate(node => !node.disabled)),
      );
      check(
        'step 1: Videre is at least 260 px wide',
        (await forward(page).evaluate(node => node.getBoundingClientRect().width)) >= 259,
      );
      check(
        'step 1: the preview pane beside the list asks for a place',
        (await text(page, 'aside.live h2')) === 'Sådan ser det ud på kortet' &&
          (await text(page, 'aside.live .offentlig h3')) === 'Vælg et sted',
      );
      check(
        'step 1: the tab bar gives way',
        await page.evaluate(
          () => getComputedStyle(document.querySelector('.faner')).display === 'none',
        ),
      );
      await forward(page).click({ force: true });
      const message = page.locator('#sted-fejl');
      check('step 1: no place gives a message on its field', await message.isVisible());
      check(
        'step 1: the message names the problem',
        (await message.innerText()).startsWith('Vælg et sted'),
      );
      check(
        'step 1: the field is marked invalid',
        (await page
          .locator('input[aria-label="Søg sted eller bydel"]')
          .getAttribute('aria-invalid')) === 'true',
      );
      await page.fill('input[aria-label="Søg sted eller bydel"]', 'rondo');
      const rows = page.locator('ul.valg button.rad');
      check('step 1: the search finds the place', (await rows.count()) === 1, await rows.count());
      check(
        'step 1: the row says district and reviews',
        (await rows.first().innerText()).includes('Nørrebro, 2 anmeldelser'),
        await rows.first().innerText(),
      );
      await rows.first().click();
      check(
        'step 1: the row is marked chosen',
        (await rows.first().getAttribute('aria-pressed')) === 'true',
      );
      check('step 1: the message goes away', !(await message.isVisible()));
      check(
        'step 1: Videre looks ready once a place is chosen',
        (await forward(page).getAttribute('aria-disabled')) === 'false' &&
          !(await forward(page).getAttribute('class')).includes('ufaerdig'),
      );
      await page.waitForFunction(
        () => document.querySelector('aside.live .offentlig h3')?.textContent === 'Rondo',
      );
      check('step 1: the preview shows the chosen place', true);
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-karakterer');
      check('step 1: forward goes to step 2', /\/2$/.test(await hashOf(page)), await hashOf(page));
    });

    await step('existing place: step 2', async () => {
      check('step 2: five rows', (await page.locator('.karakter').count()) === 5);
      check(
        'step 2: BMO and KIT wait for the grades',
        (await text(page, '#handling .skive')) === '–' &&
          (await text(page, '#handling .kit b')) === '–',
      );
      check(
        'step 2: the row names the place',
        (await text(page, 'p.hvor')).startsWith('Rondo\nNørrebro'),
        await text(page, 'p.hvor'),
      );
      check(
        'step 2: Videre looks unfinished with no grades',
        (await forward(page).getAttribute('aria-disabled')) === 'true' &&
          (await forward(page).getAttribute('class')).includes('ufaerdig'),
      );
      check(
        'step 2: the place line has the name first and the district under it',
        (await page.locator('p.hvor .navn').innerText()) === 'Rondo' &&
          (await page.locator('p.hvor .sub').innerText()) === 'Nørrebro',
      );
      check(
        'step 2: the preview heading sits level with the place row',
        Math.abs(
          (await page
            .locator('aside.live h2')
            .evaluate(
              node => node.getBoundingClientRect().top + node.getBoundingClientRect().height / 2,
            )) -
            (await page
              .locator('p.hvor')
              .evaluate(
                node => node.getBoundingClientRect().top + node.getBoundingClientRect().height / 2,
              )),
        ) <= 2,
      );
      await forward(page).click({ force: true });
      const shown = await page.locator('.karakter .besked:not([hidden])').count();
      check('step 2: every row shows its message', shown === 5, shown);
      check(
        'step 2: a row names what is missing',
        (await text(page, '.karakter .besked:not([hidden])')) === 'Sæt en karakter.',
      );
      const bolle = slider(page, 'Bollen');
      check(
        'bun: role and range',
        (await bolle.getAttribute('aria-valuemin')) === '0' &&
          (await bolle.getAttribute('aria-valuemax')) === '6',
      );
      check(
        'bun: unset reads as not set',
        (await bolle.getAttribute('aria-valuetext')) === 'Ikke sat',
      );
      const buns = bolle.locator('.b');
      check('bun: six buns', (await buns.count()) === 6);
      await buns.nth(2).click();
      check(
        'bun: a tap sets a whole',
        (await value(page, 'Bollen')) === '3',
        await value(page, 'Bollen'),
      );
      check(
        'bun: the number shows beside the title',
        (await text(page, '.karakter-top output')) === '3',
      );
      await buns.nth(2).click();
      check('bun: a second tap on the same bun is a half', (await value(page, 'Bollen')) === '2.5');
      check(
        'bun: the half reads with a comma',
        (await bolle.getAttribute('aria-valuetext')) === '2,5 af 6',
      );
      await buns.nth(2).click();
      check('bun: a third tap is the whole again', (await value(page, 'Bollen')) === '3');
      await buns.nth(0).click();
      check('bun: the first bun sets 1', (await value(page, 'Bollen')) === '1');
      await buns.nth(0).click();
      check('bun: a second tap on the first bun is 0.5', (await value(page, 'Bollen')) === '0.5');
      await buns.nth(0).click();
      check(
        'bun: a tap on the first bun at a half clears to 0',
        (await value(page, 'Bollen')) === '0',
      );
      check(
        'bun: 0 is a value, not unset',
        (await bolle.getAttribute('aria-valuetext')) === '0 af 6',
      );
      await bolle.focus();
      const keys = [
        ['ArrowRight', '0.5'],
        ['ArrowRight', '1'],
        ['End', '6'],
        ['ArrowRight', '6'],
        ['Home', '0'],
        ['ArrowLeft', '0'],
        ['PageUp', '1'],
        ['ArrowLeft', '0.5'],
        ['ArrowUp', '1'],
        ['ArrowDown', '0.5'],
        ['PageDown', '0'],
      ];
      for (const [key, expected] of keys) {
        await page.keyboard.press(key);
        check(
          `bun: ${key} gives ${expected}`,
          (await value(page, 'Bollen')) === expected,
          await value(page, 'Bollen'),
        );
      }
      const fills = await buns.evaluateAll(all =>
        all.map(bun => bun.style.getPropertyValue('--f')),
      );
      check(
        'bun: every bun is empty at 0',
        fills.every(fill => fill === '0'),
        fills.join(','),
      );
      await setGrades(page, { Bollen: 5.5, Osten: 5, Smørret: 5.5, Kaffen: 4, 'Det søde': 5 });
      const set = await Promise.all(
        ['Bollen', 'Osten', 'Smørret', 'Kaffen', 'Det søde'].map(label => value(page, label)),
      );
      check('bun: the five rows hold the values', set.join(',') === '5.5,5,5.5,4,5', set.join(','));
      check(
        'step 2: the messages are gone',
        (await page.locator('.karakter .besked:not([hidden])').count()) === 0,
      );
      check(
        'step 2: BMO updates live',
        (await text(page, '#handling .skive')) === '5,3',
        await text(page, '#handling .skive'),
      );
      check(
        'step 2: KIT updates live',
        (await text(page, '#handling .kit b')) === '5,0',
        await text(page, '#handling .kit b'),
      );
      check(
        'step 2: the preview beside it shows the same card',
        (await text(page, 'aside.live .offentlig .skive')) === '5,3',
      );
      check(
        'step 2: Videre looks ready with all five grades',
        (await forward(page).getAttribute('aria-disabled')) === 'false' &&
          !(await forward(page).getAttribute('class')).includes('ufaerdig'),
      );
      cardWidth = await page
        .locator('aside.live .offentlig')
        .evaluate(node => node.getBoundingClientRect().width);
      check(
        'step 2: the preview card is no wider than the public card',
        cardWidth <= 368.5,
        cardWidth,
      );
    });

    await step('existing place: back and forward keep the values', async () => {
      await page.locator('header.top a.rund').click();
      await skaerm(page, 'ny-sted');
      check(
        'back: the place is still chosen',
        (await page.locator('ul.valg button.rad.valgt').first().innerText()).startsWith('Rondo'),
      );
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-karakterer');
      const set = await Promise.all(
        ['Bollen', 'Osten', 'Smørret', 'Kaffen', 'Det søde'].map(label => value(page, label)),
      );
      check('forward: the grades are kept', set.join(',') === '5.5,5,5.5,4,5', set.join(','));
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-detaljer');
    });

    await step('existing place: step 3', async () => {
      const date = page.locator('#f-dato');
      check(
        'step 3: the date starts as today',
        (await date.inputValue()) === today(),
        await date.inputValue(),
      );
      check(
        'step 3: the today chip is pressed',
        (await page.locator('.chip').getAttribute('aria-pressed')) === 'true',
      );
      check(
        'step 3: the empty fields show examples',
        (
          await page
            .locator('#f-ostetype, #f-pris, #f-prisKit, #f-link')
            .evaluateAll(nodes => nodes.map(node => node.placeholder))
        ).join('|') === 'Vesterhavsost|35|108|instagram.com/p/...',
      );
      const gap = await page.evaluate(
        () =>
          document.querySelector('.hemmelig').getBoundingClientRect().top -
          document.querySelector('#f-link').getBoundingClientRect().bottom,
      );
      check('step 3: no room is kept under the link before one is typed', gap < 20, gap);
      check(
        'step 3: the lock is said once, in the note box',
        (await page.locator('.flow > .gemt').isHidden()) &&
          (await text(page, '.hemmelig .laast')).startsWith('Lås telefonen op'),
      );
      await date.fill('');
      await forward(page).click({ force: true });
      check(
        'step 3: a missing date shows its message',
        await page.locator('#f-dato-fejl').isVisible(),
      );
      await page.locator('.chip').click();
      check('step 3: the chip sets today again', (await date.inputValue()) === today());
      await page.fill('#f-pris', '2001');
      await forward(page).click({ force: true });
      check(
        'step 3: a price over 2000 shows its message',
        await page.locator('#f-pris-fejl').isVisible(),
      );
      await page.fill('#f-pris', '35');
      await page.fill('#f-prisKit', '108,50');
      await page.fill('#f-link', 'hej');
      await page.locator('#f-link').blur();
      check(
        'step 3: a wrong link shows its message',
        await page.locator('#f-link-fejl').isVisible(),
      );
      await page.fill('#f-link', 'https://www.instagram.com/p/Cz1AbCdEfGh/?igsh=abc');
      check(
        'step 3: a good link says so',
        (await text(page, '.fint')).includes('Ligner et opslag'),
        await text(page, '.fint'),
      );
      await page.fill('#f-ostetype', 'Vesterhavsost');
      const options = await page.locator('#ostetyper option').count();
      check('step 3: cheese types already used are suggested', options > 10, options);
      check(
        'step 3: the note waits for the keys',
        (await page.locator('.hemmelig .laast').count()) === 1,
      );
      await forward(page).click({ force: true });
      check(
        'step 3: the corrected messages are gone',
        (await page.locator('.felt .besked:not([hidden])').count()) === 0,
      );
      await skaerm(page, 'ny-udgiv');
    });

    await step('existing place: step 4 and publish', async () => {
      const card = page.locator('.offentlig').first();
      check(
        'step 4: the card names the place',
        (await card.locator('.o-navn').innerText()) === 'Rondo',
      );
      const finalWidth = await card.evaluate(node => node.getBoundingClientRect().width);
      check(
        'step 4: the card is as wide as the preview in step 2',
        Math.abs(finalWidth - cardWidth) <= 1,
        `${finalWidth} vs ${cardWidth}`,
      );
      check(
        'step 4: the main button looks ready',
        (await forward(page).getAttribute('aria-disabled')) === 'false',
      );
      check(
        'step 4: the card shows BMO',
        (await card.locator('.skive').first().innerText()) === '5,3',
      );
      check(
        'step 4: the card shows KIT',
        (await card.locator('.kit b').first().innerText()) === '5,0',
      );
      const facts = await card.locator('.fakta').first().innerText();
      check(
        'step 4: the card shows the prices',
        facts.includes('Bolle med ost: 35 kr.') && facts.includes('Med kaffe og sødt: 109 kr.'),
        facts,
      );
      check('step 4: the card shows the cheese', facts.includes('Osten: Vesterhavsost'), facts);
      check(
        'step 4: the link is normalised',
        (await card.locator('a.btn').first().getAttribute('href')) ===
          'https://www.instagram.com/p/Cz1AbCdEfGh/',
      );
      await page.waitForFunction(
        () => document.querySelectorAll('.offentlig .tidl').length === 2,
        null,
        { timeout: 4000 },
      );
      check('step 4: the earlier visits sit below the new one', true);
      check(
        'step 4: the main button says Face ID',
        (await forward(page).innerText()).includes('Udgiv med Face ID'),
      );
      const draftId = (await hashOf(page)).split('/')[1];
      sentToApi.length = 0;
      await forward(page).click({ force: true });
      await page.waitForSelector('.faerdig', { timeout: 8000 });
      const title = await text(page, '.faerdig h2');
      check(
        'publish: without a way to publish it says saved and waiting',
        title === 'Gemt. Venter på udgivelse.',
        title,
      );
      check(
        'publish: a locked device is told why in the locked message',
        (await text(page, '.faerdig .sub')) === 'Lås op med Face ID først.',
        await text(page, '.faerdig .sub'),
      );
      const saved = sentToApi.find(item => item.url.includes('h=besoeg-gem'));
      check('publish: besoeg-gem was sent', Boolean(saved));
      const sent = JSON.parse(saved?.body ?? '{}');
      check('publish: it targets the place', sent.sted === rondo.id, sent.sted);
      check('publish: the draft id is the uid', sent.besoeg?.uid === draftId, sent.besoeg?.uid);
      check(
        'publish: no place was made for an existing one',
        !sentToApi.some(item => item.url.includes('h=sted-gem')),
      );
      const place = (await api(server, 'sted', `&id=${rondo.id}`)).sted;
      check('api: Rondo has three visits', place.besog.length === 3, place.besog.length);
      const latest = place.besog.find(visit => visit.uid === draftId);
      check('api: the visit is there under the draft id', Boolean(latest));
      const expected = {
        dato: today(),
        bolle: 5.5,
        smor: 5.5,
        ost: 5,
        kaffe: 4,
        sodt: 5,
        bmo: bmoScore({ bolle: 5.5, smor: 5.5, ost: 5 }),
        kit: kitScore({ bolle: 5.5, smor: 5.5, ost: 5, kaffe: 4, sodt: 5 }),
        ostetype: 'Vesterhavsost',
        pris: 35,
        prisKit: 108.5,
        link: 'https://www.instagram.com/p/Cz1AbCdEfGh/',
        note: null,
      };
      for (const [key, want] of Object.entries(expected)) {
        check(`api: visit ${key}`, latest?.[key] === want, `${latest?.[key]} against ${want}`);
      }
      check(
        'publish: the done card links to the cards with the place',
        (await page.locator('.faerdig a.btn.ost').getAttribute('href')) ===
          `#instagram/${latest?.id}?sted=${rondo.id}`,
        await page.locator('.faerdig a.btn.ost').getAttribute('href'),
      );
      const drafts = (await api(server, 'kladder')).kladder ?? [];
      check(
        'drafts: locked, nothing was written to the server',
        drafts.length === 0,
        drafts.length,
      );
    });

    await step('existing place: started from a place', async () => {
      await open(page, server, `#ny?sted=${rondo.id}`);
      await skaerm(page, 'ny-karakterer');
      check(
        'start from a place: lands on step 2',
        /^#ny\/[0-9a-f]{32}\/2$/.test(await hashOf(page)),
        await hashOf(page),
      );
      check(
        'start from a place: the place is filled in',
        (await text(page, 'p.hvor')).includes('Rondo'),
      );
      await open(page, server, '#ny?sted=0123456789abcdef');
      await skaerm(page, 'ny-sted');
      check(
        'start from a place: an unknown place starts at step 1',
        /\/1$/.test(await hashOf(page)),
        await hashOf(page),
      );
    });

    await step('new place', async () => {
      await open(page, server, '#ny');
      await skaerm(page, 'ny-sted');
      const form = page.locator('#nyt-form');
      check('new place: the form starts closed', !(await form.isVisible()));
      await page.getByRole('button', { name: 'Nyt sted' }).click();
      check('new place: the form opens', await form.isVisible());
      await forward(page).click({ force: true });
      const shown = await page.locator('#nyt-form .besked:not([hidden])').count();
      check('new place: all four fields show a message', shown === 4, shown);
      check(
        'new place: the first one takes focus',
        (await page.evaluate(() => document.activeElement.id)) === 'f-navn',
      );
      await page.fill('#f-navn', 'Test Bageri');
      await page.fill('#f-by', 'Nørrebro');
      await page.fill('#f-lat', '95');
      await page.fill('#f-lon', '12,55');
      await forward(page).click({ force: true });
      check(
        'new place: a latitude out of range says so',
        (await text(page, '#f-lat-fejl')).startsWith('Bredden skal'),
        await text(page, '#f-lat-fejl'),
      );
      await page.fill('#f-lat', 'https://www.google.com/maps/@55.7012,12.5521,17z');
      check(
        'new place: a pasted map link fills both fields',
        (await page.inputValue('#f-lat')) === '55.7012' &&
          (await page.inputValue('#f-lon')) === '12.5521',
        `${await page.inputValue('#f-lat')} ${await page.inputValue('#f-lon')}`,
      );
      await page.fill('#f-lat', '55,6900');
      await page.fill('#f-lon', '');
      await page.fill('#f-lon', '55.69, 12.55');
      await page.locator('#f-lon').blur();
      check(
        'new place: "55.69, 12.55" in one field fills both',
        (await page.inputValue('#f-lat')) === '55.69' &&
          (await page.inputValue('#f-lon')) === '12.55',
        `${await page.inputValue('#f-lat')} ${await page.inputValue('#f-lon')}`,
      );
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-karakterer');
      check(
        'new place: the row names it',
        (await text(page, 'p.hvor')).startsWith('Test Bageri\nNørrebro'),
      );
      const grades = { Bollen: 3, Osten: 4, Smørret: 2, Kaffen: 3, 'Det søde': 6 };
      await setGrades(page, grades);
      const bmo = bmoScore({ bolle: 3, ost: 4, smor: 2 });
      const kit = kitScore({ bolle: 3, ost: 4, smor: 2, kaffe: 3, sodt: 6 });
      check(
        'new place: BMO live',
        (await text(page, '#handling .skive')) ===
          String(bmo).replace('.', ',') + (Number.isInteger(bmo) ? ',0' : ''),
        await text(page, '#handling .skive'),
      );
      check(
        'new place: KIT live',
        (await text(page, '#handling .kit b')) ===
          String(kit).replace('.', ',') + (Number.isInteger(kit) ? ',0' : ''),
        await text(page, '#handling .kit b'),
      );
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-detaljer');
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-udgiv');
      check(
        'new place: the card names it',
        (await text(page, '.offentlig .o-navn')) === 'Test Bageri',
      );
      check(
        'new place: the card has no earlier visits',
        (await page.locator('.offentlig .tidl').count()) === 0,
      );
      const draftId = (await hashOf(page)).split('/')[1];
      sentToApi.length = 0;
      await forward(page).click({ force: true });
      await page.waitForSelector('.faerdig', { timeout: 8000 });
      const order = sentToApi.map(item => item.url.split('h=')[1]?.split('&')[0]);
      check(
        'publish: the place is saved before the visit',
        order.indexOf('sted-gem') >= 0 && order.indexOf('sted-gem') < order.indexOf('besoeg-gem'),
        order.join(','),
      );
      const list = (await api(server, 'steder')).steder;
      const made = list.find(place => place.navn === 'Test Bageri');
      check(
        'api: the new place is there',
        Boolean(made) && made.by === 'Nørrebro' && made.besog === 1,
        JSON.stringify(made),
      );
      const detail = (await api(server, 'sted', `&id=${made?.id}`)).sted;
      check(
        'api: its position',
        detail?.lat === 55.69 && detail?.lon === 12.55,
        `${detail?.lat} ${detail?.lon}`,
      );
      check('api: its bun art is one of six', detail?.bun >= 1 && detail?.bun <= 6, detail?.bun);
      const visit = detail?.besog?.[0];
      check(
        'api: the visit carries the values',
        visit?.uid === draftId &&
          visit?.bolle === 3 &&
          visit?.ost === 4 &&
          visit?.smor === 2 &&
          visit?.kaffe === 3 &&
          visit?.sodt === 6 &&
          visit?.bmo === bmo &&
          visit?.kit === kit,
        JSON.stringify(visit),
      );
    });

    await step('computer: the preview card keeps its place on all four steps', async () => {
      const wide = await newPage(chromiumBrowser, server, {
        viewport: { width: 1440, height: 900 },
      });
      const view = wide.page;
      try {
        const where = () =>
          view.evaluate(() => {
            const left = selector => {
              const box = document.querySelector(selector)?.getBoundingClientRect();
              return box ? Math.round(box.left) : null;
            };
            return {
              card: left('aside.live .offentlig'),
              column: left('.ny-to > div'),
              button: left('#handling .btn'),
              width: Math.round(
                document.querySelector('#handling .btn').getBoundingClientRect().width,
              ),
              bottom: Math.round(
                document.querySelector('#handling .btn').getBoundingClientRect().bottom,
              ),
            };
          });
        const seen = await walkSteps(view, server, rondo.id, where);
        const cards = seen.map(item => item.card);
        check(
          'grid: the preview card has the same left edge on steps 1 to 4',
          cards.every(x => x !== null && Math.abs(x - cards[0]) <= 1),
          cards.join(','),
        );
        check(
          'grid: the card sits in the right column, clear of the form',
          seen.every(item => item.card - item.column > 500),
          JSON.stringify(seen),
        );
        check(
          'grid: the main button lines up with the form column on every step',
          seen.every(item => Math.abs(item.button - item.column) <= 1),
          JSON.stringify(seen),
        );
        const reach = await view.evaluate(() => {
          const box = document.querySelector('aside.live .offentlig').getBoundingClientRect();
          return document.documentElement.scrollHeight - (box.bottom + scrollY);
        });
        check(
          'grid: the page scrolls far enough to show the whole card',
          reach >= -1,
          String(reach),
        );
        check(
          'grid: the publish button is in view on step 4 without scrolling',
          seen[3].bottom <= 900,
          String(seen[3].bottom),
        );
        check(
          'grid: the publish button is 260 px wide, like Videre',
          seen.every(item => item.width >= 259),
          seen.map(item => item.width).join(','),
        );
      } finally {
        await wide.context.close();
      }
    });

    await step('every step starts at the same height at 1440 and 390 px', async () => {
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
      ]) {
        const tall = await newPage(chromiumBrowser, server, { viewport: { width, height } });
        try {
          const seen = await walkSteps(tall.page, server, rondo.id, () =>
            tall.page.evaluate(() => {
              const top = (selector, fixed) => {
                const box = document.querySelector(selector)?.getBoundingClientRect();
                return box && box.width > 0 ? box.top + (fixed ? 0 : scrollY) : null;
              };
              return {
                heading: top('.ny-to > div > :first-child'),
                card: top('aside.live .offentlig'),
                button: top('#handling .btn', true),
              };
            }),
          );
          const level = key =>
            seen.every(item => item[key] !== null && Math.abs(item[key] - seen[0][key]) <= 1);
          check(
            `height ${width}: the step heading starts at the same y on steps 1 to 4`,
            level('heading'),
            JSON.stringify(seen),
          );
          if (width >= 900) {
            check(
              `height ${width}: the preview card starts at the same y on steps 1 to 4`,
              level('card'),
              JSON.stringify(seen),
            );
          } else {
            check(
              `height ${width}: the main button sits at the same y on steps 1 to 4`,
              level('button'),
              JSON.stringify(seen),
            );
          }
        } finally {
          await tall.context.close();
        }
      }
    });

    await step('the screens in the audit', async () => {
      for (const [hash, name] of [
        [`#ny/abcdef0123456789abcdef0123456789/2?sted=${rondo.id}`, 'ny-karakterer'],
        [`#ny/abcdef0123456789abcdef0123456789/3`, 'ny-detaljer'],
        [`#ny/abcdef0123456789abcdef0123456789/4`, 'ny-udgiv'],
      ]) {
        await open(page, server, hash);
        await skaerm(page, name);
        check(`audit route ${name} shows`, true);
      }
      await open(page, server, '#ny/abcdef0123456789abcdef0123456789/4');
      await skaerm(page, 'ny-udgiv');
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-sted');
      check(
        'publish: an empty draft goes back to step 1 with its message',
        await page.locator('#sted-fejl').isVisible(),
      );
    });

    const violations = await page.evaluate(() => window.violations);
    check('desktop: no policy violations', violations.length === 0, violations.join(' | '));
    const unexpected = desktop.problems.filter(
      problem =>
        !problem.includes('id=0123456789abcdef') &&
        problem !==
          'Failed to load resource: the server responded with a status of 404 (Not Found)',
    );
    check('desktop: no console or network errors', unexpected.length === 0, unexpected.join(' | '));
    await desktop.context.close();

    webkitBrowser = await webkit.launch();
    const phone = await newPage(webkitBrowser, server, {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const mobile = phone.page;
    await step('phone: fields and the main button', async () => {
      await open(mobile, server, '#ny');
      await skaerm(mobile, 'ny-sted');
      await mobile.getByRole('button', { name: 'Nyt sted' }).tap();
      const small = async () =>
        mobile.evaluate(() =>
          [...document.querySelectorAll('main input, main textarea, main select')]
            .filter(el => el.getClientRects().length > 0 && el.type !== 'hidden')
            .filter(el => parseFloat(getComputedStyle(el).fontSize) < 16)
            .map(el => `${el.id || el.tagName} ${getComputedStyle(el).fontSize}`),
        );
      const first = await small();
      check('phone: step 1 fields are 16 px or more', first.length === 0, first.join(','));
      await mobile.setViewportSize({ width: 390, height: 440 });
      await mobile.locator('input[aria-label="Søg sted eller bydel"]').focus();
      await mobile.waitForTimeout(150);
      let view = await mobile.evaluate(() => {
        const field = document.activeElement.getBoundingClientRect();
        const button = document.querySelector('#handling .btn').getBoundingClientRect();
        return {
          top: field.top,
          bottom: field.bottom,
          button: button.bottom,
          button0: button.top,
          height: innerHeight,
        };
      });
      check(
        'phone: step 1 keeps the button visible with the keyboard up',
        view.button0 >= 0 && view.button <= view.height + 1,
        JSON.stringify(view),
      );
      check(
        'phone: step 1 keeps the focused field visible',
        view.top >= 0 && view.bottom <= view.height,
        JSON.stringify(view),
      );
      await mobile.locator('#f-navn').focus();
      await mobile.waitForTimeout(150);
      view = await mobile.evaluate(() => {
        const field = document.activeElement.getBoundingClientRect();
        const bar = document.querySelector('#handling').getBoundingClientRect();
        return { top: field.top, bottom: field.bottom, bar: bar.top, height: innerHeight };
      });
      check(
        'phone: a field low on step 1 is not under the bar',
        view.top >= 0 && view.bottom <= view.bar + 1,
        JSON.stringify(view),
      );
      await mobile.setViewportSize({ width: 390, height: 844 });
      await mobile.getByRole('button', { name: 'Nyt sted' }).tap();
      await mobile.fill('input[aria-label="Søg sted eller bydel"]', 'rondo');
      await mobile.locator('ul.valg button.rad').first().tap();
      await mobile.locator('#handling .btn').tap();
      await skaerm(mobile, 'ny-karakterer');
      const sliders = await mobile.evaluate(() =>
        [...document.querySelectorAll('[role="slider"]')].map(el => {
          const rect = el.getBoundingClientRect();
          return `${Math.round(rect.width)}x${Math.round(rect.height)}`;
        }),
      );
      check(
        'phone: the five rows are touch sized',
        sliders.length === 5 && sliders.every(size => Number(size.split('x')[1]) >= 44),
        sliders.join(','),
      );
      await mobile.locator('[role="slider"][aria-label="Bollen"] .b').nth(4).tap();
      check(
        'phone: a tap on a bun sets it',
        (await value(mobile, 'Bollen')) === '5',
        await value(mobile, 'Bollen'),
      );
      await mobile.locator('[role="slider"][aria-label="Bollen"] .b').nth(4).tap();
      check(
        'phone: a second tap makes it a half',
        (await value(mobile, 'Bollen')) === '4.5',
        await value(mobile, 'Bollen'),
      );
      await setGrades(mobile, { Osten: 5, Smørret: 5, Kaffen: 4, 'Det søde': 5 });
      await mobile.locator('#handling .btn').tap();
      await skaerm(mobile, 'ny-detaljer');
      const detailSmall = await small();
      check(
        'phone: step 3 fields are 16 px or more',
        detailSmall.length === 0,
        detailSmall.join(','),
      );
      await mobile.setViewportSize({ width: 390, height: 440 });
      await mobile.locator('#f-ostetype').focus();
      await mobile.waitForTimeout(150);
      view = await mobile.evaluate(() => {
        const field = document.activeElement.getBoundingClientRect();
        const bar = document.querySelector('#handling').getBoundingClientRect();
        const button = document.querySelector('#handling .btn').getBoundingClientRect();
        return {
          top: field.top,
          bottom: field.bottom,
          bar: bar.top,
          button: button.bottom,
          height: innerHeight,
        };
      });
      check(
        'phone: step 3 keeps the button visible with the keyboard up',
        view.button <= view.height + 1,
        JSON.stringify(view),
      );
      check(
        'phone: step 3 keeps the focused field above the bar',
        view.top >= 0 && view.bottom <= view.bar + 1,
        JSON.stringify(view),
      );
      await mobile.setViewportSize({ width: 390, height: 844 });
      await mobile.locator('#handling .btn').tap();
      await skaerm(mobile, 'ny-udgiv');
      const side = await mobile.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      check('phone: step 4 does not scroll sideways', side <= 0, side);
    });
    const phoneViolations = await mobile.evaluate(() => window.violations);
    check('phone: no policy violations', phoneViolations.length === 0, phoneViolations.join(' | '));
    check(
      'phone: no console or network errors',
      phone.problems.length === 0,
      phone.problems.join(' | '),
    );
    await phone.context.close();
    await stepUpCase();
  } finally {
    await chromiumBrowser?.close();
    await webkitBrowser?.close();
    server.stop();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail === 0 ? 0 : 1);
}

run().catch(error => {
  console.log(`review test failed: ${error.message}`);
  console.log(`ok ${ok}, fail ${fail + 1}`);
  process.exit(1);
});
