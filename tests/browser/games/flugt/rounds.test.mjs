import { chromium } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { goIn, homeDone, watchGame } from '../../../support/flugt-home.mjs';
import { DESK, loadStreet, openStreet } from '../../../support/flugt-street.mjs';

const BASE = await siteAddress();
const { check, begin, finish } = createSuite();
const chrome = await chromium.launch();

const countTimers = () => {
  const live = (window.__timers = new Set());
  const set = window.setTimeout;
  const clear = window.clearTimeout;
  window.setTimeout = (fn, ms, ...rest) => {
    const run = (...args) => {
      live.delete(id);
      return typeof fn === 'function' ? fn(...args) : undefined;
    };
    const id = set(run, ms, ...rest);
    live.add(id);
    return id;
  };
  window.clearTimeout = id => {
    live.delete(id);
    clear(id);
  };
};

/** What would pile up if a round left something behind: listeners, timers and memory. */
const measure = async (page, cdp) => {
  const listeners = [];
  for (const expression of ['window', 'document', "document.querySelector('.gade')"]) {
    const { result } = await cdp.send('Runtime.evaluate', { expression });
    const found = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
    listeners.push(found.listeners.length);
  }
  const timers = await page.evaluate(() => window.__timers.size);
  await cdp.send('HeapProfiler.collectGarbage');
  const heap = await page.evaluate(() => performance.memory.usedJSHeapSize);
  return { listeners, timers, heap };
};

const oneRound = async page => {
  const inside = await goIn(page, false);
  const streetRuns = await page.evaluate(() =>
    document.querySelector('.gade').classList.contains('spil-loeb'),
  );
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.locator('.pause .quit').click();
  const back = await homeDone(page);
  await page.evaluate(() => (window.__t.log.length = 0));
  return inside && back && !streetRuns;
};

begin('ten rounds');
const { context, page, troubles, violations } = await openStreet(chrome, BASE, DESK);
await context.addInitScript(countTimers);
await loadStreet(page, BASE);
await watchGame(page, BASE);
const cdp = await context.newCDPSession(page);

// The first round builds what stays; the nine after it must not add to it.
await oneRound(page);
await page.waitForTimeout(1500);
const first = await measure(page, cdp);
let all = true;
for (let i = 0; i < 9; i++) all = (await oneRound(page)) && all;
check('every round in and out, street frame stopped in the game', all);
await page.waitForTimeout(1500);
const last = await measure(page, cdp);

check('no listener left', last.listeners.join() === first.listeners.join(), [
  first.listeners,
  last.listeners,
]);
check('no timer left', last.timers <= first.timers + 1, [first.timers, last.timers]);
check('memory steady', last.heap < first.heap * 1.25 + 2e6, [first.heap, last.heap]);
check('no page errors', troubles.length === 0, troubles);
const refused = await violations();
check('no violations', refused.length === 0, refused);
await chrome.close();
finish();
