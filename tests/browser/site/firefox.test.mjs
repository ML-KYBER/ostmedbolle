import { firefox } from '../../support/browsers.mjs';
import { comesTrue } from '../../support/comes-true.mjs';
import { LISTS, PAGES } from '../../support/pages.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';
import { noWebGL } from '../../support/no-webgl.mjs';

const ONLY = process.argv.slice(3);
const LANES = Number(process.env.LANES || 4);
const SIZES = {
  computer: { viewport: { width: 1440, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true },
};
// On the map Firefox opens the card of one place, so there is a text to wait for.
const ROUTES = Object.entries(PAGES).map(([route, selector]) =>
  route === '/kort/' ? ['/kort/#hart', '#sted.ind h2:text-is("Hart"):visible'] : [route, selector],
);

const address = await siteAddress();
const { check, finish } = createSuite();
const browser = await firefox.launch();

const open = size => openVisitor(browser, address, { device: size, store: { 'bmo-herold': '1' } });

const appears = locator => comesTrue(locator.waitFor({ timeout: 15_000 }));

const fits = page =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && innerWidth > 300);

const clean = async (label, visitor) => {
  const violations = await visitor.violations().catch(() => ['no answer']);
  check(`${label}: no policy violations`, !violations.length, violations);
  check(`${label}: no errors`, !visitor.troubles.length, visitor.troubles);
  await visitor.close();
};

const pageStands = (route, selector, size) => async label => {
  const visitor = await open(size);
  await visitor.page.goto(address + route);
  check(
    `${label}: the page is there`,
    await appears(visitor.page.locator(selector).first()),
    selector,
  );
  await visitor.page.waitForTimeout(1500);
  check(`${label}: no sideways scroll`, await fits(visitor.page));
  await clean(label, visitor);
};

const listInstead = (route, selector, size) => async label => {
  const visitor = await open(size);
  await visitor.context.addInitScript(noWebGL);
  await visitor.page.goto(address + route);
  await appears(visitor.page.locator(selector).first());
  const rows = await visitor.page.locator(selector).count();
  check(`${label}: every place is in the list`, rows > 100, rows);
  check(`${label}: no sideways scroll`, await fits(visitor.page));
  await clean(label, visitor);
};

const mapFromTheTown = size => async label => {
  const visitor = await open(size);
  const { page } = visitor;
  await page.goto(`${address}/`);
  await page.waitForSelector('.gade.spil .by-chip', { timeout: 20_000 });
  await page.waitForTimeout(1500);
  const gate = page.locator('.univers-kort .borg .uk').first();
  await (size.hasTouch ? gate.tap() : gate.click());
  const map = page.frameLocator('iframe').locator('html.klar #kort canvas');
  check(
    `${label}: the castle gate opens the map`,
    await comesTrue(map.waitFor({ timeout: 20_000 })),
  );
  await page.waitForTimeout(1500);
  await clean(label, visitor);
};

const jobs = Object.entries(SIZES)
  .flatMap(([name, size]) => [
    ...ROUTES.map(([route, selector]) => [`${name} ${route}`, pageStands(route, selector, size)]),
    ...Object.entries(LISTS).map(([route, selector]) => [
      `${name} ${route} without WebGL`,
      listInstead(route, selector, size),
    ]),
    [`${name} the map from the town`, mapFromTheTown(size)],
  ])
  .filter(([name]) => ONLY.every(word => name.includes(word)));

const tooLong = () =>
  new Promise((_, reject) => setTimeout(() => reject(new Error('stood still for 60 s')), 60_000));

const lane = async () => {
  while (jobs.length) {
    const [name, job] = jobs.shift();
    try {
      await Promise.race([job(name), tooLong()]);
    } catch (error) {
      check(`${name}: ran to the end`, false, error.message.split('\n')[0]);
    }
  }
};
await Promise.all(Array.from({ length: LANES }, lane));
await browser.close();
finish();
