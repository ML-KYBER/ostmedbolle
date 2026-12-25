import { BASE, check, clean, open, run } from '../town/house-films-lib.mjs';

const SIZES = {
  computer: {},
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true },
};
const PAGES = {
  '/': '.gade.spil .by-chip',
  '/kort/#hart': '#sted.ind h2:text-is("Hart"):visible',
  '/galaksen/#juno': 'h2:text-is("Juno"):visible',
  '/taarnet/#juno': 'h2:text-is("Juno"):visible',
  '/bag/': '#spil:not([data-lage=""])',
  '/havet/': '#kajen:not([hidden])',
  '/horoskop/': 'h1',
  '/bydel/': '.tavle tbody tr, table tbody tr',
  '/boersen/': 'table tbody tr',
  '/indeks/': '.sticker',
  '/regnskab/': 'h1',
  '/404.html': 'h1',
};
const LISTS = {
  '/kort/': '#sted.ind .liste .rad',
  '/galaksen/': '#uden-webgl:not([hidden]) .fald-kort',
  '/taarnet/': '#uden-webgl:not([hidden]) .fald-kort',
};

const noWebGL = () => {
  const { getContext } = HTMLCanvasElement.prototype;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    return /webgl/.test(kind) ? null : getContext.call(this, kind, ...rest);
  };
};
const visible = (page, selector) =>
  page
    .locator(selector)
    .first()
    .waitFor({ timeout: 15000 })
    .then(
      () => true,
      () => false,
    );
const fits = page =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && innerWidth > 300);

const pageSuite = (path, selector, size) => async label => {
  const visit = await open('firefox computer', size);
  await visit.page.goto(BASE + path);
  check(`${label}: the page is there`, await visible(visit.page, selector), selector);
  await visit.page.waitForTimeout(1500);
  check(`${label}: no sideways scroll`, await fits(visit.page));
  await clean(label, visit);
  await visit.context.close();
};

const listSuite = (path, selector, size) => async label => {
  const visit = await open('firefox computer', size);
  await visit.context.addInitScript(noWebGL);
  await visit.page.goto(BASE + path);
  await visible(visit.page, selector);
  const rows = await visit.page.locator(selector).count();
  check(`${label}: every place is in the list`, rows > 100, rows);
  check(`${label}: no sideways scroll`, await fits(visit.page));
  await clean(label, visit);
  await visit.context.close();
};

const frameSuite = size => async label => {
  const visit = await open('firefox computer', size);
  const { page, touch } = visit;
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade.spil .by-chip', { timeout: 20000 });
  await page.waitForTimeout(1500);
  const gate = page.locator('.univers-kort .borg .uk').first();
  await (touch || size.hasTouch ? gate.tap() : gate.click());
  const frame = page.frameLocator('iframe');
  const ready = await frame
    .locator('html.klar #kort canvas')
    .waitFor({ timeout: 20000 })
    .then(
      () => true,
      () => false,
    );
  check(`${label}: the castle gate opens the map`, ready);
  await page.waitForTimeout(1500);
  await clean(label, visit);
  await visit.context.close();
};

run(
  'firefox_ui',
  Object.entries(SIZES).flatMap(([name, size]) => [
    ...Object.entries(PAGES).map(([path, selector]) => [
      `${name} ${path}`,
      pageSuite(path, selector, size),
    ]),
    ...Object.entries(LISTS).map(([path, selector]) => [
      `${name} ${path} without WebGL`,
      listSuite(path, selector, size),
    ]),
    [`${name} the map from the town`, frameSuite(size)],
  ]),
);
