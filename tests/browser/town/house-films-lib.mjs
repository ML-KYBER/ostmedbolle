import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, firefox, webkit } from '../../support/browsers.mjs';
import { SITE } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8893').replace(/\/$/, '');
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
  'chromium telefon': { engine: 'chromium', viewport: { width: 390, height: 844 }, ...phone },
  'webkit computer': { engine: 'webkit', viewport: { width: 1440, height: 900 } },
  'webkit telefon': { engine: 'webkit', viewport: { width: 390, height: 844 }, ...phone },
  'firefox computer': { engine: 'firefox', viewport: { width: 1440, height: 900 } },
};
const GPU = ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];
const NOISE =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition opt-in|Transition was skipped|ERR_ABORTED|ERR_FAILED|cancelled/;
const POLICY = fs
  .readFileSync(path.join(SITE, '.htaccess'), 'utf8')
  .match(/Content-Security-Policy "([^"]+)"/)[1]
  .replace('upgrade-insecure-requests; ', '');

const score = { ok: 0, fail: 0 };
const check = (name, passed, info = '') => {
  if (passed) score.ok++;
  else {
    score.fail++;
    console.log('FAIL', name, typeof info === 'string' ? info : JSON.stringify(info));
  }
};
const policyFor = html => {
  const hashes = tag =>
    [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))]
      .map(([, text]) => `'sha256-${crypto.createHash('sha256').update(text).digest('base64')}'`)
      .join(' ');
  return POLICY.replace('SCRIPT_HASHES', hashes('script')).replace('STYLE_HASHES', hashes('style'));
};

const INIT = () => {
  const flags = ['bmo-rum', 'bmo-by', 'bmo-holger-hej', 'bmo-herold', 'bmo-lulu', 'bmo-vogter'];
  for (const flag of flags) localStorage.setItem(flag, '1');
  localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  sessionStorage.setItem('bmo-nyhed-vist', '1');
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
  const context = await (own ?? (await browsers[engine])).newContext({ ...size, ...options });
  if (engine === 'webkit') context.on('close', () => own.close());
  await context.addInitScript(INIT);
  if (!browser)
    await context.route(
      url => url.origin === BASE && /^\/(?!kort).*\/$|^\/$/.test(url.pathname),
      async route => {
        const { pathname } = new URL(route.request().url());
        const response = await route.fetch();
        if (delay[pathname]) await new Promise(resolve => setTimeout(resolve, delay[pathname]));
        const headers = { ...response.headers() };
        headers['content-security-policy'] = policyFor(await response.text());
        await route.fulfill({ response, headers }).catch(() => {});
      },
    );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => NOISE.test(e.message) || errors.push(e.message.slice(0, 160)));
  page.on(
    'console',
    m => m.type() === 'error' && !NOISE.test(m.text()) && errors.push(m.text().slice(0, 160)),
  );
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
const clean = async (label, { page, errors }) => {
  const csp = await page.evaluate(() => window.__film.csp).catch(() => ['no answer']);
  check(`${label}: ingen brud på sikkerhedsreglerne`, csp.length === 0, csp);
  check(`${label}: ingen fejl`, errors.length === 0, errors);
};

const tooLong = () =>
  new Promise((_, reject) => setTimeout(() => reject(new Error('stod stille i 60 s')), 60000));
const run = async (suite, jobs) => {
  const list = jobs.filter(([name]) => !ONLY.length || ONLY.every(word => name.includes(word)));
  const lane = async () => {
    while (list.length) {
      const [name, job] = list.shift();
      try {
        await Promise.race([job(name), tooLong()]);
      } catch (error) {
        check(`${name}: kørte igennem`, false, error.message.split('\n')[0]);
      }
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.LANES || 4) }, lane));
  for (const browser of Object.values(browsers)) await (await browser).close();
  console.log(`${suite}: ok ${score.ok}, fail ${score.fail}`);
  process.exit(score.fail ? 1 : 0);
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
