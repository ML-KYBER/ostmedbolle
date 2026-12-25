import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS, ROOT } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8894').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'topliste');
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition opt-in disabled|Transition was skipped/;
fs.mkdirSync(SHOTS, { recursive: true });
let step = 'start';
let ok = 0;
let fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', `[${step}]`, name, info);
  }
};
const wait = (page, ms) => page.waitForTimeout(ms);
const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));

const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud', 'flugt'];
const NAMES = [
  'Kaj',
  'Oluf',
  'Bolle-Bo',
  'Mille Ost',
  'Æbleskive1',
  'Maja',
  'Ida',
  'Sofus',
  'Karl',
  'Ella',
];
const rows = (n, offset = 0) =>
  Array.from({ length: n }, (_, i) => ({
    n: NAMES[i] || `X${i}`,
    s: Math.round(2000 / (i + 1)) + offset,
  }));
const PLACE = {
  plads: [
    { n: 'Kaj', day: { rank: 14, s: 1230 }, all: { rank: 41, s: 1230 } },
    { n: 'Kajsa', day: { rank: 30, s: 900 }, all: null },
  ],
};
const KEY = 'ABCDEFGHJKLMNPQR';
const OTHER = 'RQPNMLKJHGFEDCBA';
const placeOf = body =>
  body.action === 'plads'
    ? { json: { plads: PLACE.plads.filter(entry => body.navne.includes(entry.n)) } }
    : null;
const OWN = { 'bmo-navne': JSON.stringify(['Kaj', 'Kajsa']) };
const OWN_KEY = { ...OWN, 'bmo-navnekode': KEY };

const open = async (browser, options, extra = {}) => {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(
    ({ dark, seed }) => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
      );
      localStorage.setItem('bmo-rum', '1');
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-holger-hej', '1');
      localStorage.setItem('bmo-lulu', '1');
      localStorage.setItem('bmo-vogter', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      if (dark) localStorage.setItem('bmo-mode', 'dark');
      for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
    },
    { dark: Boolean(extra.dark), seed: extra.seed || {} },
  );
  const log = { gets: [], posts: [] };
  if (extra.fixture) {
    await context.route('**/api/score.php**', route => {
      const request = route.request();
      if (request.method() === 'POST') {
        const body = JSON.parse(request.postData() || '{}');
        log.posts.push(body);
        const answer = extra.handle && extra.handle(body);
        if (answer) return route.fulfill(answer);
        if (body.action === 'slip') return route.fulfill({ json: { ok: true, navne: [] } });
        if (extra.place === 'fail') return route.fulfill({ status: 400, json: { error: 'input' } });
        return route.fulfill({ json: extra.place || PLACE });
      }
      const id = new URL(request.url()).searchParams.get('g');
      log.gets.push(id);
      if (extra.fixture === 'fail') return route.fulfill({ status: 500, body: 'no' });
      if (extra.fixture === 'abort') return route.abort();
      if (extra.fixture === 'empty') return route.fulfill({ json: { day: [], all: [] } });
      return route.fulfill({
        json: extra.fixture === 'custom' ? extra.data : { day: rows(10), all: rows(10, 5) },
      });
    });
  }
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => {
    if (
      m.type() === 'error' &&
      !TEARDOWN.test(m.text()) &&
      !/status of 5\d\d|status of 4\d\d|Failed to load resource/.test(m.text())
    )
      errors.push(`[${step}] console: ${m.text().slice(0, 300)}`);
  });
  page.on(
    'pageerror',
    e => !TEARDOWN.test(e.message) && errors.push(`[${step}] ${e.message}`.slice(0, 400)),
  );
  return { context, page, errors, log };
};

const load = async page => {
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade.spil .by-chip', { timeout: 10000 });
  await wait(page, 900);
};
const openMenu = async page => {
  await page.evaluate(() => import('/assets/js/street/street.js').then(m => m.walkTo(5)));
  await wait(page, 2200);
  await page.locator('button[data-gade="#spil"]').click();
  await filmOver(page);
  await wait(page, 1600);
};
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) });

const state = page =>
  page.evaluate(() => {
    const dialog = document.querySelector('#spil');
    const shown = el => Boolean(el?.checkVisibility());
    const active = document.activeElement;
    return {
      open: dialog.open,
      top: dialog.classList.contains('paa-top'),
      sats: dialog.classList.contains('paa-sats'),
      labelled: dialog.getAttribute('aria-labelledby'),
      listShown: shown(dialog.querySelector('.card > ol')),
      headingShown: shown(dialog.querySelector('#spil-h')),
      bankShown: shown(dialog.querySelector('.sats-bank')),
      buttonShown: shown(dialog.querySelector('.btn.topliste')),
      viewShown: shown(dialog.querySelector('.top-view')),
      focusClass: active ? active.className : '',
      focusVisible: active ? active.matches(':focus-visible') : false,
      ringInside: Boolean(dialog.querySelector(':focus-visible')),
    };
  });

const texts = (page, selector) =>
  page.locator(selector).evaluateAll(list => list.map(el => el.textContent));

const overflow = page =>
  page.evaluate(() => {
    const card = document.querySelector('#spil .card');
    const box = card.getBoundingClientRect();
    const bad = [];
    for (const el of card.querySelectorAll('.top-view *')) {
      const r = el.getBoundingClientRect();
      if (r.width && (r.left < box.left - 1 || r.right > box.right + 1)) bad.push(el.className);
    }
    return { scroll: card.scrollWidth - card.clientWidth, bad: [...new Set(bad)] };
  });

