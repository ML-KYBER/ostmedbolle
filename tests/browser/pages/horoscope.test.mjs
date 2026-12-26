import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { lonelyLastWords } from '../../support/last-line.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'horoscope');

const { check, finish } = createSuite();
const day1 = '2026-12-12T09:00:00+01:00';
const day2 = '2026-12-13T09:00:00+01:00';

const stubSharing = shareMode => {
  window.__shared = null;
  const stub = (name, value) =>
    Object.defineProperty(navigator, name, { configurable: true, value });
  if (shareMode === 'share') {
    stub('share', async data => {
      window.__shared = data;
    });
    return;
  }
  stub('share', undefined);
  stub('clipboard', {
    writeText: async text => {
      window.__shared = { text };
    },
  });
};

const open = async (browser, options, date, storage = {}, shareMode = 'none') => {
  const device = { ...options, reducedMotion: 'no-preference' };
  const now = new Date(date);
  const visitor = await openVisitor(browser, BASE, { device, now, store: storage });
  await visitor.context.addInitScript(stubSharing, shareMode);
  await visitor.page.goto(`${BASE}/horoskop/`);
  await visitor.page.waitForSelector('.tegn-knap', { timeout: 20000 });
  await visitor.page.waitForTimeout(300);
  return visitor;
};

const TEXTS_ON_THE_PAGE =
  'h1, h2, .lead, .knap, .horo-humoer, .horo-motto, .horo-linje, .fakta span, .saadan p';
const lonelyWords = page => lonelyLastWords(page, TEXTS_ON_THE_PAGE);

const active = page => page.locator('.tegn-knap[aria-pressed="true"]').getAttribute('data-tegn');
const cardText = page => page.locator('#horo').innerText();

const allSigns = async (page, label, tag) => {
  const ids = await page.locator('.tegn-knap').evaluateAll(list => list.map(b => b.dataset.tegn));
  const found = [];
  for (const id of ids) {
    await page.locator(`.tegn-knap[data-tegn="${id}"]`).click();
    await page.waitForTimeout(60);
    for (const line of await lonelyWords(page)) found.push(`${id}: ${line}`);
  }
  check(
    `${label} ${tag} all twelve signs: no word alone on a line`,
    found.length === 0,
    found.join('|'),
  );
};

const theSign = async (page, label) => {
  check(label + ' twelve badges', (await page.locator('.tegn-knap').count()) === 12);
  check(label + ' no select element', (await page.locator('select').count()) === 0);
  check(label + ' badges are drawn', (await page.locator('.tegn-knap svg').count()) === 12);
  check(label + ' default sign', (await active(page)) === 'rundstykket');
  const rowScrolls = await page.evaluate(() => {
    const row = document.getElementById('tegn');
    const style = getComputedStyle(row);
    return innerWidth >= 1024
      ? style.display === 'grid' && row.scrollWidth <= row.clientWidth
      : style.overflowX === 'auto' && row.scrollWidth >= row.clientWidth;
  });
  const wide = await page.evaluate(() => innerWidth >= 1024);
  check(label + (wide ? ' picker is a grid' : ' picker scrolls sideways'), rowScrolls);
  await page.locator('.tegn-knap[data-tegn="briochen"]').click();
  check(label + ' click chooses', (await active(page)) === 'briochen');
  check(label + ' card names the sign', (await cardText(page)).includes('Briochen'));
  const text1 = await cardText(page);
  const href = await page.locator('.horo-sted').getAttribute('href');
  check(label + ' place link', /^\/kort\/#[a-z0-9-]+$/.test(href), href);
  check(
    label + ' card parts',
    /Pris/.test(text1) &&
      /Ost/.test(text1) &&
      /Heldig bydel/.test(text1) &&
      /Heldigt tal/.test(text1) &&
      /under \d+ kr|\d+ kr\./.test(text1),
    text1,
  );
  const die = await page.locator('.terning').getAttribute('aria-label');
  check(label + ' die 1 to 6', /Terning: [1-6]$/.test(die), die);
  check(
    label + ' sign kept on the device',
    (await page.evaluate(() => localStorage.getItem('bmo-horoskop-tegn'))) === '"briochen"',
  );
  await page.reload();
  await page.waitForSelector('.tegn-knap');
  check(label + ' reload keeps sign', (await active(page)) === 'briochen');
  check(label + ' same day same text', (await cardText(page)) === text1);
};

const allCards = async (page, label, { suffix, quiet }) => {
  await page.locator('#alle-knap').click();
  check(label + ' Alle tegn shows 12 cards', (await page.locator('.alle-kort').count()) === 12);
  check(
    label + ' Alle tegn expanded',
    (await page.locator('#alle-knap').getAttribute('aria-expanded')) === 'true',
  );
  await page.waitForTimeout(300);
  await quiet();
  await page.screenshot({ path: path.join(SHOTS, `horoskop-alle-${suffix}.png`), fullPage: true });
  await page.locator('.alle-kort[data-tegn="hveden"]').click();
  await page.waitForTimeout(400);
  check(label + ' card click selects sign', (await active(page)) === 'hveden');
  check(label + ' Alle tegn closes', await page.locator('#alle').isHidden());

  await page.locator('#del').click();
  await page.waitForTimeout(200);
  const copied = await page.evaluate(() => window.__shared);
  check(
    label + ' copy fallback',
    copied?.text?.includes('Hveden') && copied.text.includes('https://ostmedbolle.dk/horoskop/'),
    JSON.stringify(copied),
  );
  check(
    label + ' copy message',
    (await page.locator('#besked').innerText()).startsWith('Kopieret'),
  );

  await page.waitForTimeout(2800);
  check(label + ' copy message disappears', (await page.locator('#besked').innerText()) === '');
};

const fitsItsWidth = async (page, label, { phone, suffix }) => {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(SHOTS, `horoskop-${suffix}.png`), fullPage: !phone });
  check(
    label + ' no sideways scroll',
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
  );
  const bad = await lonelyWords(page);
  check(label + ' no word alone on a line', bad.length === 0, bad.join('|'));
  await allSigns(page, label, 'default width');
  if (phone) {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(300);
      check(
        `${label} ${width} no sideways scroll`,
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      );
      const narrow = await lonelyWords(page);
      check(`${label} ${width} no word alone on a line`, narrow.length === 0, narrow.join('|'));
      await allSigns(page, label, String(width));
      if (width === 320) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(SHOTS, 'horoskop-320.png'), fullPage: true });
      }
    }
  }
};

