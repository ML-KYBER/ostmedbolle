import { chromium, devices, webkit } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { headChecks } from '../../../support/section-pages/head-checks.mjs';
import { measure } from '../../../support/section-pages/measure.mjs';
import {
  PAGES,
  SECTION,
  SIMULATOR,
  SIZES,
  loadPage,
  openPage,
} from '../../../support/section-pages/pages.mjs';
import { comesTrue } from '../../../support/comes-true.mjs';
import { CHEESES, DISTRICTS, PRICE_LINES } from '../../../../site/horoskop/horoskop-data.js';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const { skyChecks, touches } = headChecks(check);

const smallComputer = async browser => {
  for (const mode of ['light', 'dark']) {
    for (const name of [...SECTION, SIMULATOR]) {
      const label = `1024x768 ${mode} ${name}`;
      const size = { viewport: { width: 1024, height: 768 } };
      const visitor = await loadPage(browser, BASE, size, name, { dark: mode === 'dark' });
      const { page } = visitor;
      const m = await measure(page);
      if (name !== SIMULATOR) skyChecks(label, name, m);
      if (m.house)
        check(
          label + ' house does not touch the title',
          !touches(m.h1Text, m.house),
          JSON.stringify([m.house, m.h1Text]),
        );
      check(label + ' no sideways scroll', m.sw <= m.iw + 1, `${m.sw} ${m.iw}`);
      await visitor.close();
    }
  }
};

const tallBlock = async browser => {
  const [, , options] = SIZES.find(([name]) => name === 'iphonese');
  const { context, page: first } = await openPage(browser, BASE, options);
  await first.close();
  await context.route(/\/css\/pages\/section-page\.css/, async route => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: `${await response.text()}\nmain > :not(.hero) { min-height: 12000px; }\n`,
    });
  });
  for (const name of SECTION.filter(name => name !== 'indeks')) {
    const page = await context.newPage();
    await page.goto(`${BASE}/${name}/`);
    const seen = await comesTrue(
      page.waitForFunction(
        () => {
          const first = document.querySelector('main > :not(.hero)');
          return (
            first &&
            first.getBoundingClientRect().height > 11000 &&
            getComputedStyle(first).opacity === '1'
          );
        },
        null,
        { timeout: 6000 },
      ),
    );
    check(`iphonese ${name} a very tall first block shows without scrolling`, seen);
    await page.close();
  }
  await context.close();
};

/** Every line the horoscope can show, not only today's: how far the worst one reaches past its card or the screen. */
const longestFacts = page =>
  page.evaluate(
    lists => {
      const values = document.querySelectorAll('.fakta > :not(small)');
      const past = value => {
        const range = document.createRange();
        range.selectNodeContents(value);
        const card = value.parentElement.getBoundingClientRect();
        return range.getBoundingClientRect().right - card.right;
      };
      let worst = -Infinity;
      lists.forEach((lines, row) => {
        for (const line of lines) {
          values[row].textContent = line;
          const sideways = document.documentElement.scrollWidth - innerWidth;
          worst = Math.max(worst, past(values[row]), sideways);
        }
      });
      return Math.round(worst);
    },
    [PRICE_LINES.map(line => line.replace('{n}', '70')), CHEESES, DISTRICTS],
  );

const doubleText = async browser => {
  const device = { ...devices['iPhone 13'], bypassCSP: true };
  const { context, page: first } = await openPage(browser, BASE, device);
  await first.close();
  await context.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = 'html{font-size:200% !important}';
      document.head.append(style);
    });
  });
  for (const name of [...PAGES, 'galaksen']) {
    const page = await context.newPage();
    await page.goto(`${BASE}/${name}/`, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    const result = await page.evaluate(() => {
      scrollTo(500, 0);
      const sideways = scrollX;
      const heading =
        document.querySelector('#spil .fase-titel:not([hidden])') || document.querySelector('h1');
      const range = document.createRange();
      range.selectNodeContents(heading);
      const box = range.getBoundingClientRect();
      const menu = document.querySelector('.sm-knap')?.getBoundingClientRect();
      return {
        sideways,
        headingFits: box.left >= -1 && box.right <= innerWidth + 1,
        menuReachable: !menu || (menu.left >= 0 && menu.right <= innerWidth + 1),
      };
    });
    if (name !== 'regnskab') {
      check(
        `iphone13 text 200% ${name} has no sideways scroll`,
        result.sideways === 0,
        result.sideways,
      );
      check(`iphone13 text 200% ${name} title fits`, result.headingFits);
    }
    check(`iphone13 text 200% ${name} Menu button is on screen`, result.menuReachable);
    if (name === 'horoskop') {
      const worst = await longestFacts(page);
      check(
        'iphone13 text 200% horoskop every line it can show stays in its card',
        worst <= 0,
        worst,
      );
    }
    await page.close();
  }
  await context.close();
};

const narrowWindow = await chromium.launch();
await smallComputer(narrowWindow);
await narrowWindow.close();
const phone = await webkit.launch();
await tallBlock(phone);
await doubleText(phone);
await phone.close();
finish();