const run = async (browser, label, options, extra = {}) => {
  step = label;
  const { context, page, errors, log } = await open(browser, options, {
    fixture: true,
    dark: extra.dark,
    seed: extra.seed,
  });
  await load(page);
  await openMenu(page);
  const before = await state(page);
  check(`${label}: card opens on the game list`, before.open && !before.top && before.listShown);
  check(`${label}: Topliste button on the list`, before.buttonShown);
  const row = await page.evaluate(() => {
    const middle = e => {
      const r = e.getBoundingClientRect();
      return r.top + r.height / 2;
    };
    const button = document.querySelector('.btn.topliste');
    const r = button.getBoundingClientRect();
    const hit = dy =>
      document.elementFromPoint(r.left + r.width / 2, middle(button) + dy)?.closest('.topliste') ===
      button;
    const bank = document.querySelector('#spil .sats-bank span');
    const heading = document.querySelector('#spil-h');
    return {
      empty: document.querySelector('#spil .sats-bank').classList.contains('tom'),
      off: Math.abs(middle(button) - middle(bank)),
      under: r.top > heading.getBoundingClientRect().top,
      hit: hit(-20) && hit(20),
    };
  });
  check(
    `${label}: Topliste sits beside the cheese, under the heading`,
    row.under && (row.empty || row.off < 14),
    JSON.stringify(row),
  );
  check(`${label}: Topliste can be hit on 44 px`, row.hit, JSON.stringify(row));
  await page.locator('.topliste').click();
  await wait(page, 1200);
  const s = await state(page);
  check(
    `${label}: click opens the view`,
    s.top && s.viewShown && s.labelled === 'top-h',
    JSON.stringify(s),
  );
  check(
    `${label}: the view replaces heading, Din ost, rows and the button`,
    !s.headingShown && !s.bankShown && !s.listShown && !s.buttonShown,
    JSON.stringify(s),
  );
  check(`${label}: no ring after a click`, !s.ringInside, JSON.stringify(s));
  check(
    `${label}: heading reads Topliste`,
    (await page.locator('#top-h').textContent()) === 'Topliste',
  );
  check(`${label}: six game buttons`, (await page.locator('.top-gm').count()) === 6);
  check(
    `${label}: Fang bollen is pressed first`,
    (await page
      .locator('.top-gm')
      .evaluateAll(l => l.map(e => e.getAttribute('aria-pressed')).join())) ===
      'true,false,false,false,false,false',
  );
  check(`${label}: ten rows`, (await page.locator('.top-raekke').count()) === 10);
  const first = await texts(page, '.top-raekke:first-child span');
  check(
    `${label}: first row is rank, name, score and unit`,
    first.join('|') === '1.|Kaj|2.000 boller',
    first.join('|'),
  );
  check(`${label}: no Du line without own names`, await page.locator('.top-du').isHidden());
  check(
    `${label}: no place request without own names`,
    log.posts.length === 0,
    JSON.stringify(log.posts),
  );
  const wide = await overflow(page);
  check(
    `${label}: nothing wider than the card`,
    wide.scroll <= 0 && wide.bad.length === 0,
    JSON.stringify(wide),
  );
  await shot(page, `${label}-fang`);

  for (const id of GAMES) {
    await page.locator(`.top-gm[data-top="${id}"]`).click();
    await wait(page, 350);
    const pressed = await page.locator('.top-gm[aria-pressed="true"]').getAttribute('data-top');
    check(`${label}: ${id} gets pressed`, pressed === id);
    check(`${label}: ${id} asked the board`, log.gets.includes(id), JSON.stringify(log.gets));
    const unit = await texts(page, '.top-raekke:first-child small');
    check(
      `${label}: ${id} unit`,
      unit[0] ===
        (id === 'flugt'
          ? 'meter'
          : id === 'vende' || id === 'brud'
            ? 'point'
            : id === 'slange'
              ? 'oste'
              : id === 'ost'
                ? 'skiver'
                : 'boller'),
      unit[0],
    );
  }
  await page.locator('.top-fane[data-tab="all"]').click();
  await wait(page, 200);
  check(
    `${label}: Altid shows the all-time list`,
    (await texts(page, '.top-raekke:first-child .top-ss'))[0].startsWith('2.005'),
  );
  check(
    `${label}: the list is named by game and tab`,
    (await page.locator('.top-liste').getAttribute('aria-label')) === 'Bolleflugten, Altid',
  );
  await page.locator('.top-fane[data-tab="all"]').focus();
  await page.keyboard.press('ArrowLeft');
  check(
    `${label}: ArrowLeft goes to I dag`,
    (await page.locator('.top-fane[aria-selected="true"]').getAttribute('data-tab')) === 'day',
  );
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Home');
  check(
    `${label}: Home goes to I dag`,
    (await page.locator('.top-fane[aria-selected="true"]').getAttribute('data-tab')) === 'day',
  );
  await page.keyboard.press('End');
  check(
    `${label}: End goes to Altid`,
    (await page.locator('.top-fane[aria-selected="true"]').getAttribute('data-tab')) === 'all',
  );
  await page.locator('.top-fane[data-tab="day"]').click();

  await page.locator('.top-tilbage').click();
  await wait(page, 1000);
  const back = await state(page);
  check(
    `${label}: Tilbage returns to the game list`,
    !back.top &&
      back.listShown &&
      back.headingShown &&
      back.buttonShown &&
      back.labelled === 'spil-h',
    JSON.stringify(back),
  );
  check(`${label}: no ring after Tilbage by click`, !back.ringInside, JSON.stringify(back));
  check(
    `${label}: Din ost and Sats are back`,
    (await page.locator('#spil .sats-bank').isVisible()) &&
      (await page.locator('#spil .sats').count()) === 5,
  );
  await page.locator('.topliste').click();
  await wait(page, 900);
  check(
    `${label}: reopening keeps the game last chosen (Bolleflugten)`,
    (await page.locator('.top-gm[aria-pressed="true"]').getAttribute('data-top')) === 'flugt',
  );
  await page.keyboard.press('Escape');
  await wait(page, 900);
  const afterEsc = await state(page);
  check(
    `${label}: Esc steps back to the list, the card stays`,
    afterEsc.open && !afterEsc.top && afterEsc.listShown,
    JSON.stringify(afterEsc),
  );
  await page.keyboard.press('Escape');
  await wait(page, 1200);
  check(`${label}: a second Esc closes the card`, !(await state(page)).open);
  await openMenu(page);
  check(`${label}: a closed card drops the view`, !(await state(page)).top);
  check(`${label}: no policy violations`, (await page.evaluate(() => window.__csp)).length === 0);
  check(`${label}: no page errors`, errors.length === 0, errors.join('\n'));
  await context.close();
};