const comingBack = async (browser, options, label, hvedenDay1) => {
  const visit = await open(browser, options, day2, {
    'bmo-horoskop-tegn': JSON.stringify('hveden'),
  });
  let { context, page } = visit;
  check(label + ' stored sign preselects', (await active(page)) === 'hveden');
  const hvedenDay2 = await cardText(page);
  check(label + ' next day changes the text', hvedenDay2 !== hvedenDay1);
  check(label + ' next day same sign', hvedenDay2.includes('Hveden'));
  await context.close();

  ({ context, page } = await open(browser, options, day1, {
    'bmo-horoskop-tegn': 'hveden',
  }));
  check(label + ' old raw stored sign still recognised', (await active(page)) === 'hveden');
  await context.close();

  ({ context, page } = await open(browser, options, day1, {
    'bmo-bolletype': JSON.stringify({ type: 'kit', typeNavn: 'Kittets mester' }),
  }));
  check(label + ' quiz result preselects', (await active(page)) === 'kardemommebollen');
  await context.close();

  ({ context, page } = await open(
    browser,
    options,
    day1,
    {
      'bmo-bolletype': JSON.stringify({ type: 'kit' }),
      'bmo-horoskop-tegn': JSON.stringify('fiberbollen'),
    },
    'share',
  ));
  check(label + ' own choice beats quiz', (await active(page)) === 'fiberbollen');
  await page.locator('#del').click();
  await page.waitForTimeout(200);
  const shared = await page.evaluate(() => window.__shared);
  check(
    label + ' Web Share data',
    shared?.text?.includes('Fiberbollen') && shared.url === 'https://ostmedbolle.dk/horoskop/',
    JSON.stringify(shared),
  );
  check(label + ' share leaves no message', (await page.locator('#besked').innerText()) === '');
  await context.close();
};

const run = async (label, browser, options, phone, suffix) => {
  const { context, page, troubles, violations } = await open(browser, options, day1);
  const quiet = async () => {
    check(
      label + ' 0 content policy violations',
      (await violations()).length === 0,
      (await violations()).join(' | '),
    );
    check(label + ' 0 page and console errors', troubles.length === 0, troubles.join(' | '));
  };
  await theSign(page, label);
  await allCards(page, label, { suffix, quiet });
  const hvedenDay1 = await cardText(page);
  await fitsItsWidth(page, label, { phone, suffix });
  await context.close();
  await comingBack(browser, options, label, hvedenDay1);
};

let browser = await chromium.launch();
await run('desktop', browser, { viewport: { width: 1440, height: 900 } }, false, 'desk');
await browser.close();
browser = await webkit.launch();
await run('iphone', browser, { ...devices['iPhone 14'] }, true, 'iphone');
await browser.close();

const withoutStorage = () => {
  const fail = () => {
    throw new DOMException('blocked', 'SecurityError');
  };
  Storage.prototype.getItem = fail;
  Storage.prototype.setItem = fail;
};

browser = await chromium.launch();
const device = { viewport: { width: 390, height: 800 } };
const { context, page, troubles } = await openVisitor(browser, BASE, { device });
await context.addInitScript(withoutStorage);
await page.goto(`${BASE}/horoskop/`);
await page.waitForSelector('.tegn-knap', { timeout: 20000 });
check('blocked storage: default sign', (await active(page)) === 'rundstykket');
await page.locator('.tegn-knap[data-tegn="hveden"]').click();
check(
  'blocked storage: choosing works',
  (await active(page)) === 'hveden' && (await cardText(page)).includes('Hveden'),
);
check('blocked storage: no page errors', troubles.length === 0, troubles.join(' | '));
await context.close();
await browser.close();
finish();
