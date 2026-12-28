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

const text = async (route, change) => {
  const answer = await route.fetch();
  await route.fulfill({ response: answer, body: change(await answer.text()) });
};

const missing = route => route.fulfill({ status: 404, body: '' });

const throwing = name => route =>
  text(route, body => body.replace(`function ${name}() {`, `$&\n  throw new Error('broken');`));

/** What can go wrong with one part of the front page. */
const BROKEN_PARTS = [
  ['the logo is missing', 'front/logo', missing],
  ['the logo throws', 'front/logo', throwing('setupLogo')],
  ['the title is missing', 'front/title-letters', missing],
  ['the newsletter throws', 'front/newsletter', throwing('setupNewsletter')],
  ['the drawing loop throws', 'canvas/frame-loop', throwing('startFrameLoop')],
];

const brokenPart = async (browser, check, device) => {
  for (const [name, file, answer] of BROKEN_PARTS) {
    const { context, page, troubles, close } = await openVisitor(browser, BASE, { device });
    await context.route(`**/assets/js/${file}.js`, answer);
    await page.goto(`${BASE}/`);
    check(
      `${name}: the street starts`,
      await comesTrue(page.waitForSelector('.gade.spil[data-stop]', { timeout: 20_000 })),
    );
    check(`${name}: the fault is told in the console`, troubles.length > 0);
    await page.evaluate(() => document.querySelector('.h-kasino').click());
    check(
      `${name}: the games open`,
      await comesTrue(page.waitForSelector('#spil .shut', { timeout: 8000 })),
    );
    await page.evaluate(() => document.querySelector('#spil .shut').click());
    await page.waitForTimeout(700);
    await page.evaluate(() => document.querySelector('.pol').click());
    check(
      `${name}: the privacy text opens`,
      await comesTrue(page.waitForSelector('.privat-lag .privat:visible', { timeout: 5000 })),
    );
    await close();
  }
};

const brokenIntro = async (browser, check, device) => {
  for (const [name, answer] of [
    ['missing', missing],
    ['throws', throwing('setupSpaceIntro')],
  ]) {
    const { context, page, close } = await openVisitor(browser, BASE, {
      device,
      store: { 'bmo-rum': '0' },
    });
    await context.route('**/assets/js/intro/space-intro.js', answer);
    await page.goto(`${BASE}/`);
    const starts = comesTrue(page.waitForSelector('.gade.spil', { timeout: 20_000 }));
    check(`${name}: the street starts`, await starts);
    check(`${name}: the sky is gone`, !(await page.locator('.space').isVisible()));
    await close();
  }
};

const PARTS = { brokenAddress, brokenPart, brokenIntro };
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
