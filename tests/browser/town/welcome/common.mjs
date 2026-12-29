import path from 'node:path';
import { devices } from '../../../support/browsers.mjs';
import { comesTrue } from '../../../support/comes-true.mjs';
import { RESULTS } from '../../../support/paths.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openVisitor } from '../../../support/visitor.mjs';

export const BASE = await siteAddress();
export const { part, finish } = createSuite();

export const DESK = { viewport: { width: 1440, height: 900 } };
export const PHONE = { ...devices['iPhone 13'] };
export const phoneOf = (width, height) => ({
  ...PHONE,
  viewport: { width, height },
  screen: { width, height },
});

/** Runs the cases side by side, a few at a time. */
export const sideBySide = async (cases, run) => {
  const waiting = [...cases];
  const lane = async () => {
    while (waiting.length) await run(...waiting.shift());
  };
  await Promise.all(Array.from({ length: Number(process.env.LANES) || 3 }, lane));
};

export const shoot = (page, name) =>
  page.screenshot({ caret: 'initial', path: path.join(RESULTS, 'velkomst', `${name}.png`) });

/** A page for somebody who has not been here; `entered` and `consent` say what is already known. */
export const open = async (browser, device, setup = {}) => {
  const visitor = await openVisitor(browser, BASE, {
    device: { ...device, reducedMotion: setup.reduced ? 'reduce' : 'no-preference' },
    first: true,
    dark: setup.dark,
    store: {
      'bmo-rum': '1',
      ...(setup.entered ? { 'bmo-by': '1' } : {}),
      ...(setup.consent ? { 'bmo-samtykke': { v: 1, valg: 'nej', tid: Date.now() } } : {}),
    },
    session: { 'bmo-nyhed-vist': '1' },
  });
  const { page, troubles, violations } = visitor;
  const counted = [];
  page.on('request', request => {
    if (/\/api\/(stat|samtykke)\.php/.test(request.url())) counted.push(request.url());
  });
  const [phone, calm] = [device.hasTouch, setup.reduced].map(Boolean);
  return Object.assign(page, { troubles, violations, counted, phone, calm });
};

export const visit = async (page, address = '/', options = {}) => {
  await page.goto(BASE + address, options);
  await page.waitForSelector('.gade', { state: 'attached' });
};

export const done = async (page, check) => {
  const broken = await page.violations().catch(() => []);
  check('no policy violations', broken.length === 0, broken);
  check('no page errors', page.troubles.length === 0, page.troubles);
  await page.context().close();
};

export const press = (page, selector) => page.locator(selector)[page.phone ? 'tap' : 'click']();

export const choose = (page, id) => press(page, `.dialogue-knap[data-valg=${id}]`);

/** The question is there and written to the end. */
export const asked = async page => {
  await page.waitForSelector('.dialogue-knap', { timeout: 15_000 });
  await page.waitForFunction(() => !document.querySelector('.dialogue-rest').textContent);
};

export const speaks = (page, name, timeout = 15_000) =>
  comesTrue(
    page.waitForFunction(
      name => document.querySelector('.dialogue-navn')?.textContent === name,
      name,
      { timeout },
    ),
  );

export const has = (page, name) =>
  page.evaluate(name => document.documentElement.classList.contains(name), name);

export const inTown = (page, timeout = 20_000) =>
  comesTrue(
    page.waitForFunction(() => !document.documentElement.classList.contains('velkomst'), null, {
      timeout,
    }),
  );

export const stored = (page, key) => page.evaluate(key => localStorage.getItem(key), key);

/** What is left of the way in when it is over: nothing, and the town as on any other day. */
export const townStands = page =>
  page.evaluate(() => {
    const root = document.documentElement;
    const strip = document.querySelector('.gade-strip');
    const walker = document.querySelector('.bollenaut');
    const box = walker.getBoundingClientRect();
    const door = document.querySelector('a.uk.port').getBoundingClientRect();
    const moving = [strip, walker, ...strip.querySelectorAll('.univers-kort > li')];
    const left = document.querySelectorAll('[class^="velk-"]').length;
    const spot = box.left + box.width / 2;
    return {
      right:
        !root.classList.contains('velkomst') &&
        !strip.inert &&
        left === 0 &&
        moving.every(node => !node.style.translate && !node.getAnimations().length) &&
        getComputedStyle(strip).visibility === 'visible' &&
        getComputedStyle(document.querySelector('main > .logo')).opacity === '1' &&
        Math.abs(spot - door.left - door.width / 2) < Math.max(60, spot * 0.25) &&
        localStorage.getItem('bmo-by') === '1',
      classes: root.className,
      left,
      spot,
      feet: box.bottom,
    };
  });
