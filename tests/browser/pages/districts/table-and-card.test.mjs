import path from 'node:path';
import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { RESULTS } from '../../../support/paths.mjs';
import { lonelyLastWords } from '../../../support/last-line.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openVisitor } from '../../../support/visitor.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'districts');

const { check, finish } = createSuite();

const open = (browser, device) => openVisitor(browser, BASE, { device });

const load = async page => {
  await page.goto(`${BASE}/bydel/`);
  await page.waitForSelector('#tavle tbody tr', { timeout: 20000 });
  await page.waitForSelector('.maaling', { timeout: 20000 });
  await page.waitForTimeout(500);
};

const shoot = (target, file) => target.screenshot({ path: path.join(SHOTS, file) });

const WORDS = 'h1, h2, h3, .knap, .lead, .bydel-navn, .sort, .stedlink, .sted small, .chip';

const lonelyWords = page => lonelyLastWords(page, WORDS);

const firstNames = page =>
  page.$$eval('#tavle tbody tr', trs => trs.slice(0, 4).map(tr => tr.dataset.bydel));

const overflow = page =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const theTable = async (page, label) => {
  const expected = await page.evaluate(async () => {
    const [{ steder }, { collectDistricts }] = await Promise.all([
      import('/assets/js/places/place-data.js'),
      import('/bydel/districts.js'),
    ]);
    return {
      districts: collectDistricts(steder).length,
      slugs: steder.map(place => place.slug),
    };
  });
  const rowTotal = await page.locator('#tavle tbody tr').count();
  check(
    label + ' one row per district',
    rowTotal === expected.districts && rowTotal >= 9,
    `${rowTotal}`,
  );
  const emptyHeads = await page.$$eval(
    '#tavle th',
    nodes => nodes.filter(n => !n.textContent.trim() && !n.getAttribute('aria-label')).length,
  );
  check(label + ' no empty table header cells', emptyHeads === 0, String(emptyHeads));
  check(
    label + ' hero names a leader',
    /fører bydelskampen lige nu/.test(await page.textContent('#lead')),
  );
  check(
    label + ' one flag per row',
    (await page.locator('#tavle tbody tr svg.flag').count()) === rowTotal,
  );
  const flags = await page.$$eval('#tavle tbody tr svg.flag', nodes => nodes.map(n => n.innerHTML));
  check(label + ' flags are all different', new Set(flags).size === flags.length);
  check(
    label + ' default sort is the medal total',
    (await page.locator('th:has(button[data-key="total"])').getAttribute('aria-sort')) ===
      'descending',
  );
  const bodyText = await page.textContent('body');
  check(label + ' no em dash and no coming soon', !/—|coming soon/i.test(bodyText));

  return { expected, rowTotal };
};

const sortingIt = async (page, label, phone) => {
  const before = await firstNames(page);
  if (phone) await page.click('#sortering .chip[data-key="price"]');
  else await page.click('button.sort[data-key="price"]');
  await page.waitForTimeout(150);
  const after = await firstNames(page);
  check(
    label + ' sorting changes the order',
    JSON.stringify(before) !== JSON.stringify(after),
    `${before} | ${after}`,
  );
  const prices = await page.$$eval('#tavle tbody tr td.c-pris', tds =>
    tds.map(td => parseFloat(td.textContent.replace(',', '.'))).filter(n => !Number.isNaN(n)),
  );
  check(
    label + ' price sort is ascending',
    prices.every((value, i) => i === 0 || prices[i - 1] <= value),
    prices.join(),
  );
  if (!phone) {
    await page.click('button.sort[data-key="price"]');
    await page.waitForTimeout(100);
    const reversed = await page.$$eval('#tavle tbody tr td.c-pris', tds =>
      tds.map(td => parseFloat(td.textContent.replace(',', '.'))).filter(n => !Number.isNaN(n)),
    );
    check(
      label + ' a second click reverses',
      reversed.every((v, i) => i === 0 || reversed[i - 1] >= v),
      reversed.join(),
    );
    await page.click('button.sort[data-key="name"]');
    const names = await page.$$eval('#tavle tbody tr .bydel-navn', n => n.map(x => x.textContent));
    check(
      label + ' name sort is alphabetical',
      JSON.stringify(names) === JSON.stringify([...names].sort((a, b) => a.localeCompare(b, 'da'))),
      names.join(),
    );
  }
  if (phone) {
    check(
      label + ' the sort chip shows the direction',
      (await page
        .locator('#sortering .chip[aria-pressed="true"]')
        .getAttribute('data-direction')) === 'ascending',
    );
    await page.click('#sortering .chip[data-key="total"]');
  } else await page.click('button.sort[data-key="total"]');

  check(
    label + ' rows are ' + (phone ? 'cards' : 'table rows'),
    (await page
      .locator('#tavle tbody tr')
      .first()
      .evaluate(tr => getComputedStyle(tr).display)) === (phone ? 'grid' : 'table-row'),
  );
  check(
    label + ' sort chips are ' + (phone ? 'visible' : 'hidden'),
    (await page.locator('#sortering').isVisible()) === phone,
  );
  check(
    label + ' page not wider than the screen',
    (await overflow(page)) <= 0,
    String(await overflow(page)),
  );
  check(
    label + ' no orphan words',
    (await lonelyWords(page)).length === 0,
    (await lonelyWords(page)).join(' | '),
  );
};