const keyboard = async (browser, label, options) => {
  step = label;
  const { context, page, errors } = await open(browser, options, { fixture: true });
  await load(page);
  await openMenu(page);
  await page.locator('.topliste').focus();
  await page.keyboard.press('Enter');
  await wait(page, 1100);
  let s = await state(page);
  check(`${label}: Enter opens the view`, s.top, JSON.stringify(s));
  check(
    `${label}: focus on the first game button with a ring`,
    s.focusClass.includes('top-gm') && s.focusVisible,
    JSON.stringify(s),
  );
  await page.locator('.top-gm[data-top="slange"]').focus();
  await page.keyboard.press('Enter');
  await wait(page, 400);
  check(
    `${label}: Enter picks a game`,
    (await page.locator('.top-gm[aria-pressed="true"]').getAttribute('data-top')) === 'slange',
  );
  await page.keyboard.press('Escape');
  await wait(page, 1000);
  s = await state(page);
  check(
    `${label}: Esc by keyboard returns focus to Topliste with a ring`,
    s.open && !s.top && s.focusClass.includes('topliste') && s.focusVisible,
    JSON.stringify(s),
  );
  await page.keyboard.press('Enter');
  await wait(page, 1000);
  await page.locator('.top-tilbage').focus();
  await page.keyboard.press('Enter');
  await wait(page, 1000);
  s = await state(page);
  check(
    `${label}: Tilbage by keyboard returns focus to Topliste with a ring`,
    !s.top && s.focusClass.includes('topliste') && s.focusVisible,
    JSON.stringify(s),
  );
  check(`${label}: no page errors`, errors.length === 0, errors.join('\n'));
  await context.close();
};

const lastPlayed = async (browser, options) => {
  step = 'last played';
  const { context, page } = await open(browser, options, { fixture: true });
  await load(page);
  await page.evaluate(async () => {
    (await import('/assets/js/core/state.js')).state.gameId = 'brud';
  });
  await openMenu(page);
  await page.locator('.topliste').click();
  await wait(page, 900);
  check(
    'last played: the view starts on the game last played',
    (await page.locator('.top-gm[aria-pressed="true"]').getAttribute('data-top')) === 'brud',
  );
  await context.close();
};

const ownPlace = async (browser, label, options) => {
  step = label;
  let r = await open(browser, options, {
    fixture: true,
    seed: OWN,
  });
  await load(r.page);
  await openMenu(r.page);
  await r.page.locator('.topliste').click();
  await wait(r.page, 1100);
  check(
    `${label}: Du line from the fixture, today`,
    (await r.page.locator('.top-du').textContent()) === 'Du: Kaj, nr. 14 i dag',
    await r.page.locator('.top-du').textContent(),
  );
  check(
    `${label}: the request carries game and own names, no key`,
    r.log.posts.length === 1 &&
      r.log.posts[0].action === 'plads' &&
      r.log.posts[0].game === 'fang' &&
      JSON.stringify(r.log.posts[0].navne) === '["Kaj","Kajsa"]' &&
      !('kode' in r.log.posts[0]),
    JSON.stringify(r.log.posts),
  );
  await r.page.locator('.top-fane[data-tab="all"]').click();
  await wait(r.page, 200);
  check(
    `${label}: Du line, all time`,
    (await r.page.locator('.top-du').textContent()) === 'Du: Kaj, nr. 41 altid',
  );
  await shot(r.page, `${label}-du`);
  check(`${label}: no page errors`, r.errors.length === 0, r.errors.join('\n'));
  await r.context.close();

  r = await open(browser, options, {
    fixture: true,
    place: { plads: [{ n: 'Kaj', day: null, all: { rank: 3, s: 5 } }] },
    seed: OWN,
  });
  await load(r.page);
  await openMenu(r.page);
  await r.page.locator('.topliste').click();
  await wait(r.page, 1100);
  check(
    `${label}: no Du line for a tab the name has no place in`,
    await r.page.locator('.top-du').isHidden(),
  );
  await r.context.close();

  r = await open(browser, options, {
    fixture: true,
    place: 'fail',
    seed: OWN,
  });
  await load(r.page);
  await openMenu(r.page);
  await r.page.locator('.topliste').click();
  await wait(r.page, 1100);
  check(
    `${label}: a refused place request shows no Du line`,
    await r.page.locator('.top-du').isHidden(),
  );
  check(`${label}: the list still shows`, (await r.page.locator('.top-raekke').count()) === 10);
  await r.context.close();

  r = await open(browser, options, { seed: OWN });
  await load(r.page);
  await openMenu(r.page);
  await r.page.locator('.topliste').click();
  await wait(r.page, 1200);
  check(
    `${label}: a server with no scores for the names gives no Du line`,
    await r.page.locator('.top-du').isHidden(),
  );
  check(
    `${label}: no scores for the names, no page errors`,
    r.errors.length === 0,
    r.errors.join('\n'),
  );
  await r.context.close();
};

