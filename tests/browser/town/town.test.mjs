import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { siteAddress } from '../../support/server.mjs';
import { currentStop, walkTo } from '../../support/street-walk.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'natbyg3');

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

const { check, finish } = createSuite();

// Somebody who has been here before and may still be shown the newsletter.
const RETURNING = {
  'bmo-by': '1',
  'bmo-holger-hej': '1',
  'bmo-lulu': '1',
  'bmo-vogter': '1',
  'bmo-samtykke': { v: 1, valg: 'nej', tid: Date.now() },
};

/** `fresh` is a first visit; `nyhed` leaves the newsletter card free to open. */
const open = async (browser, options, { fresh = false, nyhed = false, dark, local = {} } = {}) =>
  openVisitor(browser, BASE, {
    device: options,
    first: fresh || nyhed,
    dark,
    store: { 'bmo-rum': '1', ...(nyhed ? RETURNING : {}), ...local },
  });

const load = async page => {
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await page.waitForTimeout(1200);
};
const clean = async (label, { violations, troubles }) => {
  const broken = await violations().catch(() => []);
  check(label + ': no policy violations', broken.length === 0, broken.join(' | '));
  check(label + ': no page errors', troubles.length === 0, troubles.join(' | '));
};
const snap = (page, file) => page.screenshot({ path: path.join(SHOTS, file) });
const walk = async (page, index) => {
  await walkTo(page, index);
  await page.waitForTimeout(1800);
};
const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.matches('.husintro, .fra-hus-ud'));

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

const measure = page =>
  page.evaluate(() => ({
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

const theTownFits = async (label, page, info, phone) => {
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
};

const theCornersAreClear = async (label, page, info, phone) => {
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

const layout = async (label, page, phone) => {
  const info = await measure(page);
  await theTownFits(label, page, info, phone);
  await theCornersAreClear(label, page, info, phone);
};

const arriving = async ({ page }, { label, name, phone }) => {
  await layout(label, page, phone);
  check(label + ': lands at the castle gate', (await currentStop(page)) === 0);
  await snap(page, `by-1b-${name}-dag.png`);
  await page.keyboard.press('d');
  await page.waitForTimeout(1500);
  check(label + ': D walks', (await currentStop(page)) === 1);
  await page.keyboard.press('a');
  await page.waitForTimeout(1500);
  check(label + ': A walks back', (await currentStop(page)) === 0);
  check(
    label + ': a return visit has no welcome',
    await page.evaluate(() => !document.documentElement.classList.contains('velkomst')),
  );
};

const realClicks = async (page, { label, phone }) => {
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
      (await currentStop(page)) === want,
    );
  }
  if (phone) {
    await page.waitForTimeout(1500);
    check(
      label + ': the map warms up at the castle',
      await page.evaluate(() => !!document.querySelector('.kortlag iframe')),
    );
  }
};

const intoTheMapAndBack = async (page, label) => {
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
};

const theCastleRooms = async (page, label) => {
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
};

const theSongHouse = async (page, { label, name }) => {
  await walk(page, 4);
  check(label + ': walkTo reaches Bolleteket', (await currentStop(page)) === 4);
  await snap(page, `by-1b-${name}-tek.png`);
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
};

const theLastStops = async (page, { label, name }) => {
  await walk(page, 16);
  check(label + ': the last stop is Skyggeborgen', (await currentStop(page)) === 16);
  await walk(page, 15);
  check(label + ': Kiosken is the stop before it', (await currentStop(page)) === 15);
  await snap(page, `by-1b-${name}-slut.png`);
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
};

const aPageHouse = async (page, label) => {
  await walk(page, 6);
  await page.keyboard.press('ArrowDown');
  await page.waitForURL(/boersen/, { timeout: 8000 }).catch(() => {});
  check(label + ': a page house opens its page', page.url().includes('/boersen/'), page.url());
  await page.waitForTimeout(1000);
  await page.goBack();
  await page.waitForSelector('.gade .uk');
  await filmOver(page);
  await page.waitForTimeout(1500);
  check(
    label + ': the walker is back at that house',
    (await currentStop(page)) === 6,
    await currentStop(page),
  );
};

const theCasino = async (page, label) => {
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
};

const theWholeWalk = async (browser, options, view) => {
  const visit = await open(browser, options);
  const { context, page } = visit;
  const { label } = view;
  await load(page);
  await arriving(visit, view);
  await realClicks(page, view);
  await intoTheMapAndBack(page, label);
  await theCastleRooms(page, label);
  await theSongHouse(page, view);
  await theLastStops(page, view);
  await aPageHouse(page, label);
  await clean(label + ' walk', visit);
  await theCasino(page, label);
  await clean(label + ' game', visit);
  await context.close();
};

const byNight = async (browser, options, { label, name }) => {
  const visit = await open(browser, options, { dark: true });
  const { page } = visit;

  await load(page);
  check(
    label + ': night from the dark mode switch',
    await page.evaluate(() => document.documentElement.classList.contains('dark')),
  );
  await snap(page, `by-1b-${name}-nat.png`);
  await clean(label + ' night', visit);
  await visit.context.close();
};

const withReducedMotion = async (browser, options, { label, phone }) => {
  const visit = await open(browser, { ...options, reducedMotion: 'reduce' });
  const { page } = visit;

  await load(page);
  await walk(page, 6);
  check(label + ' reduced: walks and lands', (await currentStop(page)) === 6);
  await layout(label + ' reduced', page, phone);
  await clean(label + ' reduced', visit);
  await visit.context.close();
};

const theFirstVisit = async (browser, options, { label }) => {
  const visit = await open(browser, options, { fresh: true });
  const { page } = visit;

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
  await clean(label + ' first visit', visit);
  await visit.context.close();
};

const firstVisitFromAPage = async (browser, options, { label }) => {
  const visit = await open(browser, options, { fresh: true });
  const { page } = visit;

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
  await clean(label + ' from another page', visit);
  await visit.context.close();
};

const backForASecondLook = async (browser, options, { label }) => {
  const visit = await open(browser, options, {
    nyhed: true,
    local: { 'bmo-besoeg': '1' },
  });
  const { page } = visit;

  await page.goto(`${BASE}/`, { referer: `${BASE}/boersen/` });
  await page.waitForTimeout(9000);
  check(
    label + ' second visit back from a page: the newsletter card opens',
    await page.evaluate(() => !document.querySelector('#nyhed').hidden),
  );
  await clean(label + ' second visit', visit);
  await visit.context.close();
};

const run = async (name, type, options, phone) => {
  const browser = await type.launch();
  const view = { label: name, name, phone };
  await theWholeWalk(browser, options, view);
  await byNight(browser, options, view);
  await withReducedMotion(browser, options, view);
  await theFirstVisit(browser, options, view);
  await firstVisitFromAPage(browser, options, view);
  if (!phone) await backForASecondLook(browser, options, view);
  await browser.close();
};

await run('desk', chromium, { viewport: { width: 1440, height: 900 } }, false);
await run('iphone', webkit, devices['iPhone 13'], true);
const browser = await webkit.launch();
const visit = await open(browser, {
  ...devices['iPhone SE'],
  viewport: { width: 320, height: 568 },
});
const { page } = visit;
await load(page);
await layout('320', page, true);
await snap(page, 'by-1b-320.png');
await clean('320', visit);
await visit.context.close();
await browser.close();
finish();
