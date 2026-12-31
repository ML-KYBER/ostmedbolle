import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '../../support/browsers.mjs';
import { importPlaces, startSignedIn } from '../../support/studio/server.mjs';
import { addAuthenticator } from '../../support/studio/member-page.mjs';
import { build, check, forward, hashOf, setGrades, skaerm, step, text } from './common.mjs';

const shared = {};

async function thePublishAsksForFaceId() {
  await forward(shared.page).click({ force: true });
  await shared.page.waitForSelector('.trin-ark', { timeout: 5000 });
  await shared.page.getByRole('button', { name: 'Brug Face ID' }).click();
  await shared.page.waitForSelector('.udgiv-ark', { timeout: 15000 });
  check(
    'publish: the sheet names the new place',
    (await text(shared.page, '.udgiv-ark')).includes('Trin Bageri'),
    await text(shared.page, '.udgiv-ark'),
  );
  const list = (await shared.call('steder')).steder;
  shared.made = list.find(place => place.navn === 'Trin Bageri');
  check(
    'step-up: the place landed',
    Boolean(shared.made) && shared.made.besog === 1,
    JSON.stringify(shared.made),
  );
  const detail = (await shared.call('sted', `&id=${shared.made?.id}`)).sted;
  shared.visit = detail?.besog?.[0];
  check(
    'step-up: the visit landed with its grades',
    shared.visit?.bolle === 4 &&
      shared.visit?.ost === 5 &&
      shared.visit?.smor === 4.5 &&
      shared.visit?.kaffe === 3 &&
      shared.visit?.sodt === 5,
    JSON.stringify(shared.visit),
  );
  check(
    'step-up: the note went in sealed',
    typeof shared.visit?.note === 'string' &&
      shared.visit.note.length > 20 &&
      !shared.visit.note.includes('søndagen'),
  );
}

async function cancellingKeepsTheDraft() {
  const left = (await shared.call('kladder')).kladder ?? [];
  check('step-up: the draft became the visit', left.length === 0, left.length);
  await shared.page.getByRole('button', { name: 'Signer og udgiv' }).click();
  await shared.page.waitForSelector('.faerdig', { timeout: 20000 });
  check(
    'publish: the Face ID given first is the only one',
    (await shared.page.locator('.trin-ark').count()) === 0,
  );
  check(
    'publish: a signed publish says it is live',
    (await text(shared.page, '.faerdig h2')) === 'Udgivet. Nu er den på kortet.',
    await text(shared.page, '.faerdig h2'),
  );
  check(
    'publish: a new place gets confetti',
    (await shared.page.locator('.konfetti').count()) === 1,
  );
  check(
    'publish: the done card links to the cards of the visit',
    (await shared.page.locator('.faerdig a.btn.ost').getAttribute('href')) ===
      `#instagram/${shared.visit?.id}`,
    await shared.page.locator('.faerdig a.btn.ost').getAttribute('href'),
  );
  check('publish: nothing is waiting afterwards', (await shared.call('hjem')).venter === 0);
  check(
    'publish: the map has the new place',
    (await shared.call('udgivet')).fil?.includes('Trin Bageri') === true,
  );
  await shared.page.waitForSelector('.konfetti', { state: 'detached', timeout: 5000 });
  await shared.page.evaluate(id => {
    location.hash = `#ny?sted=${id}`;
  }, shared.made?.id);
  await skaerm(shared.page, 'ny-karakterer');
  await setGrades(shared.page, { Bollen: 3, Osten: 3, Smørret: 3, Kaffen: 3, 'Det søde': 3 });
  await forward(shared.page).click({ force: true });
  await skaerm(shared.page, 'ny-detaljer');
  await forward(shared.page).click({ force: true });
  await skaerm(shared.page, 'ny-udgiv');
  await forward(shared.page).click({ force: true });
  await shared.page.waitForSelector('.trin-ark', { timeout: 5000 });
  await shared.page.getByRole('button', { name: 'Brug Face ID' }).click();
  await shared.page.waitForSelector('.udgiv-ark', { timeout: 15000 });
  await shared.page.locator('.udgiv-ark').getByRole('button', { name: 'Annuller' }).click();
  await shared.page.waitForSelector('.faerdig', { timeout: 10000 });
  check(
    'publish: a cancelled sheet leaves the review saved and waiting',
    (await text(shared.page, '.faerdig h2')) === 'Gemt. Venter på udgivelse.',
    await text(shared.page, '.faerdig h2'),
  );
  check(
    'publish: a cancelled sheet makes no confetti',
    (await shared.page.locator('.konfetti').count()) === 0,
  );
  const again = (await shared.call('sted', `&id=${shared.made?.id}`)).sted;
  check('publish: the second visit is saved', again?.besog?.length === 2, again?.besog?.length);
}