const openTop = async (page, game) => {
  await load(page);
  await openMenu(page);
  await page.locator('.topliste').click();
  if (game) await page.locator(`.top-gm[data-top="${game}"]`).click();
  await wait(page, 1100);
};

const orphans = (page, selector) =>
  page.evaluate(selector => {
    const bad = [];
    for (const el of document.querySelectorAll(selector)) {
      if (!el.getClientRects().length) continue;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const words = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const match of node.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const rect = range.getBoundingClientRect();
          words.push({ top: rect.top, height: rect.height });
        }
      }
      words.sort((x, y) => x.top - y.top);
      const counts = [];
      words.forEach((word, i) => {
        if (i && word.top - words[i - 1].top <= word.height * 0.6) counts[counts.length - 1]++;
        else counts.push(1);
      });
      if (counts.length > 1 && counts[counts.length - 1] === 1) bad.push(el.textContent);
    }
    return bad;
  }, selector);

const namesBox = page =>
  page.evaluate(() => {
    const card = document.querySelector('#spil .card');
    const box = card.getBoundingClientRect();
    const high = selector =>
      [...document.querySelectorAll(selector)].map(el =>
        Math.round(el.getBoundingClientRect().height),
      );
    return {
      cardBottom: Math.round(box.bottom),
      inner: innerHeight,
      docWide: document.documentElement.scrollWidth - innerWidth,
      slips: high('.top-mine .nm-slip'),
      summary: high('.top-har summary'),
      hent: high('.top-hent'),
      field: high('.top-felt'),
    };
  });

const toBottom = page =>
  page.evaluate(() => {
    const card = document.querySelector('#spil .card');
    card.scrollTo(0, card.scrollHeight);
    return card.scrollLeft;
  });

const topOf = (page, selector) =>
  page
    .locator(selector)
    .first()
    .evaluate(el => el.getBoundingClientRect().top);

const namesLayout = async (browser, label, options, dark, shotName) => {
  step = label;
  const r = await open(browser, options, { fixture: true, seed: OWN_KEY, dark });
  await openTop(r.page);
  const rowTop = await topOf(r.page, '.top-raekke');
  check(
    `${label}: heading Dine navne`,
    (await r.page.locator('.top-navne h3').textContent()) === 'Dine navne',
  );
  check(
    `${label}: one row per own name`,
    (await texts(r.page, '.top-mit')).join('|') === 'Kaj|Kajsa' &&
      (await texts(r.page, '.top-mine .nm-slip')).join('|') === 'Slip navnet|Slip navnet',
  );
  check(
    `${label}: the name is plain text, not a button`,
    (await r.page.locator('.top-mine .nm-pick').count()) === 0,
  );
  await toBottom(r.page);
  if (shotName) await shot(r.page, shotName);
  await r.page.locator('.top-har summary').click();
  await r.page.locator('.top-mine .nm-slip').first().click();
  await wait(r.page, 400);
  await toBottom(r.page);
  const box = await namesBox(r.page);
  check(
    `${label}: buttons and fields at least 44 px high`,
    [...box.slips, ...box.summary, ...box.hent, ...box.field].every(h => h >= 43.5) &&
      box.slips.length === 2 &&
      box.hent.length === 1,
    JSON.stringify(box),
  );
  check(
    `${label}: the card stays on the screen, nothing scrolls sideways`,
    box.cardBottom <= box.inner + 1 && box.docWide <= 0 && (await toBottom(r.page)) === 0,
    JSON.stringify(box),
  );
  const inside = await r.page.evaluate(() => {
    const box = document.querySelector('#spil .card').getBoundingClientRect();
    return [...document.querySelectorAll('.top-navne *')].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width && (r.left < box.left || r.right > box.right);
    }).length;
  });
  check(`${label}: the new part stays inside the card`, inside === 0, String(inside));
  await r.page.evaluate(() => document.querySelector('#spil .card').scrollTo(0, 0));
  const wide = await overflow(r.page);
  check(
    `${label}: nothing wider than the card`,
    wide.scroll <= 0 && wide.bad.length === 0,
    JSON.stringify(wide),
  );
  const lone = await orphans(
    r.page,
    '.top-navne h3, .top-har summary, .top-har label, .top-hent, .nm-slip.sure, .top-mit',
  );
  check(`${label}: no word alone on a line`, lone.length === 0, JSON.stringify(lone));
  check(
    `${label}: no focus ring after a click`,
    await r.page.evaluate(() => !document.querySelector('.top-view :focus-visible')),
  );
  await r.page.evaluate(() => document.querySelector('#spil .card').scrollTo(0, 0));
  const same = await topOf(r.page, '.top-raekke');
  check(
    `${label}: the first screen did not move`,
    Math.abs(same - rowTop) < 1,
    `${rowTop} ${same}`,
  );
  check(`${label}: no policy violations`, (await r.page.evaluate(() => window.__csp)).length === 0);
  check(`${label}: no page errors`, r.errors.length === 0, r.errors.join('\n'));
  await r.context.close();
};

