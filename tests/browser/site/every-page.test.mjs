import { chromium, firefox, webkit } from '../../support/browsers.mjs';
import { LISTS, PAGES } from '../../support/pages.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const ENGINES = { chromium, firefox, webkit };
const { ENGINE = 'chromium,firefox,webkit' } = process.env;

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true },
  computer: { viewport: { width: 1280, height: 800 } },
};

// Without WebGL the map and the 3D pages show a list, and that counts as standing too.
const eitherOf = Object.fromEntries(
  Object.entries(PAGES).map(([route, selector]) => {
    const list = LISTS[route.split('#')[0]];
    return [route, list ? `${selector}, ${list}` : selector];
  }),
);

const address = await siteAddress();
const { part, finish } = createSuite();

const visit = async (browser, engine, size, route) => {
  const check = part(`${engine} ${size} ${route}`);
  const visitor = await openVisitor(browser, address, { device: SIZES[size] });
  const { page, troubles } = visitor;
  // A 3D page can need more than half a minute on a small machine without a graphics chip.
  await page.goto(`${address}${route}`, { timeout: 60_000 });
  const shown = page.locator(eitherOf[route]).first();
  const there = await shown.waitFor({ timeout: 30_000 }).then(
    () => true,
    () => false,
  );
  check('the page stands', there, eitherOf[route]);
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
