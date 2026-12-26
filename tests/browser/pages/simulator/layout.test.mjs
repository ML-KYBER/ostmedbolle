import path from 'node:path';
import { chromium, devices } from '../../../support/browsers.mjs';
import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  STEP_IDS,
  PLAN,
  ready,
  dialogueButton,
  answer,
  doStep,
} from '../../../support/bakery/steps.mjs';
import { quietCheck, openBakery, picture, SHOTS } from '../../../support/bakery/visit.mjs';
import { smallTargets } from '../../../support/bakery/measure.mjs';
import { lonelyLastWords } from '../../../support/last-line.mjs';
import { stubGestures, waitLine } from '../../../support/bakery/baker.mjs';
import { encodeSeed } from '../../../../site/bag/bake/seed.js';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const tiny = {
  ...devices['iPhone SE'],
  viewport: { width: 320, height: 640 },
  screen: { width: 320, height: 640 },
};

const tapSuite = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, { device: contextOptions });
  await ready(page, BASE);
  await page.waitForSelector(dialogueButton('start'));
  const opening = await smallTargets(page, 'button, a, input');
  check(`${label}: opening tap targets`, opening.length === 0, opening.join(' | '));
  await page.click(dialogueButton('start'));
  await page.waitForSelector('.dialogue', { state: 'detached' });
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    const tiny = await smallTargets(
      page,
      '#panel button, #panel input, .bag-bar a, .bag-bar button',
    );
    check(`${label}: ${id} tap targets`, tiny.length === 0, tiny.join(' | '));
    await page.click('#naeste');
  }
  await context.close();
};

const flowFits = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, { device: contextOptions });
  await ready(page, BASE);
  await answer(page, 'start');
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    const fit = await page.evaluate(() => {
      const panel = document.querySelector('#panel').getBoundingClientRect();
      const next = document.querySelector('#naeste').getBoundingClientRect();
      const bar = document.querySelector('.stepper').getBoundingClientRect();
      return {
        inside: next.bottom <= panel.bottom + 1 && next.top >= panel.top,
        bar: bar.bottom <= innerHeight + 1,
      };
    });
    check(`${label}: ${id} nav inside the panel`, fit.inside && fit.bar, JSON.stringify(fit));
    await page.click('#naeste');
  }
  await context.close();
};

const openingFitSuite = async (browser, label, sizes) => {
  for (const [width, height] of sizes) {
    for (const stored of [false, true]) {
      const options = {
        viewport: { width, height },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      };
      const store = stored ? { 'bmo-bag': encodeSeed(PLAN) } : {};
      const { context, page } = await openBakery(browser, BASE, { device: options, store });
      await ready(page, BASE);
      await page.waitForSelector('.dialogue');
      await page.waitForFunction(
        () => document.querySelector('.dialogue-rest')?.textContent === '',
        null,
        { timeout: 8000 },
      );
      await page.waitForTimeout(900);
      const info = await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const card = rect('#bestilling-aaben');
        const box = rect('.dialogue');
        const tab = rect('.dialogue-navn');
        const start = rect('.dialogue-knap[data-valg="start"]');
        const top = Math.min(box.top, tab.top);
        return {
          cardBottom: card.bottom,
          cardTop: card.top,
          boxTop: top,
          startBottom: start.bottom,
          lines: ['.bestilling-titel', '.bestilling-sted', '.bestilling-tekst'].map(s => {
            const r = rect(s);
            return r.height > 0 && r.bottom <= card.bottom + 0.5;
          }),
          height: innerHeight,
        };
      });
      const tag = `${label} ${width}x${height}${stored ? ' with Bag videre' : ''}`;
      check(
        `${tag}: the order card and the typed box do not meet`,
        info.cardBottom <= info.boxTop + 0.5,
        JSON.stringify(info),
      );
      check(
        `${tag}: the card's three lines and Start are whole`,
        info.lines.every(Boolean) && info.cardTop >= 0 && info.startBottom <= info.height + 0.5,
        JSON.stringify(info),
      );
      await page.screenshot({
        path: path.join(SHOTS, `aabning-${width}${stored ? '-videre' : ''}.png`),
      });
      await quiet(page, tag);
      await context.close();
    }
  }
};

