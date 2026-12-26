import { chromium } from '../../../support/browsers.mjs';
import { openIndex, settled } from '../../../support/price-index/page.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';

const BASE = await siteAddress();
const WIDTHS = [
  [320, 640],
  [390, 844],
  [768, 1024],
  [1440, 900],
];

const { check, finish } = createSuite();

const loadOnce = async (browser, width, height, rate) => {
  const { context, page } = await openIndex(browser, BASE, { width, height });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  await page.goto(`${BASE}/indeks/`);
  const started = Date.now();
  await settled(page);
  const took = Date.now() - started;
  const late = await page.evaluate(() => {
    const { loadEventEnd } = performance.getEntriesByType('navigation')[0];
    return window.__long.filter(([start]) => start >= loadEventEnd);
  });
  await context.close();
  return { late, took };
};

const longTasks = async (browser, width, height, rate) => {
  const tag = `chromium ${width}${rate > 1 ? ' at a quarter of the speed' : ''}`;
  const tries = [];
  do tries.push(await loadOnce(browser, width, height, rate));
  while (tries.at(-1).late.length && tries.length < 5);
  const last = tries.at(-1);
  check(
    `${tag}: a load without a long task over 50 ms in 5 tries`,
    !last.late.length,
    JSON.stringify(tries.map(t => t.late)),
  );
  console.log(`${tag}: clean load ${tries.length}, intervals ready after ${last.took} ms`);
};

const browser = await chromium.launch();
for (const [width, height] of WIDTHS) await longTasks(browser, width, height, 1);
await longTasks(browser, 390, 844, 4);
await browser.close();
finish();
