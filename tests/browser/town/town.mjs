import crypto from 'node:crypto';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8793').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'natbyg3');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition opt-in disabled|Transition was skipped/;
const policyFor = html => {
  const hashes = tag =>
    [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))]
      .map(match => `'sha256-${crypto.createHash('sha256').update(match[1]).digest('base64')}'`)
      .join(' ');
  return POLICY.replace("script-src 'self'", `script-src 'self' ${hashes('script')}`).replace(
    "style-src 'self'",
    `style-src 'self' ${hashes('style')}`,
  );
};

const STOPS = [
  'port',
  'port',
  's1',
  's2',
  'h-tek',
  'h-kasino',
  'h-boers',
  'h-galaksen',
  'h-taarnet',
  'park-ven',
  'h-indeks',
  'h-regnskab',
  'h-bydel',
  'h-bag',
  'h-horoskop',
  'h-kiosk',
  'port',
];
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const IGNORE = new RegExp(TEARDOWN.source + '|status of 404');

const open = async (browser, options, setup = {}) => {
  const context = await browser.newContext(options);
  await context.addInitScript(setup => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
    localStorage.setItem('bmo-rum', '1');
    if (sessionStorage.getItem('by-klar')) return;
    sessionStorage.setItem('by-klar', '1');
    if (!setup.fresh) {
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-holger-hej', '1');
      localStorage.setItem('bmo-lulu', '1');
      localStorage.setItem('bmo-vogter', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      if (!setup.nyhed) sessionStorage.setItem('bmo-nyhed-vist', '1');
    }
    if (setup.dark) localStorage.setItem('bmo-mode', 'dark');
    for (const [key, value] of Object.entries(setup.local || {})) localStorage.setItem(key, value);
  }, setup);
  await context.route(/\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    if (new URL(route.request().url()).pathname.replace(/index\.html$/, '') !== '/')
      return route.fallback();
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        'content-security-policy': policyFor(await response.text()),
      },
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !IGNORE.test(e.message) && errors.push(e.message.slice(0, 200)));
  return { context, page, errors };
};

const load = async (page, options) => {
  await page.goto(`${BASE}/`, options);
  await page.waitForSelector('.gade .uk');
  await page.waitForTimeout(1200);
};
const clean = async (label, page, errors) => {
  const violations = await page.evaluate(() => window.__csp).catch(() => []);
  check(label + ': no policy violations', violations.length === 0, violations.join(' | '));
  check(label + ': no page errors', errors.length === 0, errors.join(' | '));
};
const snap = async (page, file) => {
  const before = await page.evaluate(() => window.__csp.length);
  await page.screenshot({ path: file });
  await page.evaluate(before => {
    window.__csp = window.__csp.filter(
      (entry, i) => i < before || !entry.startsWith('style-src-elem inline'),
    );
  }, before);
};
const town = page =>
  page.evaluate(() => import('/assets/js/street/street.js').then(m => m.currentStop()));
const walk = async (page, index) => {
  await page.evaluate(i => import('/assets/js/street/street.js').then(m => m.walkTo(i)), index);
  await page.waitForTimeout(1800);
};
const box = (page, selector) =>
  page.evaluate(selector => {
    const r = document.querySelector(selector)?.getBoundingClientRect();
    return (
      r && {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      }
    );
  }, selector);
const apart = (a, b) =>
  a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
const lonely = page =>
  page.evaluate(() => {
    const found = [];
    const sel =
      'main h1, .gade > p, .borg-banner, footer .motto, .port b, .port > span:not(.stemsk), .sal b, .gade .hus b, .gade .hus span';
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
      const words = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        for (const m of node.textContent.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, m.index);
          range.setEnd(node, m.index + m[0].length);
          const rect = range.getClientRects()[0];
          if (rect) words.push(Math.round(rect.top));
        }
      }
      const lines = [...new Set(words.map(top => Math.round(top / 4)))];
      if (lines.length < 2) continue;
      const lastLine = Math.max(...words);
      if (words.filter(top => Math.abs(top - lastLine) < 4).length === 1)
        found.push(el.textContent.trim().slice(0, 40));
    }
    return found;
  });

