import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8793').replace(/\/$/, '');
const NIGHT = '2026-12-12T21:00:00+01:00';
const DAY = '2026-12-12T11:00:00+01:00';
const PAGES = [
  '',
  'kort/',
  'bag/',
  'boersen/',
  'bydel/',
  'horoskop/',
  'indeks/',
  'taarnet/',
  'galaksen/',
  'regnskab/',
  '404.html',
];
const SAME_LOOK = ['galaksen/', 'regnskab/'];
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition opt-in disabled|Transition was skipped|Failed to load resource|net::ERR_ABORTED|AbortError/;
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const open = async (browser, options, { mode = 'light', now = NIGHT } = {}) => {
  const context = await browser.newContext(options);
  await context.addInitScript(
    ({ mode, tid }) => {
      if (!sessionStorage.getItem('tema-test')) {
        sessionStorage.setItem('tema-test', '1');
        localStorage.setItem('bmo-mode', mode);
      }
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid }));
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      window.__restored = false;
      addEventListener('pageshow', e => {
        if (e.persisted) window.__restored = true;
      });
    },
    { mode, tid: new Date(now).getTime() },
  );
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(now));
  const errors = [];
  const listen = p => {
    p.on('console', m => {
      if (m.type() === 'error' && !TEARDOWN.test(m.text())) errors.push(m.text().slice(0, 160));
    });
    p.on('pageerror', e => !TEARDOWN.test(e.message) && errors.push(e.message.slice(0, 160)));
  };
  listen(page);
  return { context, page, errors, listen };
};

const now = page =>
  page.evaluate(() => {
    const html = document.documentElement;
    const rgb = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g) || [];
    const [r, g, b, a = 1] = rgb.map(Number);
    const lum = a ? (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 : null;
    const street = document.querySelector('.gade');
    return {
      dark: html.classList.contains('dark'),
      saved: localStorage.getItem('bmo-mode'),
      meta: document.querySelector('meta[name="theme-color"]')?.content.toUpperCase() || '',
      lum: lum === null ? null : Math.round(lum * 100) / 100,
      phase: street
        ? {
            'rgb(185, 223, 248)': 'dag',
            'rgb(127, 166, 216)': 'morgen',
            'rgb(63, 61, 122)': 'aften',
            'rgb(11, 18, 48)': 'nat',
          }[getComputedStyle(street).getPropertyValue('--himmel-1').trim()] ||
          ['dag', 'morgen', 'aften', 'nat'].filter(c => street.classList.contains(c)).join() ||
          getComputedStyle(street).getPropertyValue('--himmel-1').trim()
        : null,
      logo: document.querySelector('.logo img')?.getAttribute('src') || null,
      pressed: document
        .querySelector('button.mode[aria-label="Mørk tilstand"], #tema')
        ?.getAttribute('aria-pressed'),
      restored: window.__restored,
      path: location.pathname,
      notRestored: (
        performance.getEntriesByType('navigation')[0]?.notRestoredReasons?.reasons || []
      )
        .map(r => r.reason)
        .join(),
    };
  });
const matches = (s, dark) => {
  if (s.dark !== dark) return false;
  if (dark && s.meta !== '#141B2F') return false;
  if (!dark && s.meta === '#141B2F') return false;
  if (s.phase !== null && s.phase !== (dark ? 'nat' : 'dag')) return false;
  if (s.logo && /night/.test(s.logo) !== dark) return false;
  if (s.pressed !== undefined && s.pressed !== null && s.pressed !== String(dark)) return false;
  return true;
};
const ready = async page => {
  await page.waitForFunction(() => document.readyState === 'complete', null, { timeout: 30000 });
  await page
    .waitForFunction(() => !/in-space|pre\b/.test(document.documentElement.className), null, {
      timeout: 15000,
    })
    .catch(() => {});
  await page.waitForTimeout(700);
};
const toStreet = page =>
  page.evaluate(() => {
    document.documentElement.classList.add('glider');
    scrollTo({
      top: document.querySelector('#univers').getBoundingClientRect().top + scrollY,
      behavior: 'instant',
    });
  });