const namesFlow = async (browser, label, options) => {
  step = label;
  const bare = await open(browser, options, { fixture: true });
  await openTop(bare.page);
  const bareTop = await topOf(bare.page, '.top-raekke');
  const faneTop = await topOf(bare.page, '.top-faner');
  check(
    `${label}: no names, no heading and no list, the code box stays`,
    (await bare.page.locator('.top-navne h3').isHidden()) &&
      (await bare.page.locator('.top-mine').isHidden()) &&
      (await bare.page.locator('.top-har summary').isVisible()) &&
      (await bare.page.locator('.top-har summary').textContent()) === 'Jeg har en navnekode',
  );
  await bare.context.close();

  const r = await open(browser, options, { fixture: true, seed: OWN_KEY, handle: placeOf });
  await openTop(r.page);
  check(
    `${label}: the board and tabs sit where they sit without names`,
    Math.abs((await topOf(r.page, '.top-raekke')) - bareTop) < 1 &&
      Math.abs((await topOf(r.page, '.top-faner')) - faneTop) < 1,
  );
  const first = r.page.locator('.top-mine .nm-slip').first();
  await first.click();
  check(
    `${label}: first press asks`,
    (await first.textContent()) === 'Slet navnet og dets scores?' &&
      (await r.page.evaluate(() => !document.querySelector('.top-view :focus-visible'))),
  );
  const before = r.log.gets.length;
  await first.click();
  await r.page.locator('.top-status:not([hidden])').waitFor();
  await wait(r.page, 400);
  check(
    `${label}: released: status line, one name left`,
    (await r.page.locator('.top-status').textContent()) === 'Navnet er slettet.' &&
      (await texts(r.page, '.top-mit')).join('|') === 'Kajsa',
  );
  const slip = r.log.posts.find(body => body.action === 'slip');
  check(
    `${label}: the slip request carries the name and the key`,
    slip && slip.navn === 'Kaj' && slip.kode === KEY && slip.game === 'fang',
    JSON.stringify(slip),
  );
  check(`${label}: the boards reloaded`, r.log.gets.length > before);
  const afterPlace = r.log.posts.filter(body => body.action === 'plads').pop();
  check(
    `${label}: the Du line reloaded with the names left`,
    JSON.stringify(afterPlace.navne) === '["Kajsa"]' &&
      (await r.page.locator('.top-du').textContent()) === 'Du: Kajsa, nr. 30 i dag',
    JSON.stringify(afterPlace),
  );
  check(
    `${label}: storage keeps the other name`,
    (await r.page.evaluate(() => localStorage.getItem('bmo-navne'))) === '["Kajsa"]',
  );
  const gamesBefore = r.log.gets.length;
  await r.page.locator('.top-gm[data-top="slange"]').click();
  await wait(r.page, 400);
  check(
    `${label}: other games load fresh after a release`,
    r.log.gets.length > gamesBefore && r.log.gets.includes('slange'),
  );
  check(
    `${label}: the key went only with the slip`,
    r.log.posts.filter(body => 'kode' in body).every(body => body.action === 'slip'),
  );
  check(`${label}: no page errors`, r.errors.length === 0, r.errors.join('\n'));
  await r.context.close();

  const handle = names => body => {
    if (body.action !== 'navne') return placeOf(body);
    return body.kode === KEY
      ? { json: { navne: names } }
      : { status: 400, json: { error: 'kode' } };
  };
  for (const [names, text, rowsText] of [
    [['Kaj'], 'Du har fået 1 navn tilbage.', 'Kaj'],
    [['Kaj', 'Kajsa'], 'Du har fået 2 navne tilbage.', 'Kaj|Kajsa'],
  ]) {
    const c = await open(browser, options, { fixture: true, handle: handle(names) });
    await openTop(c.page);
    await c.page.locator('.top-har summary').click();
    const send = async value => {
      await c.page.locator('.top-felt').fill(value);
      await c.page.locator('.top-hent').click();
      await c.page.waitForFunction(() => !document.querySelector('.top-hent').disabled);
      await wait(c.page, 200);
      return c.page.locator('.top-har .top-fund').textContent();
    };
    check(`${label}: a short code is refused`, (await send('abc')) === 'Koden passer ikke.');
    check(
      `${label}: an unknown code is refused`,
      (await send('WXYZ-2345-6789-ABCD')) === 'Koden passer ikke.' &&
        (await c.page.locator('.top-mine').isHidden()),
    );
    check(`${label}: recovery says ${text}`, (await send('abcd-efgh-jklm-npqr')) === text);
    await wait(c.page, 600);
    check(
      `${label}: the names appear (${rowsText}) and the Du line reloads`,
      (await texts(c.page, '.top-mit')).join('|') === rowsText &&
        (await c.page.locator('.top-navne h3').isVisible()) &&
        (await c.page.locator('.top-du').textContent()) === 'Du: Kaj, nr. 14 i dag',
    );
    const place = c.log.posts.filter(body => body.action === 'plads').pop();
    check(
      `${label}: the Du request holds the names and no key`,
      place && place.navne.join('|') === rowsText && !('kode' in place),
      JSON.stringify(place),
    );
    check(
      `${label}: the key went only with the recovery`,
      c.log.posts.filter(body => 'kode' in body).every(body => body.action === 'navne'),
    );
    check(`${label}: recovery, no page errors`, c.errors.length === 0, c.errors.join('\n'));
    await c.context.close();
  }
};

