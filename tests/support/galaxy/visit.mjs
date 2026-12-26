import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, devices, webkit } from '../browsers.mjs';
import { overlaps, rectOf } from '../geometry.mjs';
import { noWebGL } from '../no-webgl.mjs';
import { RESULTS } from '../paths.mjs';
import { DESKTOP } from '../screens.mjs';
import { openVisitor } from '../visitor.mjs';

const SHOTS = path.join(RESULTS, 'galaxy');

const GALAXY_SCREENS = [
  ['chromium desktop', chromium, DESKTOP],
  ['webkit iPhone', webkit, devices['iPhone 13']],
  ['chromium Pixel', chromium, devices['Pixel 7']],
];

export const onGalaxyScreens = async run => {
  for (const [label, engine, device] of GALAXY_SCREENS) {
    const browser = await engine.launch();
    await run(browser, label, device);
    await browser.close();
  }
};

export const isPhone = label => !label.includes('desktop');

export const picture = async (page, name) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
};

export const openGalaxy = async (browser, address, device, { noWebgl = false } = {}) => {
  const visitor = await openVisitor(browser, address, { device });
  if (noWebgl) await visitor.context.addInitScript(noWebGL);
  return { ...visitor, errors: visitor.troubles };
};

export const ready = async (page, address) => {
  await page.goto(`${address}/galaksen/`);
  await page.waitForFunction(
    () =>
      Number(document.querySelector('#galakse')?.dataset.planeter) > 0 ||
      !document.querySelector('#uden-webgl').hidden,
    null,
    { timeout: 30000 },
  );
  return Number(await page.locator('#galakse').getAttribute('data-planeter')) > 0;
};

export const selected = page => page.locator('#galakse').getAttribute('data-valgt');

export const expectedPlanets = page =>
  page.evaluate(
    async () => (await import('/kort/steder.js')).steder.filter(p => p.besog[0].bmo != null).length,
  );

export const openSearch = async page => {
  if (await page.evaluate(() => innerWidth < 700 || innerHeight <= 520)) {
    if ((await page.locator('#sog-knap').getAttribute('aria-expanded')) !== 'true')
      await page.click('#sog-knap');
    await page.waitForTimeout(250);
  }
};

export const pickHart = async page => {
  await openSearch(page);
  await page.fill('#sog-felt', 'Hart');
  await page.waitForSelector('#forslag button[data-slug="hart"]');
  await page.evaluate(() => (window.__rest = null));
  await page.click('#forslag button[data-slug="hart"]');
};

/** Waits until the camera has come to rest on the selected planet. */
export const settled = page =>
  page.waitForFunction(
    () => {
      const mark = document.querySelector('.maerke.valgt');
      if (!mark || Number(mark.style.opacity) === 0) return false;
      const box = mark.getBoundingClientRect();
      const now = [box.left + box.width / 2, box.top];
      const before = window.__rest;
      const card = document.querySelector('#sted');
      const left = card && !card.hidden ? card.getBoundingClientRect().left : 0;
      const centre = left > innerWidth / 2 ? left / 2 : innerWidth / 2;
      window.__rest = now;
      return (
        Boolean(before) &&
        Math.abs(now[0] - centre) < 30 &&
        Math.hypot(now[0] - before[0], now[1] - before[1]) < 1.5
      );
    },
    null,
    { timeout: 40000, polling: 500 },
  );

export const visibleLabels = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.maerke, .ring-navn')]
      .filter(node => Number(node.style.opacity) > 0.05)
      .map(node => {
        const box = node.getBoundingClientRect();
        return {
          text: node.textContent,
          left: box.left,
          right: box.right,
          top: box.top,
          bottom: box.bottom,
          selected: node.classList.contains('valgt'),
        };
      }),
  );

export const hudBoxes = async page => {
  const surfaces = [
    '#topbar .hjem',
    '#topbar h1',
    '#topbar .sog',
    '#topbar .sm',
    '#sted',
    '#forklaring',
    '.knapper',
    '.fod',
  ];
  const boxes = await Promise.all(
    surfaces.map(async sel => ({ sel, box: await rectOf(page, `${sel}:not([hidden])`) })),
  );
  return boxes
    .filter(({ box }) => box && box.width > 0 && box.height > 0)
    .map(({ sel, box }) => ({ sel, ...box }));
};

export const labelCheck = check => async (page, label, name) => {
  const labels = await visibleLabels(page);
  const boxes = await hudBoxes(page);
  const hits = [];
  for (const mark of labels)
    for (const box of boxes) if (overlaps(mark, box)) hits.push(`${mark.text} under ${box.sel}`);
  check(`${label} ${name}: no label under a surface`, hits.length === 0, hits.slice(0, 4).join());
};

export const lastLineWords = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#forklaring p > span:last-child')].map(node => {
      const text = node.firstChild;
      const words = [];
      let at = 0;
      for (const word of text.textContent.split(/(\s+)/)) {
        if (word.trim()) {
          const range = document.createRange();
          range.setStart(text, at);
          range.setEnd(text, at + word.length);
          words.push(Math.round(range.getBoundingClientRect().top));
        }
        at += word.length;
      }
      const lastTop = words[words.length - 1];
      return words.filter(top => top === lastTop).length;
    }),
  );

export const ringReport = page =>
  page.evaluate(() => {
    const rings = [...document.querySelectorAll('.ring-navn:not(.sol)')];
    const shown = rings.filter(node => Number(node.style.opacity) > 0.05);
    const faint = [...document.querySelectorAll('.maerke')].filter(
      node =>
        !node.classList.contains('valgt') &&
        Number(node.style.opacity) > 0.05 &&
        Number(node.style.opacity) < 0.55,
    );
    return {
      total: rings.length,
      shown: shown.length,
      missing: rings.filter(node => !shown.includes(node)).map(node => node.textContent),
      faint: faint.map(node => node.textContent),
    };
  });

export const loopStops = (page, ms = 20000) =>
  page.waitForFunction(() => document.querySelector('#galakse').dataset.loeb === 'nej', null, {
    timeout: ms,
    polling: 250,
  });

export const loseContext = page =>
  page.evaluate(() => {
    const canvas = document.querySelector('#laerred');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    window.__lose = gl.getExtension('WEBGL_lose_context');
    window.__lose.loseContext();
  });
