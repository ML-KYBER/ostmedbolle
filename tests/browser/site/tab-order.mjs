import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8791').replace(/\/+$/, '');
const ONLY = process.argv[3] || '';
const AT_ONCE = 3;
const MOST_STOPS = 60;
const LEAST_OPACITY = 0.3;
const WIDTHS = [320, 390, 641, 768, 1024, 1440];
const { defaultBrowserType: _, ...PHONE } = devices['iPhone 13'];
const ENGINES = {
  Chromium: {
    launch: () =>
      chromium.launch({
        args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'],
      }),
    options: { viewport: { width: 1440, height: 900 } },
    key: 'Tab',
  },
  WebKit: { launch: () => webkit.launch(), options: PHONE, key: 'Alt+Tab' },
};
const PAGES = [
  '/',
  '/kort/',
  '/kort/#hart',
  '/galaksen/',
  '/taarnet/',
  '/bag/',
  '/havet/',
  '/horoskop/',
  '/bydel/',
  '/boersen/',
  '/indeks/',
  '/regnskab/',
  '/404.html',
];
const LOADING = {
  '/kort/': '**/kort/lib/maplibre-gl.mjs',
  '/galaksen/': '**/galaksen/galaksen.js*',
  '/taarnet/': '**/taarnet/taarnet.js*',
  '/bag/': '**/bag/bag.js*',
  '/havet/': '**/havet/havet.js*',
};

let ok = 0,
  fail = 0;
const check = (name, passed, detail = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
};

const open = async (browser, options, prepare) => {
  const context = await browser.newContext({ serviceWorkers: 'block', ...options });
  await context.addInitScript(() => {
    for (const flag of ['bmo-rum', 'bmo-by', 'bmo-herold', 'bmo-holger-hej', 'bmo-vogter'])
      localStorage.setItem(flag, '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  });
  await prepare?.(context);
  return context.newPage();
};

const focused = page =>
  page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body || element === document.documentElement) return null;
    const box = element.getBoundingClientRect(),
      look = getComputedStyle(element),
      after = getComputedStyle(element, '::after');
    let opacity = 1,
      hidden = false;
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      opacity *= Number(style.opacity);
      hidden ||= style.visibility === 'hidden';
    }
    const isRinged = ({ outlineStyle, outlineWidth }) =>
      outlineStyle !== 'none' && parseFloat(outlineWidth) > 0;
    const middle = [box.left + box.width / 2, box.top + box.height / 2],
      inView =
        box.right > 4 && box.left < innerWidth - 4 && box.bottom > 4 && box.top < innerHeight - 4;
    const top = inView
      ? document.elementFromPoint(
          Math.min(Math.max(middle[0], 1), innerWidth - 2),
          Math.min(Math.max(middle[1], 1), innerHeight - 2),
        )
      : null;
    return {
      name: `${element.tagName.toLowerCase()}#${element.id}.${element.getAttribute('class') ?? ''} ${(element.getAttribute('aria-label') || element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)}`,
      box: [box.left, box.top, box.width, box.height].map(Math.round).join(),
      opacity: Math.round(opacity * 100) / 100,
      hidden,
      small: box.width < 4 || box.height < 4,
      inView,
      ringed: isRinged(look) || isRinged(after) || look.boxShadow.includes('inset'),
      framed:
        element.tabIndex < 0 ||
        Boolean(element.closest('svg')) ||
        element.matches('canvas, input:not([type="checkbox"], [type="radio"], [type="range"])'),
      covered:
        Boolean(top) &&
        !element.contains(top) &&
        !top.contains(element) &&
        !element.closest('svg') &&
        element.tagName !== 'CANVAS' &&
        !(element.labels && [...element.labels].some(label => label.contains(top))),
    };
  });

const settled = async page => {
  let now = await focused(page);
  for (let turn = 0; turn < 26 && now; turn++) {
    await page.waitForTimeout(turn < 2 ? 50 : 110);
    const next = await focused(page),
      still = next?.box === now.box && next.opacity === now.opacity,
      shown = next?.inView && next.opacity >= LEAST_OPACITY;
    if (still && (shown || turn > 20)) return next;
    now = next;
  }
  return now;
};