const namesKept = async (browser, label, options) => {
  step = label;
  for (const [answer, text, rowsText, kept] of [
    [
      { json: { navne: ['Oluf', 'Kaj', 'Kajsa'] } },
      'Du har fået 1 navn tilbage.',
      'Oluf|Kaj|Kajsa',
      OTHER,
    ],
    [
      { status: 400, json: { error: 'graense' } },
      'Du kan højst have tre navne. Slip et navn først.',
      'Kaj|Kajsa',
      KEY,
    ],
  ]) {
    const c = await open(browser, options, {
      fixture: true,
      seed: OWN_KEY,
      handle: body => (body.action === 'navne' ? answer : placeOf(body)),
    });
    await openTop(c.page);
    await c.page.locator('.top-har summary').click();
    await c.page.locator('.top-felt').fill(OTHER);
    await c.page.locator('.top-hent').click();
    await c.page.waitForFunction(() => !document.querySelector('.top-hent').disabled);
    await c.page.locator('.top-har .top-fund:not([hidden])').waitFor();
    const said = await c.page.locator('.top-har .top-fund').textContent();
    check(`${label}: with own names it says ${text}`, said === text, said);
    const rows = (await texts(c.page, '.top-mit')).join('|');
    const key = await c.page.evaluate(() => localStorage.getItem('bmo-navnekode'));
    check(`${label}: no own name is lost (${rowsText})`, rows === rowsText && key === kept, rows);
    const sent = c.log.posts.filter(body => body.action === 'navne').pop();
    check(
      `${label}: the own code goes along with the typed one`,
      sent && sent.med === KEY && sent.kode === OTHER,
      JSON.stringify(sent),
    );
    const lone = await orphans(c.page, '.top-har .top-fund');
    check(`${label}: no word alone on a line`, lone.length === 0, JSON.stringify(lone));
    check(`${label}: no page errors`, c.errors.length === 0, c.errors.join('\n'));
    await c.context.close();
  }
};

const namesKeyboard = async (browser, label, options) => {
  step = label;
  const r = await open(browser, options, { fixture: true, seed: OWN_KEY });
  await openTop(r.page);
  await r.page.locator('.top-mine .nm-slip').first().focus();
  await r.page.keyboard.press('Enter');
  check(`${label}: Enter asks`, (await r.page.locator('.top-mine .nm-slip.sure').count()) === 1);
  await r.page.keyboard.press('Enter');
  await r.page.locator('.top-status:not([hidden])').waitFor();
  await wait(r.page, 300);
  const next = await r.page.evaluate(() => ({
    cls: document.activeElement.className,
    name: document.activeElement.dataset.navn,
    ring: document.activeElement.matches(':focus-visible'),
  }));
  check(
    `${label}: focus goes to the next name's button, with a ring`,
    next.cls.includes('nm-slip') && next.name === 'Kajsa' && next.ring,
    JSON.stringify(next),
  );
  await r.page.keyboard.press('Enter');
  await r.page.keyboard.press('Enter');
  await wait(r.page, 400);
  const last = await r.page.evaluate(() => ({
    tag: document.activeElement.tagName,
    inBox: Boolean(document.activeElement.closest('.top-har')),
    ring: document.activeElement.matches(':focus-visible'),
  }));
  check(
    `${label}: with no name left, focus goes to the code disclosure`,
    last.tag === 'SUMMARY' && last.inBox && last.ring,
    JSON.stringify(last),
  );
  check(
    `${label}: nothing owned: no heading, no list`,
    (await r.page.locator('.top-navne h3').isHidden()) &&
      (await r.page.locator('.top-mine').isHidden()),
  );
  await r.page.keyboard.press('Escape');
  await wait(r.page, 1200);
  check(`${label}: Esc still steps back`, !(await state(r.page)).top && (await state(r.page)).open);
  await r.page.keyboard.press('Escape');
  await wait(r.page, 1200);
  check(`${label}: a second Esc closes the card`, !(await state(r.page)).open);
  check(`${label}: no page errors`, r.errors.length === 0, r.errors.join('\n'));
  await r.context.close();
};

