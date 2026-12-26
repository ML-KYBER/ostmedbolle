import { chromium, webkit, devices } from '../browsers.mjs';
import { installColors } from '../colors.mjs';
import { openVisitor } from '../visitor.mjs';
import {
  installGeometry,
  installMarks,
  installReport,
  installTexts,
  installVerdict,
} from './inspect.mjs';

export const SIZES = [
  ['1440x900', chromium, { viewport: { width: 1440, height: 900 } }],
  ['1280x640', chromium, { viewport: { width: 1280, height: 640 } }],
  ['iphone390', webkit, devices['iPhone 13']],
  ['iphone320', webkit, { ...devices['iPhone 13'], viewport: { width: 320, height: 568 } }],
];
const TYPE = {
  type: 'balance',
  typeNavn: 'Balancekunstneren',
  typeTekst: 'Bolle, smør og ost skal spille sammen. Ingen må stjæle showet.',
  navn: 'Kommuna Coffee x Arturel',
  slug: 'kommuna-coffee-x-arturel',
  pct: 87,
};
const MINE = {
  'petite-ile-boulangerie': { k: [6, 6, 5, 5], pris: 38, bmo: 5.8, kit: 5 },
  rondo: { k: [5, 5, 5, 4], pris: 35, bmo: 4.9, kit: 4.5 },
};
const STORED = {
  type: ['bmo-bolletype', JSON.stringify(TYPE)],
  mine: ['bmo-bedom', JSON.stringify(MINE)],
};

export const openReport = async (
  browser,
  address,
  options,
  { reduced = false, state = '' } = {},
) => {
  const device = { ...options, reducedMotion: reduced ? 'reduce' : 'no-preference' };
  const store = Object.fromEntries(
    state
      .split(' ')
      .filter(Boolean)
      .map(name => STORED[name]),
  );
  const visitor = await openVisitor(browser, address, { device, store });
  await installColors(visitor.context);
  for (const part of [installGeometry, installTexts, installMarks, installVerdict, installReport])
    await visitor.context.addInitScript(part);
  await visitor.page.goto(`${address}/regnskab/`);
  await visitor.page.waitForSelector('.slide.aktiv');
  await visitor.page.waitForTimeout(600);
  return visitor;
};

export const inspect = page => page.evaluate(() => window.__inspectSlide());

export const settle = page =>
  page.evaluate(async () => {
    const t0 = performance.now();
    await new Promise(r => setTimeout(r, 300));
    while (performance.now() - t0 < 6000) {
      const busy = document
        .getAnimations()
        .filter(
          a => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity,
        );
      if (!busy.length) break;
      await new Promise(r => setTimeout(r, 120));
    }
    await new Promise(r => setTimeout(r, 1700 - Math.min(1700, performance.now() - t0)));
  });

export const active = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#slides .slide')].findIndex(s => s.classList.contains('aktiv')),
  );

export const startStory = async page => {
  await page.evaluate(() => document.querySelector('.start-knap').click());
  await page.waitForTimeout(200);
  await page.click('#pause');
};

export const walk = async (check, page, label, each) => {
  const n = await page.evaluate(() => document.querySelectorAll('#slides .slide').length);
  for (let i = 0; i < n; i++) {
    if (i === 1) await startStory(page);
    else if (i > 1) await page.keyboard.press('ArrowRight');
    await settle(page);
    const idx = await active(page);
    check(`${label} slide ${i} shows`, idx === i, `active ${idx}`);
    await each(i, await inspect(page));
  }
};
