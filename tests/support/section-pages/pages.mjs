import { chromium, devices, webkit } from '../browsers.mjs';
import { openVisitor } from '../visitor.mjs';

export const SECTION = ['boersen', 'indeks', 'bydel', 'horoskop'];
export const SIMULATOR = 'bag';
export const PAGES = [...SECTION.slice(0, 3), SIMULATOR, ...SECTION.slice(3), 'regnskab'];
export const HOUSE = {
  boersen: 'boers',
  indeks: 'indeks',
  bydel: 'bydel',
  horoskop: 'horoskop',
};
export const SIZES = [
  ['1280x720', chromium, { viewport: { width: 1280, height: 720 } }, false],
  ['1517x784', chromium, { viewport: { width: 1517, height: 784 } }, false],
  ['1920x1080', chromium, { viewport: { width: 1920, height: 1080 } }, false],
  ['iphone13', webkit, devices['iPhone 13'], true],
  [
    'iphonese',
    webkit,
    {
      ...devices['iPhone SE'],
      viewport: { width: 320, height: 568 },
      screen: { width: 320, height: 568 },
    },
    true,
  ],
];

const notApi = text => !/\/api\//.test(text);

export const openPage = async (
  browser,
  address,
  options,
  { dark = false, reduced = false } = {},
) => {
  const device = { ...options, reducedMotion: reduced ? 'reduce' : 'no-preference' };
  const visitor = await openVisitor(browser, address, { device, dark });
  return { ...visitor, errors: () => visitor.troubles.filter(notApi) };
};

const READY = {
  boersen: '.raekke',
  indeks: '#tjek-graf svg',
  bydel: '.tavle .raekke, .tavle tbody tr',
  bag: '#spil[data-lage]:not([data-lage=""])',
  horoskop: '.tegn-knap',
  regnskab: '.slide.aktiv',
};

export const loadPage = async (browser, address, options, name, settings) => {
  const visitor = await openPage(browser, address, options, settings);
  await visitor.page.goto(`${address}/${name}/`);
  await visitor.page.waitForSelector(READY[name], { timeout: 20000 });
  await visitor.page.waitForTimeout(1300);
  return visitor;
};