const realPlace = async (browser, label, options) => {
  step = label;
  const name = `Du${String(Date.now() % 100000)}`;
  const first = await open(browser, options, {});
  const sent = [];
  first.page.on('request', request => {
    if (request.method() === 'POST' && request.url().includes('/api/score.php'))
      sent.push(JSON.parse(request.postData() || '{}'));
  });
  await load(first.page);
  const start = await first.page.evaluate(() =>
    fetch('api/score.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start', game: 'ost' }),
    }).then(r => r.json()),
  );
  const played = JSON.parse(
    execFileSync(
      'node',
      [path.join(ROOT, 'tests/support/play-game.mjs'), 'ost', String(start.seed), 'quick'],
      { maxBuffer: 1 << 26 },
    ),
  );
  const version = await first.page.evaluate(() =>
    import('/assets/js/games/sim/core.js').then(m => m.SIM_VERSION),
  );
  const t0 = Date.now();
  for (const [seq, chunk] of played.chunks.entries()) {
    const due = t0 + (chunk.end / 240) * 1000;
    if (due > Date.now()) await first.page.waitForTimeout(due - Date.now());
    const body = {
      action: 'chunk',
      game: 'ost',
      token: start.token,
      seq,
      end: chunk.end,
      ev: chunk.ev,
    };
    if (seq === 0) body.head = { v: version, ...played.head };
    if (seq === played.chunks.length - 1) body.done = 1;
    await first.page.evaluate(
      body =>
        fetch('api/score.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      body,
    );
  }
  const saved = await first.page.evaluate(
    async ({ token, name }) => {
      const keys = await import('/assets/js/scores/name-key.js');
      const key = keys.makeKey();
      const response = await fetch('api/score.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit', game: 'ost', token, name, kode: key }),
      });
      if (response.ok) keys.rememberName(key, name);
      return response.status;
    },
    { token: start.token, name },
  );
  check(`${label}: the real server saved a new name`, saved === 200, String(saved));
  await first.page.evaluate(() => {
    const names = localStorage.getItem('bmo-navne');
    sessionStorage.clear();
    return names;
  });
  sent.length = 0;
  await load(first.page);
  await openMenu(first.page);
  await first.page.locator('.topliste').click();
  await first.page.locator('.top-gm[data-top="ost"]').click();
  await wait(first.page, 1200);
  const du = await first.page.locator('.top-du').textContent();
  const rank = (/nr\. (\d+) i dag$/.exec(du) || [])[1];
  check(`${label}: Du line from the real server`, du === `Du: ${name}, nr. ${rank} i dag`, du);
  await first.page.locator('.top-fane[data-tab="all"]').click();
  await wait(first.page, 200);
  check(
    `${label}: Du line, all time, real server`,
    (await first.page.locator('.top-du').textContent()) === `Du: ${name}, nr. ${rank} altid`,
  );
  const places = sent.filter(body => body.action === 'plads');
  check(
    `${label}: the real place request holds names and no key`,
    places.length >= 1 &&
      places.every(body => body.navne.includes(name) && !('kode' in body)) &&
      sent.every(body => !('kode' in body)),
    JSON.stringify(sent),
  );
  check(
    `${label}: real server, no page errors`,
    first.errors.length === 0,
    first.errors.join('\n'),
  );

  const seeded = await open(browser, options, {
    seed: { 'bmo-navne': JSON.stringify(['Ukendtnavn', name]) },
  });
  await load(seeded.page);
  await openMenu(seeded.page);
  await seeded.page.locator('.topliste').click();
  await seeded.page.locator('.top-gm[data-top="ost"]').click();
  await wait(seeded.page, 1200);
  check(
    `${label}: names alone give the Du line in another browser, no key anywhere`,
    (await seeded.page.locator('.top-du').textContent()) === `Du: ${name}, nr. ${rank} i dag` &&
      (await seeded.page.evaluate(() => localStorage.getItem('bmo-navnekode'))) === null,
  );
  await seeded.context.close();

  const stranger = await open(browser, options, {
    seed: { 'bmo-navne': JSON.stringify(['Ukendtnavn']) },
  });
  await load(stranger.page);
  await openMenu(stranger.page);
  await stranger.page.locator('.topliste').click();
  await stranger.page.locator('.top-gm[data-top="ost"]').click();
  await wait(stranger.page, 1200);
  check(
    `${label}: an unknown name gives no Du line`,
    await stranger.page.locator('.top-du').isHidden(),
  );
  await stranger.context.close();
  await first.page.locator('.top-mine .nm-slip').first().click();
  await first.page.locator('.top-mine .nm-slip.sure').click();
  await first.page.locator('.top-status:not([hidden])').waitFor();
  await wait(first.page, 1200);
  const gone = await first.page.evaluate(async () => {
    const data = await fetch('api/score.php?g=ost').then(r => r.json());
    return [...data.day, ...data.all].map(row => row.n);
  });
  check(
    `${label}: deleted in Topliste, the score is gone from both lists`,
    !gone.includes(name) &&
      !(await texts(first.page, '.top-nn')).includes(name) &&
      (await first.page.locator('.top-du').isHidden()),
    JSON.stringify(gone),
  );
  await first.context.close();
};

