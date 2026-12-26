import { chromium, firefox, webkit } from '../../support/browsers.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();
const ONLY = process.argv.slice(3);
const PAGES = {
  boers: '/boersen/',
  galaksen: '/galaksen/',
  taarnet: '/taarnet/',
  horoskop: '/horoskop/',
  indeks: '/indeks/',
  regnskab: '/regnskab/',
  bydel: '/bydel/',
  bag: '/bag/',
};
const CARDS = { tek: '#sange', kasino: '#spil', kiosk: '#kiosk' };
const HOUSES = [...Object.keys(PAGES), ...Object.keys(CARDS)];
const phone = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const PROFILES = {
  'chromium computer': { engine: 'chromium', viewport: { width: 1440, height: 900 } },
  'chromium phone': { engine: 'chromium', viewport: { width: 390, height: 844 }, ...phone },
  'webkit computer': { engine: 'webkit', viewport: { width: 1440, height: 900 } },
  'webkit phone': { engine: 'webkit', viewport: { width: 390, height: 844 }, ...phone },
  'firefox computer': { engine: 'firefox', viewport: { width: 1440, height: 900 } },
};
const GPU = ['--headless=new'];
// A film leaves the page while things are still on their way to it.
const NOISE = /ERR_ABORTED|ERR_FAILED|cancelled/;

const { check, finish } = createSuite();

const INIT = () => {
  AudioContext.prototype.resume = () => new Promise(() => {});
  const film = (window.__film = { csp: [], seen: 0, slid: false, start: null });
  document.addEventListener('securitypolicyviolation', event =>
    film.csp.push(`${event.violatedDirective} ${event.blockedURI}`),
  );
  addEventListener('DOMContentLoaded', () => {
    const { className } = document.documentElement;
    film.start = { classes: className, layer: !!document.querySelector('.hus-lag') };
  });
  addEventListener('pagereveal', event =>
    event.viewTransition?.ready.then(
      () => (film.slid = true),
      () => {},
    ),
  );
  const look = () => {
    if (document.querySelector('.hus-lag')) film.seen++;
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};

const browsers = {};
const launch = (engine, options = {}) =>
  engine === 'chromium'
    ? chromium.launch({ args: GPU, ...options })
    : { firefox, webkit }[engine].launch();
const open = async (name, extra = {}) => {
  const { engine, ...size } = PROFILES[name];
  const { delay = {}, browser, ...options } = extra;
  const own = engine === 'webkit' ? await launch(engine) : browser;
  if (!own) browsers[engine] ??= launch(engine);
  const visitor = await openVisitor(own ?? (await browsers[engine]), BASE, {
    device: { ...size, ...options },
    store: { 'bmo-herold': '1' },
  });
  const { context, page, troubles } = visitor;
  if (engine === 'webkit') context.on('close', () => own.close());
  await context.addInitScript(INIT);
  if (!browser)
    await context.route(
      url => url.origin === BASE && /^\/(?!kort).*\/$|^\/$/.test(url.pathname),
      async route => {
        const { pathname } = new URL(route.request().url());
        const response = await route.fetch();
        if (delay[pathname]) await new Promise(resolve => setTimeout(resolve, delay[pathname]));
        await route.fulfill({ response }).catch(() => {});
      },
    );
  const errors = () => troubles.filter(text => !NOISE.test(text));
  return { context, page, errors, touch: !!size.hasTouch };
};

const toHouse = async (page, house) => {
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade.spil .by-chip', { timeout: 20000 });
  await page.evaluate(async name => {
    const { walkTo } = await import('/assets/js/street/street.js');
    const links = [...document.querySelectorAll('.univers-kort .uk')];
    walkTo(
      links.findIndex(link => link.matches(name)),
      true,
    );
  }, `.h-${house}`);
  await page.waitForTimeout(1500);
};
const doorOf = (page, house) =>
  page.evaluate(name => {
    const link = document.querySelector(name);
    const box = (link.querySelector('.doerblad') ?? link).getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2];
  }, `.uk.h-${house}`);
const enter = async ({ page, touch }, house) => {
  const spot = await doorOf(page, house);
  await (touch ? page.touchscreen.tap(...spot) : page.mouse.click(...spot));
};
const started = page =>
  page
    .waitForFunction(() => document.querySelector('html.husintro .hus-lag'), null, {
      timeout: 4000,
    })
    .then(
      () => true,
      () => false,
    );
const freed = (page, timeout = 9000) =>
  page
    .waitForFunction(
      () =>
        window.__film?.start &&
        !document.querySelector('.hus-lag') &&
        !document.documentElement.matches('.husintro, .fra-dor, .fra-hus-ud'),
      null,
      { timeout, polling: 30 },
    )
    .then(
      () => true,
      () => false,
    );
const rest = page =>
  page.evaluate(() => {
    const nodes = [...document.querySelectorAll('main, footer, .gade, .bollenaut, .doerblad')];
    const odd = nodes.filter(node => {
      const style = getComputedStyle(node);
      return node.style.willChange || node.style.transformOrigin || style.opacity === '0';
    });
    return odd.map(node => `${node.tagName}.${node.className} ${node.getAttribute('style')}`);
  });
const clean = async (label, { page, errors: found }) => {
  const csp = await page.evaluate(() => window.__film.csp).catch(() => ['no answer']);
  check(`${label}: no policy violations`, csp.length === 0, csp);
  const errors = found();
  check(`${label}: no errors`, errors.length === 0, errors);
};

const tooLong = () =>
  new Promise((_, reject) => setTimeout(() => reject(new Error('stood still for 60 s')), 60000));
const run = async jobs => {
  const list = jobs.filter(([name]) => !ONLY.length || ONLY.every(word => name.includes(word)));
  const lane = async () => {
    while (list.length) {
      const [name, job] = list.shift();
      try {
        await Promise.race([job(name), tooLong()]);
      } catch (error) {
        check(`${name}: ran to the end`, false, error.message.split('\n')[0]);
      }
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.LANES || 4) }, lane));
  for (const browser of Object.values(browsers)) await (await browser).close();
  finish();
};

export {
  BASE,
  CARDS,
  GPU,
  HOUSES,
  PAGES,
  PROFILES,
  check,
  clean,
  doorOf,
  enter,
  freed,
  launch,
  open,
  rest,
  run,
  started,
  toHouse,
};