const sidewaysSuite = async (browser, label) => {
  const options = { ...devices['iPhone 13 landscape'] };
  const { context, page } = await openBakery(browser, BASE, { device: options });
  await stubGestures(context);
  await ready(page, BASE);
  await page.waitForTimeout(1600);
  await picture(page, 'sidelaens-aabning');
  await answer(page, 'start');
  const bad = [];
  for (const id of STEP_IDS) {
    await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
    await doStep(page, id, PLAN);
    await waitLine(page, null);
    const info = await page.evaluate(() => {
      const panel = document.querySelector('#panel').getBoundingClientRect();
      const next = document.querySelector('#naeste').getBoundingClientRect();
      const line = document.querySelector('#skorpe').getBoundingClientRect();
      const scene = document.querySelector('#scene').getBoundingClientRect();
      const bar = [...document.querySelectorAll('.bag-bar a, .bag-bar button')].map(n =>
        n.getBoundingClientRect(),
      );
      const hit = bar.some(
        r =>
          r.left < line.right && r.right > line.left && r.top < line.bottom && r.bottom > line.top,
      );
      return {
        nextOk: next.bottom <= panel.bottom + 1 && next.right <= panel.right + 1,
        lineIn:
          line.left >= scene.left - 1 &&
          line.right <= scene.right + 1 &&
          line.bottom <= scene.bottom + 1,
        hit,
        lines: Math.round(next.height) < 60,
      };
    });
    if (!info.nextOk || !info.lineIn || info.hit || !info.lines)
      bad.push(`${id} ${JSON.stringify(info)}`);
    if (id === 'ost') await picture(page, 'sidelaens-trin');
    await page.click('#naeste');
  }
  check(
    `${label}: sideways phone: controls, line and bar fit in every step`,
    bad.length === 0,
    bad.join(' | '),
  );
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  await page.waitForSelector(dialogueButton('videre'), { timeout: 20000 });
  await picture(page, 'sidelaens-dom');
  await quiet(page, label);
  await context.close();
};

const wrapSuite = async (browser, label, widths, height) => {
  const { context, page } = await openBakery(browser, BASE, {
    device: { viewport: { width: widths[0], height } },
  });
  await ready(page, BASE);
  await page.waitForFunction(() => document.querySelector('.dialogue-rest')?.textContent === '');
  for (const width of widths) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    const found = await lonelyLastWords(
      page,
      '.dialogue-tekst, .intro, .bestilling-tekst, .fase-titel, .knap, .chip',
    );
    check(
      `${label} ${width}: no orphan word at the opening`,
      found.length === 0,
      found.join(' | '),
    );
  }
  await page.click(dialogueButton('start'));
  await page.waitForSelector('.dialogue', { state: 'detached' });
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    for (const width of widths) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      const found = await lonelyLastWords(page, '.hint, .fase-titel, .knap, .chip');
      check(`${label} ${width}: ${id} no orphan word`, found.length === 0, found.join(' | '));
    }
    await page.click('#naeste');
  }
  await page.waitForSelector(dialogueButton('videre'), { timeout: 20000 });
  await page.waitForFunction(() => document.querySelector('.dialogue-rest')?.textContent === '');
  await page.click(dialogueButton('videre'));
  await page.waitForSelector('.sted-kort');
  for (const width of widths) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(350);
    const found = await lonelyLastWords(
      page,
      '#panel p, #panel .knap, .efter h2, .efter p, .efter .knap, .sted-navn, .fod p, .bestilling-resultat',
    );
    check(
      `${label} ${width}: no orphan word at the verdict`,
      found.length === 0,
      found.join(' | '),
    );
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`${label} ${width}: nothing wider than the screen`, overflow <= 0, String(overflow));
  }
  await context.close();
};

await onBothScreens(async (browser, label, device, engine) => {
  await tapSuite(browser, label, device);
  await flowFits(browser, label, device);
  await openingFitSuite(browser, label, [
    [393, 664],
    [320, 568],
  ]);
  if (engine === chromium) return wrapSuite(browser, label, [768, 1440], 900);
  await sidewaysSuite(browser, label);
  await wrapSuite(browser, label, [320, 393, 768, 1440], 760);
  await tapSuite(browser, `${label} 320`, tiny);
  await flowFits(browser, `${label} 320`, tiny);
});
finish();