const states = async (browser, label, options) => {
  step = label;
  for (const [mode, text] of [
    ['empty', 'Ingen på listen endnu. Bliv den første.'],
    ['fail', 'Listen kunne ikke hentes.'],
    ['abort', 'Listen kunne ikke hentes.'],
  ]) {
    const { context, page, errors } = await open(browser, options, { fixture: mode });
    await load(page);
    await openMenu(page);
    await page.locator('.topliste').click();
    await wait(page, 1100);
    check(
      `${label}: ${mode} line`,
      (await page.locator('.top-tom').textContent()) === text,
      await page.locator('.top-tom').textContent(),
    );
    check(
      `${label}: ${mode}, no rows and no Du line`,
      (await page.locator('.top-raekke').count()) === 0 &&
        (await page.locator('.top-du').isHidden()),
    );
    check(
      `${label}: ${mode}, Tilbage still works`,
      await (async () => {
        await page.locator('.top-tilbage').click();
        await wait(page, 900);
        return !(await state(page)).top;
      })(),
    );
    check(`${label}: ${mode}, no page errors`, errors.length === 0, errors.join('\n'));
    if (mode === 'empty') await shot(page, `${label}-empty`);
    await context.close();
  }
  const data = {
    day: [
      { n: '<img src=x onerror=alert(1)>', s: 5 },
      { n: 'Mmmmmmmmmmmm', s: 1234567 },
      { n: 'W W W W W W', s: 1 },
    ],
    all: [],
  };
  const custom = await open(browser, options, { fixture: 'custom', data });
  await load(custom.page);
  await openMenu(custom.page);
  await custom.page.locator('.topliste').click();
  await wait(custom.page, 1100);
  check(
    `${label}: a name is text, never markup`,
    (await custom.page.locator('.top-view img').count()) === 0 &&
      (await custom.page.locator('.top-nn').first().textContent()) === data.day[0].n,
  );
  check(
    `${label}: a score of 1 uses the singular`,
    (await texts(custom.page, '.top-raekke:nth-child(3) small'))[0] === 'bolle',
  );
  const wide = await overflow(custom.page);
  check(
    `${label}: long names stay inside the card`,
    wide.scroll <= 0 && wide.bad.length === 0,
    JSON.stringify(wide),
  );
  await shot(custom.page, `${label}-long`);
  check(`${label}: no page errors`, custom.errors.length === 0, custom.errors.join('\n'));
  await custom.context.close();
};

const cases = [
  ['w320', { viewport: { width: 320, height: 640 }, hasTouch: true }],
  ['w390', { viewport: { width: 390, height: 780 }, hasTouch: true }],
  ['w1440', { viewport: { width: 1440, height: 900 } }],
];

(async () => {
  const only = process.argv[3];
  let browser = await chromium.launch();
  if (only === 'names') {
    await namesLayout(browser, 'chromium w390 names', cases[1][1], false);
    await namesLayout(browser, 'chromium w1440 names', cases[2][1], false, 'dine-navne-1440');
    await namesFlow(browser, 'chromium w390 names flow', cases[1][1]);
    for (const [label, options] of cases.slice(0, 3))
      await namesKept(browser, `${label} names kept`, options);
    await namesKeyboard(browser, 'chromium names keyboard', cases[2][1]);
    await browser.close();
    console.log(`topliste_ui names: ok ${ok}, fail ${fail}`);
    process.exit(fail ? 1 : 0);
  }
  if (only !== 'webkit') {
    for (const [label, options] of cases) {
      await run(browser, `chromium ${label}`, options);
      await run(browser, `chromium ${label} dark`, options, { dark: true });
    }
    await run(browser, 'chromium w320 reduced motion', { ...cases[0][1], reducedMotion: 'reduce' });
    await keyboard(browser, 'chromium keyboard', cases[2][1]);
    await keyboard(browser, 'chromium keyboard w320', cases[0][1]);
    await lastPlayed(browser, cases[0][1]);
    await ownPlace(browser, 'chromium w320 place', cases[0][1]);
    await ownPlace(browser, 'chromium w1440 place', cases[2][1]);
    await realPlace(browser, 'chromium w1440 real', cases[2][1]);
    for (const [size, options] of cases) {
      await namesLayout(
        browser,
        `chromium ${size} names`,
        options,
        false,
        size === 'w1440' ? 'dine-navne-1440' : null,
      );
      await namesLayout(browser, `chromium ${size} names dark`, options, true);
    }
    await namesFlow(browser, 'chromium w390 names flow', cases[1][1]);
    for (const [label, options] of cases.slice(0, 3))
      await namesKept(browser, `${label} names kept`, options);
    await namesKeyboard(browser, 'chromium w1440 names keyboard', cases[2][1]);
    await states(browser, 'chromium w320 states', cases[0][1]);
    await states(browser, 'chromium w1440 states', cases[2][1]);
  }
  await browser.close();
  browser = await webkit.launch();
  await run(browser, 'webkit iphone', devices['iPhone 14']);
  await run(browser, 'webkit iphone dark', devices['iPhone 14'], { dark: true });
  await run(browser, 'webkit w320', { viewport: { width: 320, height: 640 }, hasTouch: true });
  await run(browser, 'webkit w1440', cases[2][1]);
  await keyboard(browser, 'webkit keyboard', cases[2][1]);
  await ownPlace(browser, 'webkit iphone place', devices['iPhone 14']);
  await realPlace(browser, 'webkit iphone real', devices['iPhone 14']);
  await namesLayout(
    browser,
    'webkit iphone names',
    devices['iPhone 14'],
    false,
    'dine-navne-iphone-light',
  );
  await namesLayout(
    browser,
    'webkit iphone names dark',
    devices['iPhone 14'],
    true,
    'dine-navne-iphone-dark',
  );
  await namesLayout(browser, 'webkit w320 names', cases[0][1], false);
  await namesLayout(browser, 'webkit w320 names dark', cases[0][1], true);
  await namesLayout(browser, 'webkit w1440 names', cases[2][1], false);
  await namesFlow(browser, 'webkit iphone names flow', devices['iPhone 14']);
  await namesKeyboard(browser, 'webkit names keyboard', cases[2][1]);
  await states(browser, 'webkit iphone states', devices['iPhone 14']);
  await browser.close();
  console.log(`topliste_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(error => {
  console.log('CRASH', `[${step}]`, error.stack || error);
  process.exit(1);
});