const faultsOf = ({ opacity, hidden, small, inView, covered, ringed, framed }) =>
  [
    opacity < LEAST_OPACITY && `opacity ${opacity}`,
    hidden && 'hidden',
    small && 'no size',
    !inView && 'outside the screen',
    covered && 'covered',
    !ringed && !framed && 'no ring',
  ].filter(Boolean);

const walk = async (page, key, most = MOST_STOPS) => {
  const seen = new Set(),
    faults = [];
  let left = 0;
  for (let press = 0; press < most; press++) {
    await page.keyboard.press(key);
    const stop = await settled(page);
    if (!stop) {
      if (++left > 1) break;
      continue;
    }
    if (seen.has(stop.name) && seen.size > 4 && left) break;
    seen.add(stop.name);
    const found = faultsOf(stop);
    if (found.length) faults.push(`${stop.name} (${found.join(', ')}) ${stop.box}`);
    if (await page.locator('.dialogue').count()) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
  }
  return { stops: seen.size, faults };
};

const pageSuite = async (browser, name, { options, key }, path) => {
  const page = await open(browser, options);
  await page.goto(BASE + path);
  await page.waitForTimeout(path === '/' ? 3500 : 2200);
  const { stops, faults } = await walk(page, key);
  check(`${name} ${path} has stops`, stops > 2, stops);
  check(
    `${name} ${path} every stop can be seen`,
    !faults.length,
    `${faults.length} of ${stops}: ${faults.slice(0, 5).join(' | ')}`,
  );
  await page.context().close();
};

const loadingSuite = async (browser, name, { options, key }, [path, glob]) => {
  const page = await open(browser, options, context => context.route(glob, () => {}));
  await page.goto(BASE + path, { waitUntil: 'commit' });
  await page.waitForTimeout(2200);
  const { stops, faults } = await walk(page, key, 24);
  check(
    `${name} ${path} while it loads every stop can be seen`,
    !faults.length,
    `${faults.length} of ${stops}: ${faults.slice(0, 5).join(' | ')}`,
  );
  await page.context().close();
};

const creditSuite = async (browser, name, { options }) => {
  const page = await open(browser, { ...options, isMobile: false });
  await page.goto(`${BASE}/kort/`);
  await page.waitForSelector('html.klar', { timeout: 20000 });
  const views = {
    list: () => page.locator('#liste').click(),
    more: () => page.locator('#merek:visible, #merek-mobil:visible').first().click(),
    card: () => page.evaluate(() => (location.hash = '#hart')),
  };
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    const faults = [];
    for (const [view, show] of Object.entries(views)) {
      await show();
      await page.waitForSelector('#sted.ind');
      await page.waitForTimeout(1000);
      const covered = await page.evaluate(() =>
        [...document.querySelectorAll('.kredit a, .kredit button')]
          .filter(element => {
            const { left, top, width, height } = element.getBoundingClientRect(),
              hit = document.elementFromPoint(left + width / 2, top + height / 2);
            return (
              getComputedStyle(element).visibility !== 'hidden' &&
              !element.contains(hit) &&
              !hit?.contains(element)
            );
          })
          .map(element => element.className || element.textContent),
      );
      if (covered.length) faults.push(`${view}: ${covered.join(', ')}`);
    }
    check(`${name} ${width} no sheet covers a credit link`, !faults.length, faults.join(' | '));
    await page.keyboard.press('Escape');
    await page.waitForSelector('#sted', { state: 'hidden' });
    check(
      `${name} ${width} the credit line is back when the sheet is gone`,
      await page.locator('.kredit .kage').isVisible(),
    );
  }
  await page.context().close();
};

(async () => {
  await Promise.all(
    Object.entries(ENGINES).map(async ([name, engine]) => {
      const browser = await engine.launch(),
        jobs = [
          ...PAGES.map(path => [path, pageSuite, path]),
          ...Object.entries(LOADING).map(entry => [`${entry[0]} loading`, loadingSuite, entry]),
          ['/kort/ credit', creditSuite],
        ].filter(([label]) => `${name} ${label}`.includes(ONLY));
      await Promise.all(
        Array.from({ length: AT_ONCE }, async () => {
          while (jobs.length) {
            const [label, suite, subject] = jobs.shift();
            await suite(browser, name, engine, subject).catch(error =>
              check(`${name} ${label} ran to the end`, false, error.message.split('\n')[0]),
            );
          }
        }),
      );
      await browser.close();
    }),
  );
  console.log(`${ok} ok, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
