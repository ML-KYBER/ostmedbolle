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

const overflow = page =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const headToHead = async (page, label, rowTotal) => {
  await page.locator('#mod').scrollIntoViewIfNeeded();
  const metricCount = await page.locator('.maaling').count();
  check(
    label + ' head to head renders its bars',
    metricCount === 6 && (await page.locator('.maaling .fyld').count()) === 12,
  );
  check(
    label + ' head to head has a table view',
    (await page.locator('.mod-tabel table').count()) === 1,
  );
  const pressed = () =>
    page.$$eval('#mod .chip[aria-pressed="true"]', c => c.map(x => x.dataset.bydel));
  const start = await pressed();
  check(
    label + ' head to head starts with two different districts',
    start.length === 2 && start[0] !== start[1],
  );
  const chipCount = await page.locator('#mod .chip').count();
  check(label + ' one chip per district', chipCount === rowTotal, String(chipCount));
  const textBefore = await page.textContent('.mod-udfald');
  const third = await page.$$eval('#mod .chip[aria-pressed="false"]', c => c[0].dataset.bydel);
  await page.click(`#mod .chip[data-bydel="${third}"]`);
  const next = await pressed();
  check(
    label + ' picking a third replaces the oldest',
    next.length === 2 && next.includes(third) && !next.includes(start[0]),
    next.join(),
  );
  check(
    label + ' changing the pick changes the comparison',
    (await page.textContent('.mod-udfald')) !== textBefore,
  );
};

const sharingIt = async (page, label, { phone, suffix }) => {
  check(label + ' share button present', (await page.locator('#del').count()) === 1);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }),
  );
  await page.click('#del');
  await page.waitForTimeout(300);
  const note = await page.textContent('#del-tekst');
  check(
    label + ' without Web Share it copies or shows the text',
    /Kopieret/.test(note) || /Markér teksten[^]*Bydelskampen/.test(note),
    note.slice(0, 80),
  );
  if (!phone) {
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    check(
      label + ' the copied text names both districts',
      /Bydelskampen/.test(clip) && /mod/.test(clip),
      clip.slice(0, 80),
    );
  }
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async data => {
        window.__shared = data;
      },
    }),
  );
  await page.click('#del');
  await page.waitForTimeout(150);
  check(
    label + ' Web Share is used when present',
    await page.evaluate(() => /Bydelskampen/.test(window.__shared?.text ?? '')),
  );
  await shoot(page.locator('#mod'), `bydel-h2h-${suffix}.png`);
};

const narrowScreens = async (browser, label, phone) => {
  for (const width of phone ? [320, 390] : [768, 1024]) {
    const small = await open(browser, {
      viewport: { width, height: 800 },
      deviceScaleFactor: 1,
      ...(phone ? { hasTouch: true, isMobile: true } : {}),
    });
    await load(small.page);
    check(
      label + ` ${width}px: no sideways scroll`,
      (await overflow(small.page)) <= 0,
      String(await overflow(small.page)),
    );
    check(
      label + ` ${width}px: no orphan words`,
      (await lonelyWords(small.page)).length === 0,
      (await lonelyWords(small.page)).join(' | '),
    );
    check(
      label + ` ${width}px: every row keeps its flag and medals`,
      await small.page.$$eval('#tavle tbody tr', trs =>
        trs.every(tr => tr.querySelector('svg.flag') && tr.querySelector('.c-total .medalje')),
      ),
    );
    const smallErrors = [...small.troubles];
    const smallViolations = await small.violations();
    check(
      label + ` ${width}px: no errors`,
      smallErrors.length === 0 && smallViolations.length === 0,
      smallErrors.join(' | '),
    );
    if (width === 320 || width === 768)
      await small.page.screenshot({ path: path.join(SHOTS, `bydel-${width}.png`) });
    await small.context.close();
  }
};

for (const [label, engine, options] of [
  ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
  ['webkit iPhone', webkit, devices['iPhone 13']],
]) {
  const phone = label.includes('iPhone');
  const suffix = phone ? 'iphone' : 'desk';
  const browser = await engine.launch();
  const { context, page, troubles, violations } = await open(browser, options);
  if (!phone) await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await load(page);

  const rowTotal = await page.locator('#tavle tbody tr').count();
  await headToHead(page, label, rowTotal);
  await sharingIt(page, label, { phone, suffix });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('.sm-knap');
  check(
    label + ' the page menu opens',
    (await page.locator('#sidemenu:not([hidden]) a').count()) > 3,
  );
  await page.keyboard.press('Escape');

  const broken = await violations();
  check(label + ' 0 CSP violations', broken.length === 0, broken.join(' | '));
  check(label + ' 0 page errors', troubles.length === 0, troubles.join(' | '));
  await context.close();

  await narrowScreens(browser, label, phone);
  await browser.close();
}
finish();
