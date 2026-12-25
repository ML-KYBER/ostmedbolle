import { chromium, firefox, webkit } from '../../support/browsers.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const ENGINES = { chromium, firefox, webkit };
const { ENGINE = 'chromium,firefox,webkit' } = process.env;

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true },
  computer: { viewport: { width: 1280, height: 800 } },
};

// What stands on each page once it has started. Without WebGL the map and the 3D pages show a list.
const PAGES = {
  '/': '.gade.spil .by-chip',
  '/kort/': '.klar #kort canvas, #sted.ind .liste .rad',
  '/galaksen/#juno': 'h2:text-is("Juno"):visible, #uden-webgl:not([hidden]) .fald-kort',
  '/taarnet/#juno': 'h2:text-is("Juno"):visible, #uden-webgl:not([hidden]) .fald-kort',
  '/bag/': '#spil:not([data-lage=""])',
  '/havet/': '#kajen:not([hidden])',
  '/horoskop/': 'h1',
  '/bydel/': 'table tbody tr',
  '/boersen/': 'table tbody tr',
  '/indeks/': '.sticker',
  '/regnskab/': 'h1',
  '/404.html': 'h1',
};

const address = await siteAddress();
const { part, finish } = createSuite();

const visit = async (browser, engine, size, route) => {
  const check = part(`${engine} ${size} ${route}`);
  const visitor = await openVisitor(browser, address, { device: SIZES[size] });
  const { page, troubles } = visitor;
  await page.goto(`${address}${route}`);
  const shown = page.locator(PAGES[route]).first();
  const there = await shown.waitFor({ timeout: 30_000 }).then(
    () => true,
    () => false,
  );
  check('the page stands', there, PAGES[route]);
  await page.waitForTimeout(2000);
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth,
  }));
  check('it fits the screen', scrollWidth <= innerWidth, `${scrollWidth} in ${innerWidth}`);
  check(
    'nothing breaks the content policy',
    !(await visitor.violations()).length,
    await visitor.violations(),
  );
  check('nothing is reported', !troubles.length, troubles);
  await visitor.close();
};

for (const engine of ENGINE.split(',')) {
  const browser = await ENGINES[engine].launch();
  for (const size of Object.keys(SIZES)) {
    const waiting = Object.keys(PAGES);
    const lane = async () => {
      while (waiting.length) await visit(browser, engine, size, waiting.shift());
    };
    await Promise.all([lane(), lane(), lane()]);
  }
  await browser.close();
}
finish();
