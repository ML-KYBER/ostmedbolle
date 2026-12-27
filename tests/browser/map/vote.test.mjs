import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { openUnsavedMap, saveAgain } from '../../support/map/unsaved.mjs';
import { faultsOf, openMap } from '../../support/map/visit.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';

const address = await siteAddress();
const SHOTS = path.join(RESULTS, 'vote');
const TITLE = 'Folkets næste bolle';

const { part, finish } = createSuite();

const textOf = locator => locator.textContent();

const searchFor = async (page, sheet, words) => {
  await sheet.locator('.stem-soeg input').fill(words);
  await page.waitForTimeout(200);
  return sheet.locator('.stem-soeg .alle li');
};

const openFirstHit = async (page, sheet, words) => {
  const rows = await searchFor(page, sheet, words);
  const name = (await textOf(rows.first().locator('b'))).trim();
  await rows.locator('button').first().click();
  await page.waitForSelector('#sted .kandidat .stem-knap', { timeout: 8000 });
  return name;
};

const vote = async (page, sheet) => {
  await sheet.locator('.stem-knap').click();
  await page.waitForSelector('#sted .din-maerke', { timeout: 30_000 });
};

const backToRace = async (page, sheet) => {
  await sheet.locator('.tilbage').click();
  await page.waitForSelector('#sted .loeb:not([hidden]) li', { timeout: 8000 });
};

const emptyRace = async ({ page, sheet, check }) => {
  await page.waitForSelector('#sted.ind', { timeout: 20_000 });
  await page.waitForSelector('#sted .stem-soeg input', { timeout: 10_000 });
  check('deep link opens the vote', (await textOf(sheet.locator('h2').first())) === TITLE);
  check('empty race', await sheet.locator('.stem-tom').isVisible());
  const clock = await textOf(sheet.locator('.stem-ur'));
  check('countdown', /Slutter \d+\. \w+ kl\. 20\./.test(clock), clock);
};

const search = async ({ page, sheet, check }) => {
  const hits = await searchFor(page, sheet, 'espresso house');
  const count = await hits.count();
  check(
    'search finds the chain',
    count >= 1 && /Espresso House/.test(await textOf(hits.first())),
    count,
  );
  await sheet.locator('.stem-soeg input').fill('xyzqq');
  check(
    'search with no hits',
    (await textOf(sheet.locator('.stem-soeg .antal'))) === 'Ingen steder passer',
  );
};

const firstVote = async ({ page, sheet, check }) => {
  const name = await openFirstHit(page, sheet, 'bager');
  check('candidate card', (await textOf(sheet.locator('h2').first())) === name, name);
  const hash = decodeURIComponent(await page.evaluate(() => location.hash));
  check('candidate hash', hash.startsWith('#stem/'), hash);
  check('no votes yet', (await textOf(sheet.locator('.stem-tal'))) === 'Ingen stemmer endnu');
  await vote(page, sheet);
  check('thanks', (await textOf(sheet.locator('.status'))).startsWith('Tak!'));
  const tally = await textOf(sheet.locator('.stem-tal'));
  check('one vote', tally.startsWith('1 stemme'), tally);
  check(
    'remembered',
    (await page.evaluate(() => JSON.parse(localStorage.getItem('bmo-stem'))))?.runde?.length === 7,
  );
  await backToRace(page, sheet);
  check(
    'race shows the vote',
    (await sheet.locator('.loeb li').count()) === 1 &&
      (await textOf(sheet.locator('.loeb .tal-stem'))) === '1',
  );
  check(
    'my vote block',
    (await sheet.locator('.din-stemme').isVisible()) &&
      (await textOf(sheet.locator('.din-stemme .navn-knap'))) === name,
  );
};

const moveAndWithdraw = async ({ page, sheet, check }) => {
  const name = await openFirstHit(page, sheet, 'kaffe');
  check('move button', (await textOf(sheet.locator('.stem-knap'))) === 'Flyt min stemme hertil');
  await vote(page, sheet);
  await backToRace(page, sheet);
  check(
    'moved',
    (await sheet.locator('.loeb li').count()) === 1 &&
      (await textOf(sheet.locator('.loeb li b').first())) === name,
    await textOf(sheet.locator('.loeb')),
  );
  const withdraw = sheet.locator('.din-stemme .ryd');
  await withdraw.click();
  check('withdraw asks twice', (await textOf(withdraw)) === 'Tryk igen for at fortryde');
  await withdraw.click();
  await page.waitForSelector('#sted .stem-tom:not([hidden])', { timeout: 8000 });
  check(
    'withdrawn',
    (await sheet.locator('.din-stemme').isHidden()) &&
      (await page.evaluate(() => localStorage.getItem('bmo-stem'))) === 'null',
  );
};

