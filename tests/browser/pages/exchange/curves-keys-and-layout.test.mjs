import path from 'node:path';
import { chromium } from '../../../support/browsers.mjs';
import { lonelyLastWords } from '../../../support/last-line.mjs';
import { RESULTS } from '../../../support/paths.mjs';
import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openVisitor } from '../../../support/visitor.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'exchange');
const { check, finish } = createSuite();

const HEADINGS = 'h1, h2, h3, .knap, .status-tekst';
const orphans = page => lonelyLastWords(page, HEADINGS);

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

const orphanedStatus = async page => {
  return page.evaluate(async () => {
    const { statusText } = await import('/boersen/status.js');
    const target = document.querySelector('.status-tekst');
    const found = [];
    for (const n of [0, 1, 2, 9, 17, 107]) {
      target.textContent = statusText(n);
      const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
      const tops = new Map();
      for (let t = walker.nextNode(); t; t = walker.nextNode())
        for (const m of t.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(t, m.index);
          range.setEnd(t, m.index + m[0].length);
          const key = Math.round(range.getClientRects()[0].top / 6);
          tops.set(key, (tops.get(key) ?? 0) + 1);
        }
      const counts = [...tops.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1]);
      if (counts.length > 1 && counts.at(-1) === 1) found.push(n);
    }
    return found;
  });
};

const theCurves = async (page, label) => {
  check(label + ' kurver section exists', (await page.locator('section#kurver').count()) === 1);
  check(
    label + ' four figures render',
    (await page.locator('#kurver figure.kurve').count()) === 4,
    await page.locator('#kurver figure').count(),
  );
  check(
    label + ' every figure has a table view',
    (await page.locator('#kurver figure.kurve details table').count()) >= 4,
  );
};

const byKeyboard = async (page, label) => {
  const tabStops = await page.evaluate(
    () =>
      [
        ...document.querySelectorAll(
          'a[href], button, input, summary, [tabindex]:not([tabindex="-1"])',
        ),
      ].filter(node => node.tabIndex >= 0 && !node.closest('[hidden], [aria-hidden="true"]'))
        .length,
  );
  check(label + ' fewer than 60 tab stops', tabStops < 60, tabStops);
  check(
    label + ' skip link leads to the board',
    (await page.locator('a.hop[href="#tavle-h"]').count()) === 1 &&
      (await page.locator('#tavle-h').count()) === 1,
  );
  check(
    label + ' every chart mark is named',
    await page.evaluate(() => {
      const marks = [...document.querySelectorAll('#kurver .kurve-mark')];
      return (
        marks.length > 100 &&
        marks.every(mark => (mark.getAttribute('aria-label') || '').trim().length > 2)
      );
    }),
  );
  check(
    label + ' every chart link is named',
    await page.evaluate(() => {
      const links = [...document.querySelectorAll('#kurver a.kurve-mark')];
      return links.length > 50 && links.every(link => link.getAttribute('aria-label'));
    }),
  );
  check(
    label + ' chart panel titles are h3',
    (await page.locator('#kurver h4').count()) === 0 &&
      (await page.locator('#kurver .kurve-panel h3').count()) >= 1,
  );
  const firstLink = page.locator('#kurver a.kurve-mark').first();
  await firstLink.focus();
  check(label + ' tooltip shows on focus', (await page.locator('.kurve-tip:visible').count()) > 0);
  await page.keyboard.press('Escape');
  check(
    label + ' Escape hides the tooltip',
    (await page.locator('.kurve-tip:visible').count()) === 0,
  );
  await firstLink.focus();
  await page.keyboard.press('ArrowRight');
  check(
    label + ' arrow key moves to the next mark',
    await page.evaluate(() => {
      const marks = [...document.querySelectorAll('#kurver a.kurve-mark')];
      return (
        document.activeElement === marks[1] &&
        marks[1].getAttribute('tabindex') === '0' &&
        marks[0].getAttribute('tabindex') === '-1'
      );
    }),
  );
  await page.locator('#tavle tbody .raekke-link').first().focus();
  await page.keyboard.press('ArrowDown');
  check(
    label + ' arrow down moves to the next row link',
    await page.evaluate(
      () => document.activeElement === document.querySelectorAll('#tavle .raekke-link')[1],
    ),
  );
};

const theFooter = async (page, label) => {
  check(
    label + ' footer links',
    (await page.locator('.fod a[href$="/indeks/"]').count()) === 1 &&
      (await page.locator('.fod a[href$="/kort/"]').count()) === 1,
  );
  check(
    label + ' footer line',
    (await page.locator('.fod').textContent())
      .replaceAll('\u00a0', ' ')
      .includes(
        'Tallene er Bolle med Osts anmeldelser, Folkets bedømmelser og brødpriser fra Danmarks Statistik.',
      ),
  );
};