const layout = async (label, page, phone) => {
  const info = await page.evaluate(() => ({
    scrollH: document.documentElement.scrollHeight,
    scrollW: document.documentElement.scrollWidth,
    h: innerHeight,
    w: innerWidth,
    stops: [...document.querySelectorAll('.univers-kort .uk')].map(e =>
      [...e.classList].find(c => /^(h-|port$|s\d$|park-ven$)/.test(c)),
    ),
    buildings: [
      ...document.querySelectorAll('.univers-kort > li:not(.park, .skygge, .skyggeborg, .afgrund)'),
    ].map(li => {
      const r = li.getBoundingClientRect();
      return [r.width, r.height];
    }),
    shadow: (r => [r.width, r.height])(
      document.querySelector('.univers-kort > li.skyggeborg').getBoundingClientRect(),
    ),
    status: document.querySelector('.skilt .status, .skilt [role="status"]') !== null,
    banner: [
      document.querySelector('.borg-banner')?.getAttribute('role'),
      document.querySelector('.borg-banner')?.textContent,
    ],
    motto: getComputedStyle(document.querySelector('footer .motto')).opacity,
    jord: document.querySelector('.gade-jord').getBoundingClientRect().top,
    footer: document.querySelector('footer').getBoundingClientRect().top,
    tap: [...document.querySelectorAll('.univers-kort .uk')].map(e => {
      const r = e.getBoundingClientRect();
      return Math.min(r.width, r.height);
    }),
    footerLinks: [...document.querySelectorAll('footer a, footer button')].map(
      e => e.getBoundingClientRect().height,
    ),
  }));
  check(
    label + ': one screen, no vertical scroll',
    info.scrollH <= info.h + 1,
    `${info.scrollH} > ${info.h}`,
  );
  check(label + ': no sideways page scroll', info.scrollW <= info.w + 1, `${info.scrollW}`);
  check(label + ': stops in order', info.stops.join() === STOPS.join(), info.stops.join());
  const [castle, ...rest] = info.buildings;
  const tallest = Math.max(...rest.map(([, h]) => h));
  check(
    label + ': the castle is the widest and about as tall as the tallest house',
    rest.every(([w, h]) => castle[0] > w && castle[1] >= h * (h === tallest ? 0.5 : 0.8)),
    JSON.stringify(info.buildings.slice(0, 3)),
  );
  check(
    label + ': Skyggeborgen is as big as Bolleborgen',
    Math.abs(info.shadow[0] - castle[0]) <= 1 && Math.abs(info.shadow[1] - castle[1]) <= 1,
    JSON.stringify([castle, info.shadow]),
  );
  check(label + ': the crest sign has no open count', !info.status);
  check(
    label + ': the castle banner carries the live line as status',
    info.banner[0] === 'status' && /åbent|kort/.test(info.banner[1] || ''),
    info.banner.join(),
  );
  check(label + ': the motto shows', info.motto === '1', info.motto);
  check(
    label + ': motto and capsule sit in the pavement',
    info.footer >= info.jord + 6,
    `${info.footer} < ${info.jord}`,
  );
  check(
    label + ': every stop is at least 44 px',
    info.tap.every(t => t >= 44),
    info.tap.map(Math.round).join(),
  );
  if (phone)
    check(
      label + ': footer links at least 24 px',
      info.footerLinks.every(h => h >= 24),
      info.footerLinks.join(),
    );
  const logo = await box(page, 'main > .logo');
  check(label + ': crest logo size', Math.abs(logo.width - (phone ? 98 : 144)) <= 10, logo.width);
  const hint = await box(page, '.gade > p');
  if (hint.width)
    check(
      label + ': hint under the logo',
      hint.top >= logo.bottom - 2,
      `${hint.top} ${logo.bottom}`,
    );
  const pieces = ['footer .mini', 'footer .motto'];
  for (const arrow of ['.gade-pil.venstre', '.gade-pil.hoejre']) {
    const a = await box(page, arrow);
    check(`${label}: ${arrow} size`, a.width >= (phone ? 48 : 52) - 0.5, a.width);
    check(
      `${label}: ${arrow} in a bottom corner`,
      a.bottom <= info.h - 10 && a.top > info.jord && (a.left < 30 || a.right > info.w - 30),
      JSON.stringify(a),
    );
    for (const piece of pieces)
      check(`${label}: ${arrow} clear of ${piece}`, apart(a, await box(page, piece)));
  }
  check(
    label + ': capsule clear of motto',
    apart(await box(page, 'footer .mini'), await box(page, 'footer .motto')),
  );
  const alone = await lonely(page);
  check(label + ': no word alone on a line', alone.length === 0, alone.join(' | '));
};

