import { devices } from '../../../support/browsers.mjs';
import { rectOf, overlaps, insideView } from '../../../support/geometry.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  openTower,
  ready,
  jump,
  toTop,
  quietCheck,
  onBothScreens,
  NIGHT,
  HAT,
} from '../../../support/tower/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const closeViewOfOne = async (page, shot, { label, mode }) => {
  await ready(page, BASE);
  const size = page.viewportSize();
  await jump(page, 30);
  await page.waitForFunction(() => window.bolletaarn.scene.zoom === 1, null, { timeout: 5000 });
  await page.waitForTimeout(500);
  const at = await page.evaluate(() => window.bolletaarn.scene.screenOf(30));
  const bun = at.scale * 0.5;
  check(
    `${label} ${mode} close view: the focused bun is at least 90 px wide`,
    bun >= 90,
    String(bun),
  );
  check(
    `${label} ${mode} close view: the bun is in the view`,
    at.visible && at.x > bun / 2 && at.x < size.width - bun / 2 && at.y > 70,
    JSON.stringify(at),
  );
  const far = await page.evaluate(() => {
    window.bolletaarn.page.closeView.hold(true);
    return window.bolletaarn.scene.screenOf(30).scale * 0.5;
  });
  check(
    `${label} ${mode} close view is clearly closer than the walk view`,
    bun > far * 1.25,
    `${bun} ${far}`,
  );
  await page.evaluate(() => window.bolletaarn.page.closeView.hold(false));
  await page.waitForFunction(() => window.bolletaarn.scene.zoom === 1, null, { timeout: 5000 });
  await page.waitForTimeout(400);
  const plate = await rectOf(page, '#plade');
  const reach = at.scale * 0.28;
  const seen = {
    left: at.x - reach,
    right: at.x + reach,
    top: at.y - reach,
    bottom: at.y + reach,
  };
  check(
    `${label} ${mode} close view: the plate stays clear of the bun`,
    plate && !overlaps(seen, plate),
    JSON.stringify({ seen, plate }),
  );
  await shot(page, `hvile-${mode}`);
  await page.evaluate(() => window.bolletaarn.walker.goTo(window.bolletaarn.layout.slotOf(30) + 1));
  await page.waitForTimeout(250);
  check(
    `${label} ${mode} close view lets go when he moves`,
    await page.evaluate(() => window.bolletaarn.scene.zoom < 1),
  );
  return bun;
};

const closeSuite = async (browser, label, options, shot) => {
  const big = Boolean(options.viewport && options.viewport.width > 700);
  const sizes = {};
  for (const night of [false, true]) {
    const mode = night ? 'nat' : 'dag';
    const { context, page } = await openTower(browser, BASE, {
      device: options,
      seeds: night ? NIGHT : {},
    });
    sizes[mode] = await closeViewOfOne(page, shot, { label, mode });
    await quiet(page, `${label} ${mode} close view`);
    await context.close();
  }
  check(
    `${label} the computer gets a clearly larger bun than a phone`,
    big ? sizes.dag >= 150 : sizes.dag >= 90,
    JSON.stringify(sizes),
  );
};

const cardSideways = async (page, shot, label) => {
  const size = page.viewportSize();
  await page.locator('#plade').click();
  await page.waitForTimeout(700);
  const parts = [
    '#sted',
    '#lyd',
    '.sm-knap',
    '#knapper .knap:not([hidden])',
    '#trin-ned',
    '#trin-op',
    '#sog-knap',
    '#luk',
  ];
  const bad = [];
  const card = await rectOf(page, '#sted');
  for (const part of parts) {
    const boxes = await page.evaluate(sel => {
      return [...document.querySelectorAll(sel)]
        .filter(node => {
          const box = node.getBoundingClientRect();
          return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== 'hidden';
        })
        .map(node => {
          const box = node.getBoundingClientRect();
          return {
            id: node.id || node.className,
            left: box.left,
            right: box.right,
            top: box.top,
            bottom: box.bottom,
          };
        });
    }, part);
    for (const box of boxes) {
      if (!insideView(box, size)) bad.push(`${part} outside ${JSON.stringify(box)}`);
      if (part !== '#sted' && part !== '#luk' && overlaps(box, card))
        bad.push(`${part} over the card`);
    }
  }
  check(
    `${label} landscape phone: the card and the buttons lie inside the view and clear of each other`,
    card && insideView(card, size) && bad.length === 0,
    JSON.stringify(card) + ' ' + bad.join(' / '),
  );
  await shot(page, 'liggende-kort');
};

const topSideways = async (page, shot, label) => {
  const size = page.viewportSize();
  await page.evaluate(() => window.bolletaarn.page.closeCard());
  await toTop(page);
  const topBad = [];
  for (const part of [
    '#kikkert',
    '#lyd',
    '#tril-ned',
    '#til-toppen',
    '#rundtur',
    '#forklaring-knap',
  ]) {
    const box = await rectOf(page, part);
    if (!insideView(box, size)) topBad.push(`${part} ${JSON.stringify(box)}`);
  }
  check(
    `${label} landscape phone: the top buttons lie inside the view`,
    topBad.length === 0,
    topBad.join(' / '),
  );
  await shot(page, 'liggende-toppen');
};

const landscapeSuite = async (browser, label, options, shot) => {
  const land = label.includes('webkit')
    ? { ...devices['iPhone 13 landscape'], viewport: { width: 844, height: 390 } }
    : { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
  const { context, page } = await openTower(browser, BASE, { device: land, seeds: HAT });
  await ready(page, BASE);
  await jump(page, 30);
  await page.waitForFunction(() => window.bolletaarn.scene.zoom === 1, null, { timeout: 5000 });
  await page.waitForTimeout(500);
  await shot(page, 'liggende-hvile');
  await cardSideways(page, shot, label);
  await topSideways(page, shot, label);
  await quiet(page, `${label} landscape`);
  await context.close();
};

await onBothScreens(async (browser, label, options, shot) => {
  await closeSuite(browser, label, options, shot);
  await landscapeSuite(browser, label, options, shot);
});
finish();