const toggleHome = async page => {
  await page.evaluate(() =>
    document.querySelector('button.mode[aria-label="Mørk tilstand"]').click(),
  );
  await page.waitForTimeout(4600);
};

(async () => {
  for (const [engine, type, options] of [
    [chromium, 'desktop', { viewport: { width: 1440, height: 900 } }],
    [webkit, 'iphone', { ...devices['iPhone 13'] }],
  ]) {
    const browser = await engine.launch(
      engine === chromium
        ? { channel: 'chromium', ignoreDefaultArgs: ['--disable-back-forward-cache'] }
        : {},
    );
    const label = type;

    for (const mode of ['dark', 'light']) {
      const run = await open(browser, options, { mode });
      for (const p of PAGES) {
        await run.page.goto(`${BASE}/${p}`, { waitUntil: 'domcontentloaded' });
        const early = await now(run.page);
        await ready(run.page);
        const settled = await now(run.page);
        const want = mode === 'dark' && !SAME_LOOK.includes(p);
        const same = SAME_LOOK.includes(p);
        check(
          `${label} ${mode} saved, /${p}: ${same ? 'keeps its own look' : 'follows from the first paint'}`,
          same ? true : early.dark === want && matches(settled, want),
          JSON.stringify({ early: early.dark, settled }),
        );
        if (same)
          console.log(
            `  note ${label} ${mode} /${p}: dark class ${settled.dark}, body lum ${settled.lum}, meta ${settled.meta}`,
          );
      }
      check(`${label} ${mode} saved: no errors`, run.errors.length === 0, run.errors.join(' | '));
      await run.context.close();
    }

    for (const [clock, name] of [
      [NIGHT, 'evening'],
      [DAY, 'morning'],
    ]) {
      const run = await open(browser, options, { mode: 'light', now: clock });
      await run.page.goto(`${BASE}/`);
      await ready(run.page);
      check(
        `${label} ${name}, light mode: the street shows day`,
        (await now(run.page)).phase === 'dag',
        (await now(run.page)).phase,
      );
      await toStreet(run.page);
      await run.page.waitForTimeout(500);
      await toggleHome(run.page);
      let s = await now(run.page);
      check(
        `${label} ${name}, toggle on the street: dark everywhere on the page`,
        matches(s, true) && s.saved === 'dark',
        JSON.stringify(s),
      );
      await toggleHome(run.page);
      s = await now(run.page);
      check(
        `${label} ${name}, toggle back: light everywhere on the page`,
        matches(s, false) && s.saved === 'light',
        JSON.stringify(s),
      );
      check(`${label} ${name}: no errors`, run.errors.length === 0, run.errors.join(' | '));
      await run.context.close();
    }

    {
      const run = await open(browser, options, { mode: 'light' });
      const page = run.page;
      await page.goto(`${BASE}/`);
      await ready(page);
      await toggleHome(page);
      check(`${label} history: front page dark after the toggle`, matches(await now(page), true));
      for (const p of ['boersen/', 'indeks/', 'bag/']) {
        await page.goto(`${BASE}/${p}`);
        await ready(page);
        check(
          `${label} history: /${p} opens dark`,
          matches(await now(page), true),
          JSON.stringify(await now(page)),
        );
      }
      await page.goBack({ waitUntil: 'commit' });
      await ready(page);
      await page.goBack({ waitUntil: 'commit' });
      await ready(page);
      await page.goBack({ waitUntil: 'commit' });
      await ready(page);
      let s = await now(page);
      check(
        `${label} history: back on the front page, still dark`,
        s.path === '/' && matches(s, true),
        JSON.stringify(s),
      );
      await toggleHome(page);
      check(`${label} history: front page light again`, matches(await now(page), false));
      await page.goForward({ waitUntil: 'commit' });
      await ready(page);
      s = await now(page);
      check(
        `${label} history: forward to /boersen/ shows light`,
        s.path === '/boersen/' && matches(s, false),
        JSON.stringify(s),
      );
      await page.goForward({ waitUntil: 'commit' });
      await ready(page);
      s = await now(page);
      check(
        `${label} history: forward to /indeks/ shows light`,
        s.path === '/indeks/' && matches(s, false),
        JSON.stringify(s),
      );
      await page.goBack({ waitUntil: 'commit' });
      await ready(page);
      await page.goBack({ waitUntil: 'commit' });
      await ready(page);
      s = await now(page);
      check(
        `${label} history: back home, light`,
        s.path === '/' && matches(s, false),
        JSON.stringify(s),
      );
      console.log(
        `  note ${label}: back-forward cache restores seen: ${s.restored}, not restored because: ${s.notRestored || 'n/a'}`,
      );
      check(`${label} history: no errors`, run.errors.length === 0, run.errors.join(' | '));
      await run.context.close();
    }

    {
      const run = await open(browser, options, { mode: 'light' });
      const page = run.page;
      await page.goto(`${BASE}/kort/`);
      await ready(page);
      await page.waitForTimeout(1500);
      await page.evaluate(() => document.querySelector('#tema').click());
      await page.waitForTimeout(5200);
      let s = await now(page);
      check(
        `${label} map: its toggle turns the map dark`,
        s.dark && s.saved === 'dark' && s.meta === '#141B2F',
        JSON.stringify(s),
      );
      await page.goto(`${BASE}/`);
      await ready(page);
      s = await now(page);
      check(`${label} map: the front page then opens dark`, matches(s, true), JSON.stringify(s));
      await toggleHome(page);
      await page.goBack({ waitUntil: 'commit' });
      await ready(page);
      await page.waitForTimeout(800);
      s = await now(page);
      check(
        `${label} map: back on the map after a light toggle, the map is light`,
        s.path === '/kort/' && !s.dark && s.meta !== '#141B2F',
        JSON.stringify(s),
      );
      check(`${label} map: no errors`, run.errors.length === 0, run.errors.join(' | '));
      await run.context.close();
    }

    {
      const run = await open(browser, options, { mode: 'light' });
      const page = run.page;
      await page.goto(`${BASE}/`);
      await ready(page);
      await toStreet(page);
      await page.waitForTimeout(600);
      await page.evaluate(() =>
        document.querySelector('.gade a.sal[href="kort/#gaet-bollen"]').click(),
      );
      await page.waitForTimeout(500);
      await page.waitForFunction(
        () => document.querySelector('.kortlag iframe')?.contentDocument?.querySelector('#tema'),
        null,
        { timeout: 20000 },
      );
      await page.waitForTimeout(2500);
      const frame = page.frames().find(f => f !== page.mainFrame() && /\/kort\//.test(f.url()));
      await frame.evaluate(() => document.querySelector('#tema').click());
      await page.waitForTimeout(2000);
      let s = await now(page);
      check(
        `${label} map layer: dark in the map turns the front page dark at once`,
        s.dark && s.phase === 'nat',
        JSON.stringify(s),
      );
      await page.waitForTimeout(4600);
      await page.goBack({ waitUntil: 'commit' });
      await page.waitForTimeout(2500);
      s = await now(page);
      check(`${label} map layer: closed, the street is night`, matches(s, true), JSON.stringify(s));
      await toggleHome(page);
      const inFrame = await frame.evaluate(() => ({
        dark: document.documentElement.classList.contains('dark'),
        label: document.querySelector('#tema').getAttribute('aria-label'),
      }));
      check(
        `${label} map layer: light on the front page, the hidden map follows`,
        !inFrame.dark && inFrame.label === 'Skift til nat',
        JSON.stringify(inFrame),
      );
      check(`${label} map layer: no errors`, run.errors.length === 0, run.errors.join(' | '));
      await run.context.close();
    }

    {
      const run = await open(browser, options, { mode: 'light' });
      const home = run.page;
      await home.goto(`${BASE}/`);
      await ready(home);
      const others = [];
      for (const p of ['kort/', 'boersen/', 'taarnet/']) {
        const tab = await run.context.newPage();
        run.listen(tab);
        await tab.goto(`${BASE}/${p}`);
        await ready(tab);
        others.push([p, tab]);
      }
      await home.bringToFront();
      await toggleHome(home);
      for (const [p, tab] of others) {
        const s = await now(tab);
        check(
          `${label} second tab /${p}: follows dark`,
          s.dark && s.meta === '#141B2F',
          JSON.stringify(s),
        );
      }
      await toggleHome(home);
      for (const [p, tab] of others) {
        const s = await now(tab);
        check(
          `${label} second tab /${p}: follows light`,
          !s.dark && s.meta !== '#141B2F',
          JSON.stringify(s),
        );
      }
      check(`${label} tabs: no errors`, run.errors.length === 0, run.errors.join(' | '));
      await run.context.close();
    }

    {
      const run = await open(browser, options, { mode: 'light' });
      const page = run.page;
      await page.goto(`${BASE}/`);
      await ready(page);
      const button = 'button.mode[aria-label="Mørk tilstand"]';
      for (let i = 0; i < 4; i++) {
        await page.evaluate(b => document.querySelector(b).click(), button);
        await page.waitForTimeout(250);
      }
      await page.waitForTimeout(4800);
      let s = await now(page);
      check(
        `${label} rapid taps: the page and the saved choice agree`,
        matches(s, s.saved === 'dark'),
        JSON.stringify(s),
      );
      await page.evaluate(b => document.querySelector(b).click(), button);
      await page.waitForTimeout(900);
      await page.goto(`${BASE}/taarnet/`);
      await ready(page);
      const tower = await now(page);
      await page.goBack({ waitUntil: 'commit' });
      await ready(page);
      await page.waitForTimeout(4500);
      s = await now(page);
      check(
        `${label} leave mid-turn: the next page and the way back agree with the choice`,
        matches(tower, tower.saved === 'dark') && matches(s, s.saved === 'dark'),
        JSON.stringify([tower, s]),
      );
      check(`${label} rapid taps: no errors`, run.errors.length === 0, run.errors.join(' | '));
      await run.context.close();
    }

    {
      const run = await open(browser, options, { mode: 'light' });
      const page = run.page;
      await page.goto(`${BASE}/`);
      await ready(page);
      await page.evaluate(() =>
        document.querySelector('button.mode[aria-label="Mørk tilstand"]').click(),
      );
      await page.waitForTimeout(700);
      await page.goto(`${BASE}/kort/`);
      await ready(page);
      await page.waitForTimeout(1500);
      const mid = await now(page);
      await page.evaluate(() => document.querySelector('#tema').click());
      await page.waitForTimeout(5200);
      await page.goBack({ waitUntil: 'commit' });
      await ready(page);
      await page.waitForTimeout(4500);
      const s = await now(page);
      check(
        `${label} toggle, leave mid-turn, toggle back on the map, return: the front page follows the last choice`,
        mid.dark && s.saved === 'light' && matches(s, false),
        JSON.stringify([mid.dark, s]),
      );
      check(`${label} mid-turn return: no errors`, run.errors.length === 0, run.errors.join(' | '));
      await run.context.close();
    }

    {
      const run = await open(browser, options, { mode: 'light' });
      const page = run.page;
      for (const p of [
        '',
        'kort/',
        'bag/',
        'boersen/',
        'bydel/',
        'horoskop/',
        'indeks/',
        'taarnet/',
        '404.html',
      ]) {
        await page.goto(`${BASE}/${p}`);
        await ready(page);
        for (const mode of ['dark', 'light']) {
          await page.evaluate(mode => {
            localStorage.setItem('bmo-mode', mode);
            dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
          }, mode);
          await page.waitForTimeout(p === 'kort/' || p === '' ? 1800 : 600);
          const s = await now(page);
          check(
            `${label} restored from the back cache, /${p}: follows ${mode}`,
            matches(s, mode === 'dark'),
            JSON.stringify(s),
          );
        }
      }
      check(`${label} restore: no errors`, run.errors.length === 0, run.errors.join(' | '));
      await run.context.close();
    }

    await browser.close();
  }
  console.log(`tema_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
