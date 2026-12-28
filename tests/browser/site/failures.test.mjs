import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { comesTrue } from '../../support/comes-true.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite, wanted } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();
const { part, finish } = createSuite();
const DESK = { viewport: { width: 1440, height: 900 } };

/** An address that cannot be decoded, and what stands on the page all the same. */
const BROKEN_ADDRESSES = [
  ['/galaksen/#%', '#galakse[data-planeter]'],
  ['/kort/#%', 'html.klar'],
  ['/kort/#rute/%', '#sted.ind .rute'],
  ['/kort/#stem/%', '#sted.ind .stem'],
  ['/kort/#spoerg=%', '#sted.ind'],
  ['/taarnet/#%', 'main'],
  ['/bag/#d=%', '[data-lage]'],
];

const brokenAddress = async (browser, check) => {
  for (const [address, selector] of BROKEN_ADDRESSES) {
    const { page, troubles, close } = await openVisitor(browser, BASE, { device: DESK });
    await page.goto(BASE + address);
    check(
      `${address} opens`,
      await comesTrue(page.locator(selector).first().waitFor({ timeout: 20_000 })),
    );
    await page.waitForTimeout(1200);
    if (address.startsWith('/galaksen/'))
      check(`${address} says nothing of lost graphics`, !(await page.locator('#tabt').isVisible()));
    check(`${address} breaks nothing`, !troubles.length, troubles);
    await close();
  }
};

const PARTS = { brokenAddress };
const ENGINES = {
  chromium: [chromium, DESK],
  webkit: [webkit, devices['iPhone 13']],
};

for (const [name, [engine, device]] of Object.entries(ENGINES)) {
  const browser = await engine.launch();
  for (const [title, run] of Object.entries(PARTS))
    if (wanted(`${name} ${title}`)) await run(browser, part(`${name} ${title}`), device);
  await browser.close();
}
finish();
