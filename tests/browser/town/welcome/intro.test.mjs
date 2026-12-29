import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { comesTrue } from '../../../support/comes-true.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openVisitor } from '../../../support/visitor.mjs';

const BASE = await siteAddress();
const { part, finish } = createSuite();
const DESK = { viewport: { width: 1440, height: 900 } };

/** The front page on a visit that the space intro belongs to. */
const visit = async (browser, device, reducedMotion, store) => {
  const visitor = await openVisitor(browser, BASE, {
    device: { ...device, reducedMotion },
    first: true,
    store: { 'bmo-rum': '4', ...store },
  });
  const files = [];
  visitor.page.on('request', request => files.push(new URL(request.url()).pathname));
  await visitor.page.goto(`${BASE}/`);
  await visitor.page.waitForSelector('html.by-klar', { timeout: 15_000 });
  const seen = await visitor.page.evaluate(() => ({
    inSpace: document.documentElement.classList.contains('in-space'),
    sky: document.querySelector('.space').getClientRects().length > 0,
    locked: document.querySelector('main').inert,
    counted: localStorage.getItem('bmo-rum'),
  }));
  return { ...visitor, files, seen };
};

const reduced = async (browser, device, check) => {
  for (const [name, store] of [
    ['first visit', {}],
    ['later visit', { 'bmo-by': '1' }],
  ]) {
    const { page, files, seen, troubles, violations, close } = await visit(
      browser,
      device,
      'reduce',
      store,
    );
    check(`${name}: no intro`, !seen.inSpace && !seen.sky && !seen.locked, seen);
    check(`${name}: the visit is counted all the same`, seen.counted === '5', seen.counted);
    await page.waitForSelector(name === 'first visit' ? '.velk-lag' : '.gade.spil', {
      state: 'attached',
      timeout: 15_000,
    });
    check(
      `${name}: nothing of it is fetched`,
      !files.some(file => /three|bollenaut\.(js|glb)/.test(file)),
      files.filter(file => /three|bollenaut/.test(file)),
    );
    check(`${name}: no errors`, !troubles.length, troubles);
    check(`${name}: no policy violations`, !(await violations()).length);
    await close();
  }
};

/** The quay is ready behind the clouds, and he sets off when the visitor has landed. */
const walksAfterTheLanding = async (page, check) => {
  const early = await page.evaluate(() => {
    const seen = { landed: 0, walks: 0 };
    window.order = seen;
    const note = () => {
      const now = performance.now();
      if (!document.documentElement.classList.contains('in-space')) seen.landed ||= now;
      if (document.querySelector('.bollenaut.gaar')) seen.walks ||= now;
      if (!seen.walks || !seen.landed) requestAnimationFrame(note);
    };
    note();
    return { ...seen };
  });
  check('he waits while the intro plays', !early.landed && !early.walks, early);
  const both = page.waitForFunction(() => window.order.landed && window.order.walks, null, {
    timeout: 40_000,
  });
  check('he comes after the landing', await comesTrue(both));
  const { landed, walks } = await page.evaluate(() => window.order);
  check('and at once', walks >= landed - 20 && walks - landed < 700, walks - landed);
};

const chrome = await chromium.launch();
await reduced(chrome, DESK, part('Chromium'));
// Elsewhere the drawing is done by the processor, and then nobody gets the intro.
if (process.platform === 'darwin') {
  const { seen, page, troubles, close } = await visit(chrome, DESK, 'no-preference', {});
  const check = part('Chromium with motion');
  check('the intro plays', seen.inSpace && seen.sky && seen.locked, seen);
  await page.waitForSelector('.space.ready', { timeout: 15_000 });
  await walksAfterTheLanding(page, check);
  check('no errors', !troubles.length, troubles);
  await close();
}
await chrome.close();
const safari = await webkit.launch();
await reduced(safari, devices['iPhone 13'], part('iPhone'));
await safari.close();
finish();