const throughExplore = async ({ page, sheet, check, phone }) => {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  check(
    'escape closes',
    (await page.locator('#sted').isHidden()) && (await page.evaluate(() => location.hash)) === '',
  );
  await page.locator(phone ? '#merek-mobil' : '#merek').click();
  await page.waitForSelector('#sted .stem-ind', { timeout: 8000 });
  await page.waitForTimeout(400);
  const banner = await textOf(sheet.locator('.stem-ind small'));
  check('Udforsk banner countdown', /dage tilbage|min tilbage/.test(banner), banner);
  await sheet.locator('.stem-ind').click();
  await page.waitForSelector('#sted .stem .tilbage', { timeout: 8000 });
  check('back to Udforsk button', (await textOf(sheet.locator('.stem .tilbage'))) === 'Udforsk');
  await sheet.locator('.stem .tilbage').click();
  await page.waitForSelector('#sted .mere-menu', { timeout: 8000 });
  check('back in Udforsk', await sheet.locator('.stem-ind').isVisible());
  await sheet.locator('.stem-ind').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  const heading = await page.evaluate(
    title =>
      document.activeElement?.tagName === 'H2' && document.activeElement.textContent === title,
    TITLE,
  );
  check('keyboard focus lands on the heading', heading);
};

const deepLinks = async ({ page, sheet, check }) => {
  await page.goto(`${address}/kort/#stem/espresso-house`);
  await page.waitForSelector('#sted .kandidat', { timeout: 20_000 });
  check(
    'candidate deep link',
    (await textOf(sheet.locator('h2').first())) === 'Espresso House' &&
      /Kæde med \d+ steder/.test(await textOf(sheet.locator('.sub').first())),
  );
  await page.goto(`${address}/kort/#stem/findes-ikke`);
  await page.waitForSelector('#sted .stem-soeg', { timeout: 20_000 });
  check(
    'unknown candidate falls back to the vote',
    (await textOf(sheet.locator('h2').first())) === TITLE,
  );
  await page.goto(`${address}/kort/#rondo`);
  await page.waitForSelector('#sted.ind', { timeout: 20_000 });
  check('place links still work', (await textOf(page.locator('#sted h2').first())) === 'Rondo');
};

const withoutStorage = async () => {
  const check = part('nothing is saved');
  const browser = await webkit.launch();
  const visitor = await openUnsavedMap(browser, address, '#stem', devices['iPhone 13']);
  const { page } = visitor;
  const sheet = page.locator('#sted .indhold');
  await page.waitForSelector('#sted .stem-soeg input', { timeout: 20_000 });
  await openFirstHit(page, sheet, 'bager');
  await vote(page, sheet);
  const rule = await textOf(sheet.locator('.fint'));
  check('the card says so', rule.startsWith('Din browser kan ikke huske din stemme.'), rule);
  await page.screenshot({ path: path.join(SHOTS, 'unsaved.png') });
  await backToRace(page, sheet);
  const moved = await openFirstHit(page, sheet, 'kaffe');
  await vote(page, sheet);
  await backToRace(page, sheet);
  const race = await sheet.locator('.loeb li b').allTextContents();
  check('a second vote moves the first', race.join() === moved, race);
  const withdraw = sheet.locator('.din-stemme .ryd');
  await withdraw.click();
  await withdraw.click();
  await page.waitForSelector('#sted .stem-tom:not([hidden])', { timeout: 8000 });
  check('the vote is really withdrawn', (await sheet.locator('.loeb li').count()) === 0);
  const faults = await faultsOf(visitor);
  check('no console errors', !faults.length, faults);
  await browser.close();
};

// Other places than above: one network has only a few votes for each.
const savingAgain = async () => {
  const check = part('saving works again');
  const browser = await chromium.launch();
  const device = { viewport: { width: 1440, height: 900 } };
  const { page } = await openUnsavedMap(browser, address, '#stem', device);
  const sheet = page.locator('#sted .indhold');
  await page.waitForSelector('#sted .stem-soeg input', { timeout: 20_000 });
  await openFirstHit(page, sheet, 'brød');
  await vote(page, sheet);
  await backToRace(page, sheet);
  await saveAgain(page);
  const moved = await openFirstHit(page, sheet, 'coffee');
  await vote(page, sheet);
  await page.goto('about:blank');
  await page.goto(`${address}/kort/#stem`);
  await page.waitForSelector('#sted .din-stemme:not([hidden]) .ryd', { timeout: 20_000 });
  const own = await textOf(sheet.locator('.din-stemme .navn-knap'));
  check('after a reload the vote is known', own === moved, own);
  const last = await openFirstHit(page, sheet, 'konditori');
  await vote(page, sheet);
  await backToRace(page, sheet);
  const race = await sheet.locator('.loeb li b').allTextContents();
  check('and it can still be moved', race.join() === last, race);
  await browser.close();
};

for (const [label, engine, device] of [
  ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
  ['webkit iPhone', webkit, devices['iPhone 13']],
]) {
  const browser = await engine.launch();
  const visitor = await openMap(browser, address, { device, hash: '#stem' });
  const { page } = visitor;
  const run = {
    page,
    sheet: page.locator('#sted .indhold'),
    check: part(label),
    phone: label.includes('iPhone'),
  };
  await emptyRace(run);
  await search(run);
  await firstVote(run);
  await moveAndWithdraw(run);
  await page.screenshot({ path: path.join(SHOTS, `${label.replace(/\W+/g, '-')}.png`) });
  await throughExplore(run);
  await deepLinks(run);
  const faults = await faultsOf(visitor);
  run.check('no console errors', !faults.length, faults);
  await browser.close();
}
await withoutStorage();
await savingAgain();
finish();