async function aDraftCanBeDeleted() {
  const { page, call, advance } = shared;
  const ids = async () => ((await call('kladder')).kladder ?? []).map(row => row.id);
  const onServer = async () => (await ids()).length;
  const line = page.locator('.kladde');
  const remove = line.getByRole('button', { name: 'Slet kladden' });
  const sheet = page.locator('[role="dialog"]').filter({ hasText: 'Slet kladden?' });
  const before = await onServer();
  await page.goto(`${shared.base}/#ny`);
  await skaerm(page, 'ny-sted');
  check('delete: nothing to delete before the first save', await remove.isHidden());
  await page.getByRole('button', { name: 'Nyt sted' }).click();
  await page.fill('#f-navn', 'Slette Bageri');
  await page.fill('#f-by', 'Valby');
  await page.fill('#f-lat', '55.66');
  await page.fill('#f-lon', '12.51');
  const height = (await line.boundingBox()).height;
  await remove.waitFor({ timeout: 6000 });
  check('delete: the link moves nothing', (await line.boundingBox()).height === height);
  check('delete: the draft is on the server', (await onServer()) === before + 1);
  const doomed = (await hashOf(page)).split('/')[1];

  advance(900);
  await remove.click();
  await sheet.getByRole('button', { name: 'Slet' }).click();
  await page.waitForSelector('.trin-ark', { timeout: 5000 });
  await page.locator('.trin-ark').getByRole('button', { name: 'Annuller' }).click();
  await sheet.getByText('Det lykkedes ikke. Prøv igen.').waitFor({ timeout: 5000 });
  check('delete: a cancelled Face ID keeps the draft', (await onServer()) === before + 1);

  await sheet.getByRole('button', { name: 'Slet' }).click();
  await page.getByRole('button', { name: 'Brug Face ID' }).click();
  await skaerm(page, 'hjem');
  check('delete: back at Hjem', (await hashOf(page)) === '#hjem', await hashOf(page));
  check('delete: it says so', (await text(page, '#toast')).includes('Kladden er slettet'));
  await page.waitForTimeout(1200);
  const left = await ids();
  check('delete: gone from the server, for good', !left.includes(doomed), left.join(','));
  check(
    'delete: the draft the full shelf refused saved itself on the unlock',
    left.length === before + 1,
    `${left.length} after ${before}`,
  );
  check(
    'delete: gone from the list',
    !(await text(page, '[data-skaerm="hjem"]')).includes('Slette Bageri'),
  );
}

export async function stepUpCase() {
  const server = await startSignedIn();
  const browser = await chromium.launch();
  try {
    importPlaces(server.env);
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
    await addAuthenticator(page);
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
        (await text(page, '.kladde .gemt')).startsWith('Krypteret kladde, gemt'),
        await text(page, '.kladde .gemt'),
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
      shared.page = page;
      shared.call = call;
      await thePublishAsksForFaceId();
      await cancellingKeepsTheDraft();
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
        () => document.querySelector('.kladde .gemt')?.textContent.startsWith('Du har 100 kladder'),
        null,
        { timeout: 6000 },
      );
      check(
        'full: a refused save shows the 100 drafts line in the quiet line',
        (await text(page, '.kladde .gemt')) ===
          'Du har 100 kladder. Åbn en gammel fra Hjem, og slet den.',
        await text(page, '.kladde .gemt'),
      );
      check('full: the quiet line stays visible', await page.locator('.kladde .gemt').isVisible());
      await forward(page).click({ force: true });
      await skaerm(page, 'ny-udgiv');
      check(
        'full: the review goes on to step 4',
        (await hashOf(page)).endsWith('/4'),
        await hashOf(page),
      );
      await page.unroute(matches, full);
    });
    await step('a draft can be deleted', async () => {
      Object.assign(shared, { page, call, advance, base: server.base });
      await aDraftCanBeDeleted();
    });
    check('step-up: no page errors', problems.length === 0, problems.join(' | '));
    await context.close();
  } finally {
    await browser.close();
    server.stop();
  }
}
