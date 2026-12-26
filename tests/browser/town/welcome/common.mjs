import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { RESULTS } from '../../../support/paths.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openVisitor } from '../../../support/visitor.mjs';

export const BASE = await siteAddress();
export const { check, finish } = createSuite();

const SHOTS = path.join(RESULTS, 'natbyg3');
const DESKTOP = { width: 1440, height: 900 };
export const desk = { viewport: DESKTOP };

export const shoot = (page, name) =>
  page.screenshot({ caret: 'initial', path: path.join(SHOTS, `velkomst-${name}.png`) });

/** A page for somebody who has not been here; `entered` and `consent` say what is already known. */
export const open = async (browser, options = {}, setup = {}) => {
  const consent = { v: 1, valg: 'nej', tid: Date.now() };
  const visitor = await openVisitor(browser, BASE, {
    device: { ...options, reducedMotion: setup.reduced ? 'reduce' : 'no-preference' },
    first: true,
    dark: setup.dark,
    store: {
      'bmo-rum': '1',
      ...(setup.entered ? { 'bmo-by': '1' } : {}),
      ...(setup.consent ? { 'bmo-samtykke': consent } : {}),
    },
    session: { 'bmo-nyhed-vist': '1' },
  });
  const { page, troubles, violations } = visitor;
  const stat = [];
  page.on(
    'request',
    request => /\/api\/(stat|samtykke)\.php/.test(request.url()) && stat.push(request.url()),
  );
  return Object.assign(page, { errors: troubles, violations, stat });
};

export const done = async page => {
  const broken = await page.violations().catch(() => []);
  check('no csp violations', broken.length === 0, broken.join(' | '));
  check('no page errors', page.errors.length === 0, page.errors.join(' | '));
  await page.context().close();
};

const tapOrClick = (page, selector, phone) => (phone ? page.tap(selector) : page.click(selector));

export const choose = (page, id, phone) =>
  tapOrClick(page, `.dialogue-knap[data-valg=${id}]`, phone);

/** Waits for the herald's card after the gate has let the visitor in. */
export const heraldSpeaks = (page, timeout) =>
  page.waitForFunction(
    () => document.querySelector('.dialogue-navn')?.textContent === 'Herolden',
    null,
    { timeout },
  );

export const visit = async (page, hash = '/', options = {}) => {
  await page.goto(BASE + hash, options);
  await page.waitForSelector('.gade', { state: 'attached' });
  await sleep(300);
};

export const cls = (page, name) =>
  page.evaluate(name => document.documentElement.classList.contains(name), name);

export const waitCls = (page, name, on = true, timeout = 20000) =>
  page.waitForFunction(
    ([name, on]) => document.documentElement.classList.contains(name) === on,
    [name, on],
    { timeout },
  );

export const stored = (page, key) => page.evaluate(key => localStorage.getItem(key), key);

export const townShown = page =>
  page.evaluate(() => {
    const house = document.querySelector('.univers-kort > li');
    const walker = document.querySelector('.bollenaut');
    const busy = [...document.querySelectorAll('.univers-kort > li, .bollenaut')].some(
      node => node.getAnimations().length > 0,
    );
    return {
      visible: getComputedStyle(house).visibility === 'visible',
      walkerVisible: getComputedStyle(walker).opacity === '1',
      busy,
      welcome:
        Boolean(document.querySelector('#velkomst')) &&
        getComputedStyle(document.querySelector('#velkomst')).display !== 'none',
      layers: document.querySelectorAll('.velk-scene, .velk-skyer, .velk-plads').length,
    };
  });

const swipeUp = page =>
  page.evaluate(() => {
    const touch = (x, y) =>
      new Touch({ identifier: 1, target: document.body, clientX: x, clientY: y });
    const fire = (type, y) =>
      document.body.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches: type === 'touchend' ? [] : [touch(200, y)],
        }),
      );
    fire('touchstart', 500);
    fire('touchmove', 440);
    fire('touchmove', 380);
    fire('touchend', 380);
  });

export const begin = async (page, how, phone) => {
  if (how === 'wheel') await page.mouse.wheel(0, 120);
  else if (how === 'enter') await page.keyboard.press('Enter');
  else if (how === 'space') await page.keyboard.press('Space');
  else if (how === 'swipe') await swipeUp(page);
  else await tapOrClick(page, '.velkomst-vink', phone);
};

export const answer = async (page, id, phone) => {
  await page.waitForSelector('.dialogue-knap');
  await sleep(2600);
  await choose(page, id, phone);
};