const fitsItsWidth = async (page, label, phone) => {
  const suffix = phone ? 'iphone' : 'desk';
  await page.evaluate(() => window.scrollTo(0, 0));
  if (phone) await page.setViewportSize({ width: 390, height: 2400 });
  await page.screenshot({ path: path.join(SHOTS, `boersen-${suffix}.png`), fullPage: !phone });
  check(
    label + ' no sideways scroll',
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
  );
  const bad = await orphans(page);
  check(label + ' no word alone on a line', bad.length === 0, bad.join('|'));

  if (phone) {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 2400 });
      await page.waitForTimeout(300);
      check(
        `${label} ${width} no sideways scroll`,
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      );
      const narrow = await orphans(page);
      check(`${label} ${width} no word alone on a line`, narrow.length === 0, narrow.join('|'));
      const variants = await orphanedStatus(page);
      check(
        `${label} ${width} status sentence: no orphan in any variant`,
        variants.length === 0,
        variants.join(),
      );
      if (width === 320) await page.screenshot({ path: path.join(SHOTS, 'boersen-320.png') });
    }
  } else {
    for (const width of [768]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(300);
      const mid = await orphans(page);
      check(`${label} ${width} no word alone on a line`, mid.length === 0, mid.join('|'));
    }
  }
};

const helpCard = async (page, label, device) => {
  await page.setViewportSize(device.viewport);
  await page.click('#hjaelp-knap');
  await page.waitForSelector('dialog[open]');
  check(
    label + ' help card fades its bottom edge',
    await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector('.hjaelpekort'), '::after');
      return style.position === 'sticky' && style.backgroundImage.includes('gradient');
    }),
  );
  await page.evaluate(() => (document.querySelector('.hjaelpekort').scrollTop = 99999));
  check(
    label + ' help card last line clears the fade at the end',
    await page.evaluate(() => {
      const card = document.querySelector('.hjaelpekort');
      const last = card.lastElementChild.getBoundingClientRect();
      return last.bottom <= card.getBoundingClientRect().bottom - 4;
    }),
  );
};

const withReducedMotion = async browser => {
  const { context, page, troubles, violations } = await open(browser, {
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  await load(page);
  check('reduced motion: two copies kept', (await page.locator('.tape-liste').count()) === 2);
  check(
    'reduced motion: no running tape animation',
    await page.evaluate(
      () => !document.getAnimations().some(a => a.effect.target.classList.contains('tape-spor')),
    ),
  );
  check(
    'reduced motion: tape wraps',
    await page.evaluate(
      () => getComputedStyle(document.querySelector('.tape-liste')).flexWrap === 'wrap',
    ),
  );
  check(
    'reduced motion: 0 errors',
    troubles.length === 0 && (await violations()).length === 0,
    troubles.join('|'),
  );
  await context.close();
};

const withRatings = async browser => {
  const { context, page, troubles, violations } = await open(
    browser,
    { viewport: { width: 1440, height: 900 } },
    { hart: [8, 4.6], rondo: [6, 3.1], berta: [2, null], galst: [5, 1.0] },
  );
  await load(page);
  await page.waitForSelector('.c-folk small');
  const hartFolk = await page
    .locator('#tavle tbody tr', { hasText: 'Hart' })
    .first()
    .locator('.c-folk')
    .textContent();
  check('folket column fills from the ratings', hartFolk.trim() === '4,6 (8)', hartFolk);
  await page.locator('th[data-key="folk"] button').click();
  const first = await page.locator('#tavle tbody tr:first-child .c-sted').textContent();
  check('sort by folket puts the highest first', first === 'Hart', first);
  const up = await page.locator('#folk-handel .handel-kolonne').nth(0).textContent();
  const down = await page.locator('#folk-handel .handel-kolonne').nth(1).textContent();
  check('Folket handler op lists Hart', up.includes('Hart') && !up.includes('Berta'), up);
  check('Folket handler ned lists Rondo', down.includes('Rondo'), down);
  check('folket deals with fewer than three ratings are left out', !(up + down).includes('Berta'));
  check(
    'mocked ratings: 0 errors',
    troubles.length === 0 && (await violations()).length === 0,
    troubles.join('|'),
  );
  await context.close();
};

const inTheDark = async browser => {
  const { context, page } = await open(browser, { viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => localStorage.setItem('bmo-mode', 'dark'));
  await load(page);
  check(
    'dark mode follows the saved choice',
    await page.evaluate(() => document.documentElement.classList.contains('dark')),
  );
  await page.screenshot({ path: path.join(SHOTS, 'boersen-desk-dark.png') });
  await context.close();
};

await onBothScreens(async (browser, label, device) => {
  const { context, page, troubles, violations } = await open(browser, device);
  await load(page);
  await theCurves(page, label);
  await byKeyboard(page, label);
  await theFooter(page, label);
  const broken = await violations();
  check(label + ' 0 content policy violations', broken.length === 0, broken.join(' | '));
  check(label + ' 0 page and console errors', troubles.length === 0, troubles.join(' | '));
  await fitsItsWidth(page, label, label.includes('iphone'));
  await helpCard(page, label, device);
  await context.close();
});
const computer = await chromium.launch();
await withReducedMotion(computer);
await withRatings(computer);
await inTheDark(computer);
await computer.close();
finish();