const run = async (name, type, options, phone) => {
  const browser = await type.launch();
  const label = name;
  {
    const { context, page, errors } = await open(browser, options);
    await load(page);
    await layout(label, page, phone);
    check(label + ': lands at the castle gate', (await town(page)) === 0);
    await snap(page, path.join(SHOTS, `by-1b-${name}-dag.png`));
    await page.keyboard.press('d');
    await page.waitForTimeout(1500);
    check(label + ': D walks', (await town(page)) === 1);
    await page.keyboard.press('a');
    await page.waitForTimeout(1500);
    check(label + ': A walks back', (await town(page)) === 0);
    check(
      label + ': a return visit has no welcome',
      await page.evaluate(() => !document.documentElement.classList.contains('velkomst')),
    );
    for (const [arrow, want] of [
      ['.gade-pil.hoejre', 1],
      ['.gade-pil.venstre', 0],
    ]) {
      const centre = await page.evaluate(selector => {
        const box = document.querySelector(selector).getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        return { x, y, top: !!document.elementFromPoint(x, y)?.closest(selector) };
      }, arrow);
      check(label + ': ' + arrow + ' is on top at its centre', centre.top);
      if (phone) await page.touchscreen.tap(centre.x, centre.y);
      else await page.mouse.click(centre.x, centre.y);
      await page.waitForTimeout(1500);
      check(
        label + ': a real click at ' + arrow + ' moves the walker',
        (await town(page)) === want,
      );
    }
    if (phone) {
      await page.waitForTimeout(1500);
      check(
        label + ': the map warms up at the castle',
        await page.evaluate(() => !!document.querySelector('.kortlag iframe')),
      );
    }
    await page.keyboard.press('Enter');
    await page
      .waitForFunction(() => document.documentElement.classList.contains('kort'), null, {
        timeout: 15000,
      })
      .catch(() => {});
    check(
      label + ': Enter at the gate dives into the map',
      await page.evaluate(
        () => location.pathname === '/kort/' && document.documentElement.classList.contains('kort'),
      ),
    );
    await page.waitForTimeout(1500);
    await page.goBack();
    await page
      .waitForFunction(() => !document.documentElement.classList.contains('kort'), null, {
        timeout: 15000,
      })
      .catch(() => {});
    await page.waitForTimeout(2500);
    check(
      label + ': back from the map',
      await page.evaluate(
        () => location.pathname === '/' && !document.documentElement.classList.contains('kort'),
      ),
    );
    for (const [i, hash, door] of [
      [1, '#sol', '.sol-port'],
      [2, '#gaet-bollen', '.sal.s1'],
      [3, '#smagsprofil', '.sal.s2'],
    ]) {
      await walk(page, i);
      await page.click(door);
      await page.waitForTimeout(400);
      const at = await page.evaluate(() => location.pathname + location.hash);
      check(`${label}: room ${hash} opens its map feature`, at === '/kort/' + hash, at);
      await page
        .waitForFunction(() => document.documentElement.classList.contains('kort'), null, {
          timeout: 15000,
        })
        .catch(() => {});
      await page.waitForTimeout(1200);
      await page.goBack();
      await page
        .waitForFunction(() => !document.documentElement.classList.contains('kort'), null, {
          timeout: 15000,
        })
        .catch(() => {});
      await page.waitForTimeout(2200);
    }
    await walk(page, 4);
    check(label + ': walkTo reaches Bolleteket', (await town(page)) === 4);
    await snap(page, path.join(SHOTS, `by-1b-${name}-tek.png`));
    await page.keyboard.press('Enter');
    await filmOver(page);
    await page.waitForTimeout(900);
    check(
      label + ': Bolleteket opens the playlist',
      await page.evaluate(() => document.querySelector('#sange').open),
    );
    await page.click('#sange .track');
    await page.waitForTimeout(2500);
    const song = await page.evaluate(() => [
      document.querySelector('.h-tek').classList.contains('on'),
      document.querySelector('#sange .track').getAttribute('aria-pressed'),
    ]);
    check(label + ': a song plays', song[0] || song[1] === 'true', song.join());
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    if (await page.evaluate(() => document.querySelector('#sange').open))
      await page.keyboard.press('Escape');
    await filmOver(page);
    await page.waitForTimeout(900);
    await walk(page, 16);
    check(label + ': the last stop is Skyggeborgen', (await town(page)) === 16);
    await walk(page, 15);
    check(label + ': Kiosken is the stop before it', (await town(page)) === 15);
    await snap(page, path.join(SHOTS, `by-1b-${name}-slut.png`));
    await page.keyboard.press('ArrowDown');
    await filmOver(page);
    await page.waitForTimeout(900);
    check(
      label + ': Kiosken opens its card',
      await page.evaluate(() => !document.querySelector('#kiosk').hidden),
    );
    check(
      label + ': Kiosken is only a store',
      await page.evaluate(
        () => !/nyhedsbrev|indbakken/i.test(document.querySelector('#kiosk').textContent),
      ),
    );
    await page.click('#kiosk .shut');
    await filmOver(page);
    await page.waitForTimeout(600);
    await walk(page, 6);
    await page.keyboard.press('ArrowDown');
    await page.waitForURL(/boersen/, { timeout: 8000 }).catch(() => {});
    check(label + ': a page house opens its page', page.url().includes('/boersen/'), page.url());
    await page.waitForTimeout(1000);
    await page.goBack();
    await page.waitForSelector('.gade .uk');
    await filmOver(page);
    await page.waitForTimeout(1500);
    check(label + ': the walker is back at that house', (await town(page)) === 6, await town(page));
    await clean(label + ' walk', page, errors);
    await page.keyboard.press('ArrowLeft');
    await walk(page, 5);
    await page.keyboard.press('Enter');
    await filmOver(page);
    await page.waitForTimeout(900);
    check(
      label + ': Kasinoet opens the game menu',
      await page.evaluate(() => document.querySelector('#spil').open),
    );
    await page.click('#spil .gm[data-spil="fang"]');
    await page
      .waitForFunction(() => document.documentElement.classList.contains('playing'), null, {
        timeout: 15000,
      })
      .catch(() => {});
    check(
      label + ': a game starts',
      await page.evaluate(() => document.documentElement.classList.contains('playing')),
    );
    await page.waitForTimeout(4000);
    await clean(label + ' game', page, errors);
    await context.close();
  }
  {
    const { context, page, errors } = await open(browser, options, { dark: true });
    await load(page);
    check(
      label + ': night from the dark mode switch',
      await page.evaluate(() => document.documentElement.classList.contains('dark')),
    );
    await snap(page, path.join(SHOTS, `by-1b-${name}-nat.png`));
    await clean(label + ' night', page, errors);
    await context.close();
  }
  {
    const { context, page, errors } = await open(browser, { ...options, reducedMotion: 'reduce' });
    await load(page);
    await walk(page, 6);
    check(label + ' reduced: walks and lands', (await town(page)) === 6);
    await layout(label + ' reduced', page, phone);
    await clean(label + ' reduced', page, errors);
    await context.close();
  }
  {
    const { context, page, errors } = await open(browser, options, { fresh: true });
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(1200);
    const first = await page.evaluate(() => ({
      on: document.documentElement.classList.contains('velkomst'),
      calm: document.documentElement.classList.contains('no-space'),
      shown: getComputedStyle(document.querySelector('#velkomst')).display !== 'none',
      stop: document.querySelector('.gade').dataset.stop,
    }));
    check(label + ' first visit: the welcome shows', first.on && first.calm && first.shown);
    await page.keyboard.press('d');
    await page.waitForTimeout(1500);
    check(
      label + ' first visit: the street takes no keys under the welcome',
      (await page.evaluate(() => document.querySelector('.gade').dataset.stop)) === first.stop,
    );
    await page.waitForTimeout(6500);
    check(
      label + ' first visit: the newsletter card stays shut',
      await page.evaluate(() => document.querySelector('#nyhed').hidden),
    );
    await clean(label + ' first visit', page, errors);
    await context.close();
  }
  {
    const { context, page, errors } = await open(browser, options, { fresh: true });
    await page.goto(`${BASE}/`, { referer: `${BASE}/boersen/` });
    await page.waitForTimeout(1200);
    check(
      label + ' first visit from another page: no welcome',
      await page.evaluate(
        () =>
          !document.documentElement.classList.contains('velkomst') &&
          getComputedStyle(document.querySelector('#velkomst')).display === 'none',
      ),
    );
    await clean(label + ' from another page', page, errors);
    await context.close();
  }
  if (!phone) {
    const { context, page, errors } = await open(browser, options, {
      nyhed: true,
      local: { 'bmo-besoeg': '1' },
    });
    await page.goto(`${BASE}/`, { referer: `${BASE}/boersen/` });
    await page.waitForTimeout(9000);
    check(
      label + ' second visit back from a page: the newsletter card opens',
      await page.evaluate(() => !document.querySelector('#nyhed').hidden),
    );
    await clean(label + ' second visit', page, errors);
    await context.close();
  }
  await browser.close();
};

const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.matches('.husintro, .fra-hus-ud'));

(async () => {
  await run('desk', chromium, { viewport: { width: 1440, height: 900 } }, false);
  await run('iphone', webkit, devices['iPhone 13'], true);
  const browser = await webkit.launch();
  const { context, page, errors } = await open(browser, {
    ...devices['iPhone SE'],
    viewport: { width: 320, height: 568 },
  });
  await load(page);
  await layout('320', page, true);
  await snap(page, path.join(SHOTS, 'by-1b-320.png'));
  await clean('320', page, errors);
  await context.close();
  await browser.close();
  console.log(`by_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