const theCard = async (page, label, { expected, suffix }) => {
  await page.locator('#tavle tbody tr').first().locator('.bydel-knap').click();
  await page.waitForSelector('dialog[open]');
  const name = await page.textContent('dialog h3');
  check(label + ' the card opens', (await page.locator('dialog[open]').count()) === 1);
  check(
    label + ' the card has a large flag',
    (await page.locator('dialog svg.flag').count()) === 1,
  );
  const hrefs = await page.$$eval('dialog a[href^="/kort/#"]', a =>
    a.map(x => x.getAttribute('href')),
  );
  check(label + ' the card has three place links', hrefs.length === 3, hrefs.join());
  check(
    label + ' the place links open real places',
    hrefs.every(h => expected.slugs.includes(h.slice('/kort/#'.length))),
  );
  check(
    label + ' the card has a verdict',
    (await page.textContent('dialog .kort-dom')).length > 10,
  );
  check(
    label + ' the card is not cut off',
    await page.evaluate(() => {
      const r = document.querySelector('dialog').getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0;
    }),
  );
  check(
    label + ' card focus is inside',
    await page.evaluate(() => document.querySelector('dialog').contains(document.activeElement)),
  );
  check(
    label + ' the card fades its bottom edge',
    await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector('dialog'), '::after');
      return style.position === 'sticky' && style.backgroundImage.includes('gradient');
    }),
  );
  await shoot(page, `bydel-card-${suffix}.png`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  check(label + ' Escape closes the card', (await page.locator('dialog[open]').count()) === 0);
  check(
    label + ' a card opened by click leaves no focus on the row after Escape',
    await page.evaluate(
      () =>
        !document.activeElement?.closest('tr') &&
        !document.activeElement?.matches(':focus-visible'),
    ),
  );
  await page.locator('#tavle tbody tr').first().locator('.bydel-knap').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('dialog[open]');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  check(
    label + ' a card opened by keyboard returns focus to the row after Escape',
    await page.evaluate(
      n => document.activeElement?.closest('tr')?.dataset.bydel === n,
      await page.locator('#tavle tbody tr').first().getAttribute('data-bydel'),
    ),
  );
  await page.locator('#tavle tbody tr').nth(1).locator('.c-steder').click({ force: true });
  await page.waitForSelector('dialog[open]');
  check(label + ' clicking a row opens its card', (await page.textContent('dialog h3')) !== name);
  await page.locator('dialog .kort-luk').click();
  await page.waitForTimeout(100);
};

for (const [label, engine, options] of [
  ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
  ['webkit iPhone', webkit, devices['iPhone 13']],
]) {
  const phone = label.includes('iPhone');
  const suffix = phone ? 'iphone' : 'desk';
  const browser = await engine.launch();
  const { context, page, troubles, violations } = await open(browser, options);
  await load(page);

  const { expected } = await theTable(page, label);
  await sortingIt(page, label, phone);
  await shoot(page, `bydel-${suffix}.png`);
  await theCard(page, label, { expected, suffix });

  const broken = await violations();
  check(label + ' 0 CSP violations', broken.length === 0, broken.join(' | '));
  check(label + ' 0 page errors', troubles.length === 0, troubles.join(' | '));
  await context.close();
  await browser.close();
}
finish();
