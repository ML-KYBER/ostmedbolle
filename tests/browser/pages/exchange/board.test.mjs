import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openVisitor } from '../../../support/visitor.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();

const open = async (browser, device, ratings) => {
  const visitor = await openVisitor(browser, BASE, { device });
  if (ratings)
    await visitor.context.route(/\/api\/bedom\.php/, route =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ fra: 5, steder: ratings }),
      }),
    );
  return visitor;
};

const load = async page => {
  await page.goto(`${BASE}/boersen/`);
  await page.waitForSelector('#tavle tbody tr', { timeout: 20000 });
  await page.waitForSelector('#kurver figure', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(600);
};

const rowCount = page => page.locator('#tavle tbody tr').count();

const sorting = async (page, label) => {
  const total = await rowCount(page);
  const tickerCount = await page.evaluate(async () => {
    const [{ steder }, { buildMarket }] = await Promise.all([
      import('/assets/js/places/place-data.js'),
      import('/boersen/market.js'),
    ]);
    return buildMarket(steder).tickers.length;
  });
  check(
    label + ' one row per ticker',
    total === tickerCount && total > 50,
    `${total} ${tickerCount}`,
  );
  check(
    label + ' default sort is kurs descending',
    (await page.locator('th[data-key="kurs"]').getAttribute('aria-sort')) === 'descending',
  );
  const firstBefore = await page.locator('#tavle tbody tr:first-child .c-sted').textContent();
  await page.locator('th[data-key="pris"] button').click();
  const firstAfter = await page.locator('#tavle tbody tr:first-child .c-sted').textContent();
  const prices = await page.locator('#tavle tbody .c-pris').allTextContents();
  const numbers = prices.map(text => parseFloat(text.replace(',', '.')));
  check(
    label + ' sort by pris reorders',
    firstBefore !== firstAfter,
    `${firstBefore} ${firstAfter}`,
  );
  check(
    label + ' sort by pris is descending',
    numbers.every((value, i) => i === 0 || numbers[i - 1] >= value),
  );
  check(
    label + ' aria-sort moved to pris',
    (await page.locator('th[data-key="pris"]').getAttribute('aria-sort')) === 'descending' &&
      (await page.locator('th[data-key="kurs"]').getAttribute('aria-sort')) === null,
  );
  await page.locator('th[data-key="pris"] button').click();
  check(
    label + ' second click flips to ascending',
    (await page.locator('th[data-key="pris"]').getAttribute('aria-sort')) === 'ascending',
  );
};

const searchAndChips = async (page, label) => {
  const total = await rowCount(page);
  await page.fill('.soeg', 'hart');
  const hartRows = page.locator('#tavle tbody tr');
  check(
    label + ' search hart leaves one row',
    (await hartRows.count()) === 1,
    await hartRows.count(),
  );
  const href = await hartRows.first().locator('a').getAttribute('href');
  check(label + ' row links to the map', href.endsWith('/kort/#hart'), href);
  await page.fill('.soeg', 'zzzzqq');
  check(
    label + ' empty search shows the empty state',
    (await page.locator('.tom:visible').count()) >= 1,
  );
  await page.fill('.soeg', '');
  check(label + ' clearing search restores rows', (await rowCount(page)) === total);

  await page.locator('.chip', { hasText: 'Nørrebro' }).click();
  const sectors = await page.locator('#tavle tbody .c-sektor').allTextContents();
  check(
    label + ' Nørrebro chip leaves only Nørrebro',
    sectors.length > 3 && sectors.every(s => s === 'Nørrebro'),
    sectors.length,
  );
  check(
    label + ' chip is pressed',
    (await page.locator('.chip', { hasText: 'Nørrebro' }).getAttribute('aria-pressed')) === 'true',
  );
  await page.locator('.chip', { hasText: 'Alle' }).click();
  check(label + ' Alle brings the rows back', (await rowCount(page)) === total);
  const chipTexts = await page.locator('.chip').allTextContents();
  check(
    label + ' chips: Alle, eight districts, two areas',
    chipTexts.length === 11,
    chipTexts.join('|'),
  );
};

const columnsAndCards = async (page, label) => {
  const total = await rowCount(page);
  check(
    label + ' folket column says a dash with a title without ratings',
    (await page.locator('.c-folk[title^="Færre end"]', { hasText: '–' }).count()) === total,
  );
  check(
    label + ' empty state for the lost deals',
    (await page.locator('#handel .tom').count()) >= 1,
  );
  check(label + ' sector cards', (await page.locator('.sektor-kort').count()) >= 10);
  check(
    label + ' deal rows link to the map',
    (await page.locator('#handel .handel-link').first().getAttribute('href')).includes('/kort/#'),
  );
};

const theTape = async (page, label) => {
  const total = await rowCount(page);
  const lists = page.locator('.tape-liste');
  check(label + ' tape has two copies', (await lists.count()) === 2);
  check(
    label + ' second copy is aria-hidden',
    (await lists.nth(1).getAttribute('aria-hidden')) === 'true',
  );
  check(
    label + ' tape copies match',
    (await lists.nth(0).locator('li').count()) === (await lists.nth(1).locator('li').count()) &&
      (await lists.nth(0).locator('li').count()) === total,
  );
  check(
    label + ' tape is moving',
    await page.evaluate(() =>
      document
        .getAnimations()
        .some(a => a.effect.target.classList.contains('tape-spor') && a.playState === 'running'),
    ),
  );
  await page.hover('.tape');
  check(
    label + ' tape pauses on hover',
    await page.evaluate(() =>
      document
        .getAnimations()
        .some(a => a.effect.target.classList.contains('tape-spor') && a.playState === 'paused'),
    ),
  );
};

const bellAndStatus = async (page, label, troubles) => {
  check(label + ' bell button exists', (await page.locator('#klokke').count()) === 1);
  await page.click('#klokke');
  check(label + ' bell rings without errors', troubles.length === 0, troubles.join(' | '));
  const sound = page.locator('#lyd');
  await sound.click();
  check(label + ' Lyd fra shown after toggle', (await sound.textContent()) === 'Lyd fra');
  check(
    label + ' Lyd fra stores the key',
    (await page.evaluate(() => localStorage.getItem('bmo-boersen-lyd'))) === 'fra',
  );
  await page.click('#klokke');
  await sound.click();
  check(
    label + ' Lyd til stores the key',
    (await page.evaluate(() => localStorage.getItem('bmo-boersen-lyd'))) === 'til',
  );
  check(
    label + ' bell announces itself',
    (await page.locator('#klokke-besked').textContent()).startsWith('Klokken ringer'),
  );

  const pill = await page.locator('#status .status-tekst').textContent();
  check(
    label + ' status pill',
    /^Børsen er åben: \d+ (sted|steder) handler\u00a0nu$/.test(pill) ||
      pill === 'Børsen er\u00a0lukket',
    pill,
  );
};

// Studio allows a score of zero, and then there is no price per point.
const scoreOfZero = async (browser, label, device) => {
  const { context, page, troubles } = await open(browser, device);
  await context.route('**/kort/steder.js', async route => {
    const response = await route.fetch();
    const visit = `{ dato: '2026-12-01', pris: 40, bmo: 0 }`;
    await route.fulfill({
      response,
      body: `${await response.text()}\nsteder[0].besog.unshift(${visit});\n`,
    });
  });
  await load(page);
  const cells = await page.locator('#tavle tbody .c-point').allTextContents();
  check(label + ' a score of zero: the board is drawn', cells.length > 50, cells.length);
  check(label + ' a score of zero: says ingen', cells.includes('uden\u00a0point'), cells.at(-1));
  check(label + ' a score of zero: no errors', troubles.length === 0, troubles.join(' | '));
  await context.close();
};

await onBothScreens(async (browser, label, device) => {
  const { context, page, troubles, violations } = await open(browser, device);
  await load(page);
  await sorting(page, label);
  await searchAndChips(page, label);
  await columnsAndCards(page, label);
  await theTape(page, label);
  await bellAndStatus(page, label, troubles);
  const broken = await violations();
  check(label + ' 0 content policy violations', broken.length === 0, broken.join(' | '));
  check(label + ' 0 page and console errors', troubles.length === 0, troubles.join(' | '));
  await context.close();
  await scoreOfZero(browser, label, device);
});
finish();
