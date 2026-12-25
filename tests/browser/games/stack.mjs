import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS, SITE } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8863').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'afgrund/wp74');
const TARGETS = pathToFileURL(
  path.join(SITE, 'assets/js/cheese/targets.js'),
).href;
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

const BASELINE_CHIP =
  '<button class="by-chip" type="button" aria-expanded="false" aria-controls="by-kort" aria-label="Byens steder: 0 af 12 besøgt, 0 af 14 oste"><svg viewBox="0 0 24 24" class="by-pin"><path d="M12 21.5s-6.5-5.9-6.5-11a6.5 6.5 0 0 1 13 0c0 5.1-6.5 11-6.5 11z"></path><circle cx="12" cy="10.5" r="2.2"></circle></svg><span class="by-steder"><span class="by-n">0/12</span></span><span class="by-ost"><svg viewBox="0 0 48 48" class="by-skive"><use href="assets/gade.svg#ostskive"></use></svg><b class="by-tal">0</b></span></button>';
const BASELINE_BOX = {
  desk: { w: 141.3, h: 38.3 },
  w320: { w: 85.9, h: 44 },
  iphone: { w: 116.2, h: 44 },
};
const HISTORY = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

const open = async (browser, options, extra = {}) => {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(
    ({ dark, seed }) => {
      window.__csp = [];
      window.__events = [];
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
      );
      for (const name of ['ost:skift', 'spil:start', 'spil:slut', 'spil:forlad'])
        document.addEventListener(name, e =>
          window.__events.push({ name, detail: JSON.parse(JSON.stringify(e.detail || {})) }),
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
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !TEARDOWN.test(m.text()))
      errors.push(`[${step}] console: ${m.text().slice(0, 300)}`);
  });
  page.on(
    'pageerror',
    e => !TEARDOWN.test(e.message) && errors.push(`[${step}] ${e.message}`.slice(0, 400)),
  );
  return { context, page, errors };
};

const eaten = n =>
  JSON.stringify(Array.from({ length: n }, (_, i) => (i === 0 ? 'gate' : `g${i - 1}`)));
const bank = n => ({
  'bmo-ostebank': String(n),
  'bmo-by-ost': eaten(14),
  'bmo-by-fest': JSON.stringify({ by: 1, ost: 1 }),
});
const scores = (id, list) => ({ [`bmo-${id}-seneste`]: JSON.stringify(list) });

const load = async page => {
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade.spil .by-chip', { timeout: 10000 });
  await wait(page, 900);
};

const read = (page, key) => page.evaluate(k => localStorage.getItem(k), key);
const events = (page, name) => page.evaluate(n => window.__events.filter(e => e.name === n), name);
const violations = page => page.evaluate(() => window.__csp);
const chipNumber = page => page.locator('.by-chip .by-tal').textContent();

const openMenu = async page => {
  await page.evaluate(() => import('/assets/js/street/street.js').then(m => m.walkTo(5)));
  await wait(page, 2200);
  await page.locator('button[data-gade="#spil"]').click();
  await filmOver(page);
  await wait(page, 1600);
};

const chipBox = page =>
  page.evaluate(() => {
    const chip = document.querySelector('.by-chip').getBoundingClientRect();
    const logo = document.querySelector('main > .logo').getBoundingClientRect();
    return {
      w: chip.width,
      h: chip.height,
      left: chip.left,
      right: chip.right,
      logo: logo.width,
      view: innerWidth,
    };
  });

const shot = (page, name, clip) =>
  page.screenshot({ path: path.join(SHOTS, `${name}.png`), ...(clip ? { clip } : {}) });

const chipClip = async page => {
  const box = await page.locator('.by-chip').boundingBox();
  const view = page.viewportSize();
  const x = Math.max(0, Math.min(view.width - 320, box.x + box.width / 2 - 160));
  return { x, y: Math.max(0, box.y - 70), width: Math.min(320, view.width), height: 150 };
};

const waitForGame = async page => {
  await page.waitForFunction(
    async () => {
      const { state } = await import('/assets/js/core/state.js');
      return state.mode === 'play' && Boolean(state.game && state.game.game);
    },
    null,
    { timeout: 8000 },
  );
  await wait(page, 400);
};

const endGame = (page, value) =>
  page.evaluate(async value => {
    const { state } = await import('/assets/js/core/state.js');
    const { gameOver } = await import('/assets/js/games/session.js');
    state.game.game.score = value;
    gameOver();
  }, value);

const pause = (page, on) =>
  page.evaluate(async on => (await import('/assets/js/games/session.js')).setPaused(on), on);

const pureTargets = async () => {
  step = 'targets';
  const { targetsFor, FLOORS, TIERS, MAX_STAKE } = await import(TARGETS);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const spaced = Array.from({ length: 20 }, (_, i) => (i + 1) * 10).reverse();
  check('targets: 20 known scores', same(targetsFor('slange', spaced), [100, 160, 180]));
  check(
    'targets: 3 scores give the floors',
    same(targetsFor('slange', [500, 600, 700]), FLOORS.slange),
  );
  check(
    'targets: 4 scores give the floors',
    same(targetsFor('fang', [900, 900, 900, 900]), FLOORS.fang),
  );
  check('targets: no scores give the floors', same(targetsFor('brud', []), FLOORS.brud));
  check(
    'targets: ties rise strictly',
    same(targetsFor('slange', Array(20).fill(50)), [50, 51, 52]),
  );
  check('targets: below the floors', same(targetsFor('slange', Array(20).fill(1)), FLOORS.slange));
  check(
    'targets: 5 scores use the percentiles',
    same(targetsFor('slange', [30, 40, 50, 60, 70]), [50, 60, 70]),
  );
  check(
    'targets: median at ceil(n/2)-1 for 7 scores',
    same(targetsFor('slange', [10, 20, 30, 40, 50, 60, 70]), [40, 60, 70]),
  );
  let bad = 0;
  for (let run = 0; run < 400; run++) {
    const id = Object.keys(FLOORS)[run % 5];
    const list = Array.from({ length: (run * 7) % 25 }, (_, i) => (i * 37 + run * 11) % 300);
    const t = targetsFor(id, list);
    if (!t.every((value, i) => value >= FLOORS[id][i] && (i === 0 || value > t[i - 1]))) bad++;
  }
  check('targets: always at least the floor and strictly rising', bad === 0, bad);
  check('targets: tiers pay 2x, 5x, 10x', TIERS.map(t => t.factor).join() === '2,5,10');
  check('targets: the stake limit is 20', MAX_STAKE === 20);
  for (const id of Object.keys(FLOORS)) {
    const f = FLOORS[id];
    check(`floors rise strictly: ${id}`, f[0] < f[1] && f[1] < f[2], f);
  }
};

const bankModule = async browser => {
  step = 'cheese/bank.js';
  const { context, page, errors } = await open(browser, { viewport: { width: 1440, height: 900 } });
  await load(page);
  const run = (code, arg) =>
    page.evaluate(
      async ({ code, arg }) => {
        const mod = await import('/assets/js/cheese/bank.js');
        return new Function('mod', 'arg', code)(mod, arg);
      },
      { code, arg },
    );
  check('module: fresh visitor starts at 0', (await run('return mod.cheeseBank()')) === 0);
  check('module: the start is stored', (await read(page, 'bmo-ostebank')) === '0');
  check('addCheese: returns the bank', (await run('return mod.addCheese(5, "test")')) === 5);
  const detail = (await events(page, 'ost:skift')).at(-1).detail;
  check(
    'event: detail',
    detail.bank === 5 && detail.change === 5 && detail.source === 'test',
    JSON.stringify(detail),
  );
  check(
    'addCheese ignores fractions, zero and negatives',
    (await run(
      'mod.addCheese(2.5); mod.addCheese(-3); mod.addCheese(0); mod.addCheese("4"); return mod.cheeseBank()',
    )) === 5,
  );
  const before = (await events(page, 'ost:skift')).length;
  check('spend: refuses an overdraft', (await run('return mod.spendCheese(6)')) === false);
  check(
    'spend: the bank is unchanged after a refusal',
    (await run('return mod.cheeseBank()')) === 5,
  );
  check('spend: no event after a refusal', (await events(page, 'ost:skift')).length === before);
  check(
    'spend: refuses zero, fractions, negatives',
    (await run('return [mod.spendCheese(0), mod.spendCheese(1.5), mod.spendCheese(-1)].join()')) ===
      'false,false,false',
  );
  check(
    'spend: takes some',
    (await run('return [mod.spendCheese(2), mod.cheeseBank()].join()')) === 'true,3',
  );
  const spendDetail = (await events(page, 'ost:skift')).at(-1).detail;
  check(
    'spend: event says bank 3, change -2',
    spendDetail.bank === 3 && spendDetail.change === -2,
    JSON.stringify(spendDetail),
  );
  check(
    'spend: takes the last',
    (await run('return [mod.spendCheese(3), mod.cheeseBank()].join()')) === 'true,0',
  );
  for (const bad of ['abc', '-3', '2.5', '', '1e3', ' 4', 'NaN', '99999999999', '0x10']) {
    await page.evaluate(v => localStorage.setItem('bmo-ostebank', v), bad);
    check(
      `bad stored bank "${bad}" reads as the street start (0)`,
      (await run('return mod.cheeseBank()')) === 0,
    );
  }
  await page.evaluate(() => {
    localStorage.setItem('bmo-by-ost', '["gate","g0","g1"]');
    localStorage.setItem('bmo-ostebank', 'junk');
  });
  check(
    'bad stored bank reads as the 3 eaten slices',
    (await run('return mod.cheeseBank()')) === 3,
  );
  check(
    'a bad bank takes cheese on top of the start',
    (await run('return mod.addCheese(1)')) === 4,
  );

  const other = await context.newPage();
  await other.goto(`${BASE}/`);
  const count = (await events(page, 'ost:skift')).length;
  await other.evaluate(() => localStorage.setItem('bmo-ostebank', '42'));
  await wait(page, 400);
  const last = (await events(page, 'ost:skift')).at(-1);
  check(
    'second tab: the first tab hears it',
    (await events(page, 'ost:skift')).length > count && last.detail.bank === 42,
    JSON.stringify(last),
  );
  check('no policy violations in the module run', (await violations(page)).length === 0);
  check('no page errors in the module run', errors.length === 0, errors.join('\n'));
  await context.close();

  for (const n of [0, 3, 14]) {
    const run2 = await open(
      browser,
      { viewport: { width: 1440, height: 900 } },
      { seed: { 'bmo-by-ost': eaten(n) } },
    );
    await load(run2.page);
    check(
      `migration: ${n} eaten slices start the bank at ${n}`,
      (await read(run2.page, 'bmo-ostebank')) === String(n),
      await read(run2.page, 'bmo-ostebank'),
    );
    check(`migration: the chip shows ${n}`, (await chipNumber(run2.page)) === String(n));
    check(
      `migration: the street list is untouched (${n})`,
      (await read(run2.page, 'bmo-by-ost')) === eaten(n),
    );
    await run2.page.reload();
    await run2.page.waitForSelector('.gade.spil .by-chip');
    await wait(run2.page, 700);
    check(`migration: ${n} stays ${n} after a reload`, (await chipNumber(run2.page)) === String(n));
    await run2.context.close();
  }
  const street = await open(browser, { viewport: { width: 1440, height: 900 } });
  await load(street.page);
  await street.page.keyboard.down('Space');
  await wait(street.page, 90);
  await street.page.keyboard.up('Space');
  await wait(street.page, 900);
  check(
    'street: the gate slice adds 1 to the bank',
    (await read(street.page, 'bmo-ostebank')) === '1',
    await read(street.page, 'bmo-ostebank'),
  );
  check(
    'street: the list holds the gate slice',
    (await read(street.page, 'bmo-by-ost')) === '["gate"]',
  );
  check('street: the chip shows 1', (await chipNumber(street.page)) === '1');
  const grew = (await events(street.page, 'ost:skift')).at(-1);
  check(
    'street: event source',
    grew.detail.source === 'gade' && grew.detail.change === 1,
    JSON.stringify(grew),
  );
  await wait(street.page, 1500);
  await street.page.keyboard.down('Space');
  await wait(street.page, 90);
  await street.page.keyboard.up('Space');
  await wait(street.page, 900);
  check(
    'street: the same slice is not counted twice',
    (await read(street.page, 'bmo-ostebank')) === '1',
  );
  check(
    'street: no violations or errors',
    (await violations(street.page)).length === 0 && street.errors.length === 0,
    street.errors.join('\n'),
  );
  await street.context.close();
};

const chipChecks = async (browser, label, options, kind) => {
  step = `chip ${label}`;
  const { context, page, errors } = await open(browser, options);
  await load(page);
  const html = await page.evaluate(() =>
    document.querySelector('.by-chip').outerHTML.replace(/\?v=\d+/g, ''),
  );
  const zero = await chipBox(page);
  check(`${label}: chip markup unchanged for a street-only visitor`, html === BASELINE_CHIP, html);
  check(
    `${label}: chip box unchanged for a street-only visitor`,
    Math.abs(zero.w - BASELINE_BOX[kind].w) < 0.6 && Math.abs(zero.h - BASELINE_BOX[kind].h) < 0.6,
    JSON.stringify(zero),
  );
  await shot(page, `chip-${label}-0-day`, await chipClip(page));
  await context.close();
  for (const n of [14, 128, 1204]) {
    const run = await open(browser, options, { seed: bank(n) });
    await load(run.page);
    const box = await chipBox(run.page);
    check(`${label}: ${n} shown in the chip`, (await chipNumber(run.page)) === String(n));
    check(
      `${label}: ${n}, chip inside the screen`,
      box.left >= 0 && box.right <= box.view,
      JSON.stringify(box),
    );
    if (kind === 'desk')
      check(`${label}: ${n}, chip narrower than the logo`, box.w < box.logo, JSON.stringify(box));
    await shot(run.page, `chip-${label}-${n}-day`, await chipClip(run.page));
    check(`${label}: ${n} no violations`, (await violations(run.page)).length === 0);
    check(`${label}: ${n} no page errors`, run.errors.length === 0, run.errors.join('\n'));
    await run.context.close();
  }
  const night = await open(browser, options, { seed: bank(1204), dark: true });
  await load(night.page);
  await shot(night.page, `chip-${label}-1204-night`, await chipClip(night.page));
  await night.context.close();
  const nightZero = await open(browser, options, { dark: true });
  await load(nightZero.page);
  await shot(nightZero.page, `chip-${label}-0-night`, await chipClip(nightZero.page));
  await nightZero.context.close();
  check(`${label}: no page errors`, errors.length === 0, errors.join('\n'));
};

const chipBehaviour = async browser => {
  step = 'chip behaviour';
  const { context, page, errors } = await open(
    browser,
    { viewport: { width: 1440, height: 900 } },
    { seed: bank(10) },
  );
  await load(page);
  const fire = (name, detail) =>
    page.evaluate(({ name, detail }) => document.dispatchEvent(new CustomEvent(name, { detail })), {
      name,
      detail,
    });
  const change = (fn, arg) =>
    page.evaluate(
      async ({ fn, arg }) => (await import('/assets/js/cheese/bank.js'))[fn](arg, 'test'),
      { fn, arg },
    );
  await fire('spil:start', { id: 'fang' });
  await change('spendCheese', 4);
  await change('addCheese', 1);
  await wait(page, 800);
  check(
    'chip does not move while a game is on',
    (await chipNumber(page)) === '10',
    await chipNumber(page),
  );
  await fire('spil:forlad', { id: 'fang', mode: 'over' });
  await wait(page, 1200);
  check(
    'chip counts to the new bank when the game is left',
    (await chipNumber(page)) === '7',
    await chipNumber(page),
  );
  await change('addCheese', 20);
  await wait(page, 1300);
  check('chip counts up outside a game', (await chipNumber(page)) === '27', await chipNumber(page));

  await fire('spil:start', { id: 'flugt' });
  await change('addCheese', 3);
  await fire('spil:forlad', { id: 'flugt', mode: 'over' });
  await wait(page, 600);
  check(
    'after Bolleflugten the chip waits for the walk home',
    (await chipNumber(page)) === '27',
    await chipNumber(page),
  );
  await fire('ost:hjem', { won: 3, x: 300, y: 700 });
  await wait(page, 250);
  const flying = await page.locator('.by-hop').count();
  check('slices hop into the chip', flying >= 1 && flying <= 3, flying);
  await wait(page, 1600);
  check(
    'the hop counts the number up to the bank',
    (await chipNumber(page)) === '30',
    await chipNumber(page),
  );
  check('hop marks are gone', (await page.locator('.by-hop').count()) === 0);
  await change('addCheese', 40);
  await wait(page, 1300);
  await fire('ost:hjem', { won: 12, x: 200, y: 600 });
  await wait(page, 420);
  const many = await page.locator('.by-hop').count();
  check('at most eight slices are drawn', many >= 1 && many <= 8, many);
  await wait(page, 2400);
  check(
    'twelve slices count up to the bank',
    (await chipNumber(page)) === '70',
    await chipNumber(page),
  );
  await shot(page, 'chip-hop-desk-day');
  check('no violations in the chip run', (await violations(page)).length === 0);
  check('no page errors in the chip run', errors.length === 0, errors.join('\n'));
  await context.close();

  const calm = await open(
    browser,
    { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' },
    { seed: bank(5) },
  );
  await load(calm.page);
  await calm.page.evaluate(async () => {
    const mod = await import('/assets/js/cheese/bank.js');
    mod.addCheese(4, 'flugt');
    document.dispatchEvent(new CustomEvent('ost:hjem', { detail: { won: 4, x: 200, y: 600 } }));
  });
  await wait(calm.page, 150);
  check('reduced motion: no hopping marks', (await calm.page.locator('.by-hop').count()) === 0);
  check('reduced motion: the number just changes', (await chipNumber(calm.page)) === '9');
  await calm.context.close();
};

const menuChecks = async (browser, label, options) => {
  step = `menu ${label}`;
  const empty = await open(browser, options, { seed: bank(0) });
  await load(empty.page);
  await openMenu(empty.page);
  const text = await empty.page.locator('#spil .sats-bank').textContent();
  check(
    `${label}: empty-bank line`,
    text.includes(
      'Ingen ost endnu. Den hænger over gaden, og der er mere i Afgrunden bag Skyggeborgen.',
    ) && text.includes('Vis vej'),
    text,
  );
  const link = empty.page.locator('#spil .sats-vej');
  check(
    `${label}: Vis vej points to #bolleflugten`,
    (await link.getAttribute('href')) === '#bolleflugten',
  );
  check(
    `${label}: no Sats buttons without cheese`,
    (await empty.page.locator('#spil .sats:visible').count()) === 0,
  );
  const box = await link.boundingBox();
  check(`${label}: Vis vej is at least 2.75rem high`, box.height >= 43.9, box.height);
  await shot(empty.page, `menu-${label}-tom-day`);
  await link.click();
  await wait(empty.page, 900);
  check(
    `${label}: Vis vej closes the menu`,
    !(await empty.page.evaluate(() => document.querySelector('#spil').open)),
  );
  check(
    `${label}: Vis vej leaves the address at #bolleflugten`,
    (await empty.page.evaluate(() => location.hash)) === '#bolleflugten',
  );
  check(`${label}: empty menu no violations`, (await violations(empty.page)).length === 0);
  check(`${label}: empty menu no page errors`, empty.errors.length === 0, empty.errors.join('\n'));
  await empty.context.close();

  const night = await open(browser, options, { dark: true, seed: bank(0) });
  await load(night.page);
  await openMenu(night.page);
  await shot(night.page, `menu-${label}-tom-night`);
  await night.context.close();

  const full = await open(browser, options, { seed: { ...bank(12), ...scores('fang', HISTORY) } });
  await load(full.page);
  await openMenu(full.page);
  const bankText = await full.page.locator('#spil .sats-bank').textContent();
  check(`${label}: bank line`, bankText.trim() === 'Din ost: 12', bankText);
  check(
    `${label}: bank line has the cheese symbol`,
    (await full.page.locator('#spil .sats-bank svg use').getAttribute('href')).endsWith(
      '#ostskive',
    ),
  );
  const buttons = full.page.locator('#spil .sats');
  check(
    `${label}: five Sats buttons`,
    (await buttons.count()) === 5 && (await full.page.locator('#spil .sats:visible').count()) === 5,
  );
  const names = await buttons.evaluateAll(list => list.map(b => b.getAttribute('aria-label')));
  check(
    `${label}: Sats label for screen readers`,
    names[0] === 'Sats ost på Fang bollen' && names[1] === 'Sats ost på Bolleslangen',
    names.join('|'),
  );
  const heights = await buttons.evaluateAll(list =>
    list.map(b => b.getBoundingClientRect().height),
  );
  check(
    `${label}: every Sats button is at least 2.75rem high`,
    heights.every(h => h >= 43.9),
    heights.join(),
  );
  const geometry = await full.page.evaluate(() => {
    const card = document.querySelector('#spil .card').getBoundingClientRect();
    return [...document.querySelectorAll('#spil li')].map(li => {
      const gm = li.querySelector('.gm');
      const sats = li.querySelector('.sats').getBoundingClientRect();
      const text = [...gm.querySelectorAll('b, small')].map(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect();
      });
      const overlap = text.some(
        r =>
          r.right > sats.left + 1 &&
          r.left < sats.right &&
          r.bottom > sats.top + 1 &&
          r.top < sats.bottom,
      );
      return { overlap, inside: sats.right <= card.right && sats.left >= card.left };
    });
  });
  check(
    `${label}: no text under a Sats button`,
    geometry.every(g => !g.overlap),
    JSON.stringify(geometry),
  );
  check(
    `${label}: every Sats button inside the card`,
    geometry.every(g => g.inside),
  );
  const lines = await full.page.evaluate(() =>
    [...document.querySelectorAll('#spil .gm small')].map(small => {
      const tops = [];
      const walker = document.createTreeWalker(small, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        for (const match of node.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          tops.push(Math.round(range.getBoundingClientRect().top));
        }
      const last = Math.max(...tops);
      return [tops.length, tops.filter(top => Math.abs(top - last) < 9).length];
    }),
  );
  check(
    `${label}: no word alone on the last line of a row`,
    lines.every(([all, onLast]) => all < 3 || onLast > 1),
    JSON.stringify(lines),
  );
  const size = full.page.viewportSize();
  if (size.width < 768) {
    for (const width of size.width === 320 ? [320, 340, 360, 375, 389] : [size.width]) {
      await full.page.setViewportSize({ width, height: size.height });
      await wait(full.page, 350);
      const rows = await full.page.evaluate(() =>
        [...document.querySelectorAll('#spil ol > li')].map(li => {
          const game = li.querySelector('.gm');
          const row = game.getBoundingClientRect();
          const sats = li.querySelector('.sats').getBoundingClientRect();
          const tops = [];
          const counts = [];
          let right = 0;
          const walker = document.createTreeWalker(
            game.querySelector('small'),
            NodeFilter.SHOW_TEXT,
          );
          for (let node = walker.nextNode(); node; node = walker.nextNode())
            for (const match of node.data.matchAll(/\S+/g)) {
              const range = document.createRange();
              range.setStart(node, match.index);
              range.setEnd(node, match.index + match[0].length);
              const word = range.getBoundingClientRect();
              right = Math.max(right, word.right);
              const at = tops.findIndex(top => Math.abs(top - word.top) < 5);
              if (at < 0) {
                tops.push(word.top);
                counts.push(1);
              } else counts[at] += 1;
            }
          return {
            off: Math.round(Math.abs(sats.top + sats.height / 2 - row.top - row.height / 2)),
            gap: Math.round(sats.left - right),
            words: counts,
          };
        }),
      );
      check(
        `${label} ${width}: Sats stands on the same line as its game`,
        rows.every(row => row.off < 5 && row.gap > 3),
        JSON.stringify(rows),
      );
      check(
        `${label} ${width}: at most two lines of text, no word alone`,
        rows.every(row => row.words.length < 3 && row.words.every(count => count > 1)),
        JSON.stringify(rows),
      );
    }
    await full.page.setViewportSize(size);
    await wait(full.page, 350);
  }
  await shot(full.page, `menu-${label}-ost-day`);
  await full.page.evaluate(() => document.querySelector('#spil .gm[data-spil="slange"]').click());
  await full.page.waitForFunction(() => window.__events.some(e => e.name === 'spil:start'), null, {
    timeout: 8000,
  });
  await wait(full.page, 500);
  check(
    `${label}: a row press starts a free game`,
    (await events(full.page, 'spil:start'))[0].detail.id === 'slange',
  );
  check(`${label}: a free game costs nothing`, (await read(full.page, 'bmo-ostebank')) === '12');
  check(
    `${label}: no bet line on a free game`,
    await full.page.locator('.pause .sats-pause').isHidden(),
  );
  check(`${label}: full menu no violations`, (await violations(full.page)).length === 0);
  check(`${label}: full menu no page errors`, full.errors.length === 0, full.errors.join('\n'));
  await full.context.close();

  const dark = await open(browser, options, {
    dark: true,
    seed: { ...bank(12), ...scores('fang', HISTORY) },
  });
  await load(dark.page);
  await openMenu(dark.page);
  await shot(dark.page, `menu-${label}-ost-night`);
  await dark.context.close();
};

const betFlow = async (browser, label, options) => {
  step = `bet ${label}`;
  const { context, page, errors } = await open(browser, options, {
    seed: { ...bank(40), ...scores('fang', HISTORY) },
  });
  await load(page);
  await openMenu(page);
  await page.locator('#spil .sats').first().click();
  await wait(page, 1100);
  check(
    `${label}: the bet view replaces the list in the same card`,
    await page.evaluate(() => {
      const dialog = document.querySelector('#spil');
      return (
        dialog.open &&
        dialog.classList.contains('paa-sats') &&
        document.querySelectorAll('dialog:modal').length === 1 &&
        getComputedStyle(document.querySelector('#spil ol')).display === 'none' &&
        getComputedStyle(document.querySelector('#sats-h')).display !== 'none'
      );
    }),
  );
  check(
    `${label}: bet heading`,
    (await page.locator('#sats-h').textContent()) === 'Sats på Fang bollen',
  );
  check(
    `${label}: dialog is named by the bet heading`,
    (await page.locator('#spil').getAttribute('aria-labelledby')) === 'sats-h',
  );
  const targets = await page
    .locator('.sats-mulighed')
    .evaluateAll(list => list.map(el => el.innerText.replace(/\s+/g, ' ').trim()));
  check(
    `${label}: three choices from the last scores`,
    targets[0] === 'Godt over 50 giver 2x' &&
      targets[1] === 'Stærkt over 80 giver 5x' &&
      targets[2] === 'Vildt over 105 giver 10x',
    targets.join('|'),
  );
  check(
    `${label}: first choice picked`,
    await page.evaluate(() => document.querySelector('.sats-mulighed input').checked),
  );
  check(
    `${label}: the stake starts at 5`,
    (await page.locator('.sats-antal').textContent()) === '5',
  );
  check(
    `${label}: outcome line`,
    (await page.locator('.sats-linje').textContent()) === 'Vinder du, får du 10 oste.',
  );
  const stepHeights = await page
    .locator('.sats-trin')
    .evaluateAll(list => list.map(b => b.getBoundingClientRect().height));
  check(
    `${label}: stake buttons at least 2.75rem`,
    stepHeights.every(h => h >= 43.9),
    stepHeights.join(),
  );
  const buttonHeights = await page
    .locator('.sats-spil, .sats-tilbage')
    .evaluateAll(list => list.map(b => b.getBoundingClientRect().height));
  check(
    `${label}: bet buttons at least 2.75rem`,
    buttonHeights.every(h => h >= 43.9),
    buttonHeights.join(),
  );
  check(
    `${label}: no ring after clicking Sats`,
    await page.evaluate(() => !document.querySelector('#spil :focus-visible')),
  );
  await page.locator('.sats-mulighed').nth(1).click();
  check(
    `${label}: second choice picked`,
    await page.evaluate(() => document.querySelectorAll('.sats-mulighed input')[1].checked),
  );
  check(
    `${label}: outcome follows the choice`,
    (await page.locator('.sats-linje').textContent()) === 'Vinder du, får du 25 oste.',
  );
  check(
    `${label}: no ring after clicking a choice`,
    await page.evaluate(
      () =>
        !document.querySelector('#spil :focus-visible') &&
        !document.querySelector('.sats-mulighed:has(input:focus-visible)'),
    ),
  );
  await wait(page, 500);
  await shot(page, `bet-${label}-day`);
  await page.evaluate(() => {
    for (let i = 0; i < 30; i++) document.querySelectorAll('.sats-trin')[1].click();
  });
  check(
    `${label}: the stake never goes above 20`,
    (await page.locator('.sats-antal').textContent()) === '20',
  );
  check(`${label}: plus is off at 20`, await page.locator('.sats-trin').nth(1).isDisabled());
  await page.evaluate(() => {
    for (let i = 0; i < 40; i++) document.querySelectorAll('.sats-trin')[0].click();
  });
  check(
    `${label}: the stake never goes below 1`,
    (await page.locator('.sats-antal').textContent()) === '1',
  );
  check(`${label}: minus is off at 1`, await page.locator('.sats-trin').first().isDisabled());
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) document.querySelectorAll('.sats-trin')[1].click();
  });
  check(`${label}: stake 4`, (await page.locator('.sats-antal').textContent()) === '4');

  await page.locator('.sats-spil').click();
  await waitForGame(page);
  check(
    `${label}: the stake left the bank at the start`,
    (await read(page, 'bmo-ostebank')) === '36',
    await read(page, 'bmo-ostebank'),
  );
  await pause(page, true);
  await wait(page, 300);
  const pauseText = await page.locator('.pause .sats-pause').textContent();
  check(
    `${label}: pause card warns`,
    pauseText === 'Afslutter du nu, er indsatsen tabt.' &&
      (await page.locator('.pause .sats-pause').isVisible()),
    pauseText,
  );
  await shot(page, `pause-${label}-bet-day`);
  await pause(page, false);
  await endGame(page, 130);
  await wait(page, 1500);
  const win = await page.locator('.over .sats-svar').textContent();
  check(`${label}: win line`, win === 'Du nåede 130 og slog målet på 80. Du vinder 20 oste.', win);
  check(
    `${label}: the win is in the bank`,
    (await read(page, 'bmo-ostebank')) === '56',
    await read(page, 'bmo-ostebank'),
  );
  const seen = JSON.parse(await read(page, 'bmo-fang-seneste'));
  check(`${label}: seneste grew`, seen.length === 11 && seen.at(-1) === 130, JSON.stringify(seen));
  check(
    `${label}: the win line sits above Din rekord`,
    await page.evaluate(() => {
      const line = document.querySelector('.over .sats-svar');
      const best = document.querySelector('.over .best');
      return Boolean(line.compareDocumentPosition(best) & Node.DOCUMENT_POSITION_FOLLOWING);
    }),
  );
  await shot(page, `over-${label}-win-day`);
  await page.evaluate(() =>
    document.dispatchEvent(
      new CustomEvent('spil:slut', { detail: { id: 'fang', score: 500, best: 500, record: true } }),
    ),
  );
  await wait(page, 200);
  check(
    `${label}: a second spil:slut cannot pay twice`,
    (await read(page, 'bmo-ostebank')) === '56',
    await read(page, 'bmo-ostebank'),
  );
  check(
    `${label}: the line stays the first one`,
    (await page.locator('.over .sats-svar').textContent()) === win,
  );
  await page.locator('.over .again').click();
  await waitForGame(page);
  check(`${label}: Spil igen is a free game`, (await read(page, 'bmo-ostebank')) === '56');
  check(`${label}: the win line is gone`, await page.locator('.over .sats-svar').isHidden());
  check(
    `${label}: no bet warning on the free game`,
    await page.locator('.pause .sats-pause').isHidden(),
  );
  await endGame(page, 90);
  await wait(page, 1200);
  check(`${label}: a free game pays nothing`, (await read(page, 'bmo-ostebank')) === '56');
  check(
    `${label}: a free game gives no result line`,
    await page.locator('.over .sats-svar').isHidden(),
  );
  check(
    `${label}: a free game is remembered too`,
    JSON.parse(await read(page, 'bmo-fang-seneste')).at(-1) === 90,
  );

  await page.locator('.over .back').click();
  await wait(page, 1800);
  check(
    `${label}: the menu shows the new bank`,
    (await page.locator('#spil .sats-bank').textContent()).trim() === 'Din ost: 56',
  );
  await page.locator('#spil .sats').nth(1).click();
  await wait(page, 900);
  check(
    `${label}: second game heading`,
    (await page.locator('#sats-h').textContent()) === 'Sats på Bolleslangen',
  );
  const slangeTargets = await page.locator('.sats-mulighed .sats-mal').allTextContents();
  check(
    `${label}: floors for a game without history`,
    slangeTargets.join() === 'over 8,over 16,over 24',
    slangeTargets.join(),
  );
  await page.locator('.sats-mulighed').nth(2).click();
  await page.locator('.sats-spil').click();
  await waitForGame(page);
  check(
    `${label}: the stake of 5 left the bank`,
    (await read(page, 'bmo-ostebank')) === '51',
    await read(page, 'bmo-ostebank'),
  );
  await endGame(page, 5);
  await wait(page, 1500);
  const lost = await page.locator('.over .sats-svar').textContent();
  check(
    `${label}: loss line`,
    lost === 'Du nåede 5. Målet var over 24, så indsatsen er væk.',
    lost,
  );
  check(`${label}: the loss costs only the stake`, (await read(page, 'bmo-ostebank')) === '51');
  await shot(page, `over-${label}-loss-day`);
  await page.locator('.over .back').click();
  await wait(page, 1800);

  await page.locator('#spil .sats').nth(2).click();
  await wait(page, 900);
  await page.locator('.sats-spil').click();
  await waitForGame(page);
  check(
    `${label}: a stake on Ost på ost left the bank`,
    (await read(page, 'bmo-ostebank')) === '46',
    await read(page, 'bmo-ostebank'),
  );
  await page.evaluate(async () => {
    const { state } = await import('/assets/js/core/state.js');
    const { leaveGame } = await import('/assets/js/games/arcade.js');
    state.game.game.score = 99999;
    leaveGame();
  });
  await wait(page, 1800);
  check(`${label}: leaving mid-game loses the stake`, (await read(page, 'bmo-ostebank')) === '46');
  await page.evaluate(() =>
    document.dispatchEvent(
      new CustomEvent('spil:slut', {
        detail: { id: 'ost', score: 99999, best: 99999, record: true },
      }),
    ),
  );
  await wait(page, 200);
  check(`${label}: no payout after leaving`, (await read(page, 'bmo-ostebank')) === '46');
  check(
    `${label}: the menu after leaving shows the lower bank`,
    (await page.locator('#spil .sats-bank').textContent()).trim() === 'Din ost: 46',
  );
  check(`${label}: no bet warning left`, await page.locator('.pause .sats-pause').isHidden());
  check(
    `${label}: the bet run has no violations`,
    (await violations(page)).length === 0,
    (await violations(page)).join(),
  );
  check(`${label}: the bet run has no page errors`, errors.length === 0, errors.join('\n'));
  await context.close();
};

const limits = async (browser, label, options) => {
  step = `limits ${label}`;
  const { context, page, errors } = await open(browser, options, { seed: bank(4) });
  await load(page);
  await openMenu(page);
  await page.locator('#spil .sats').first().click();
  await wait(page, 900);
  check(
    `${label}: a bank of 4 starts the stake at 4`,
    (await page.locator('.sats-antal').textContent()) === '4',
  );
  check(`${label}: plus is off at the bank`, await page.locator('.sats-trin').nth(1).isDisabled());
  await page.evaluate(() => {
    localStorage.setItem('bmo-ostebank', '2');
    window.dispatchEvent(new StorageEvent('storage', { key: 'bmo-ostebank' }));
  });
  await wait(page, 300);
  check(
    `${label}: the stake follows a bank that fell`,
    (await page.locator('.sats-antal').textContent()) === '2',
  );
  const placed = await page.evaluate(async () => {
    const { placeBet } = await import('/assets/js/cheese/bets.js');
    return [
      placeBet('fang', 50, 0),
      placeBet('flugt', 1, 0),
      placeBet('fang', 0, 0),
      placeBet('fang', 1, 7),
    ];
  });
  await wait(page, 1500);
  check(
    `${label}: placeBet refuses flugt, zero and a bad choice`,
    JSON.stringify(placed) === '[true,false,false,false]',
    JSON.stringify(placed),
  );
  check(
    `${label}: a huge stake is clamped to the bank`,
    (await read(page, 'bmo-ostebank')) === '0',
    await read(page, 'bmo-ostebank'),
  );
  await context.close();

  const rich = await open(browser, options, { seed: bank(90) });
  await load(rich.page);
  await openMenu(rich.page);
  await rich.page.locator('#spil .sats').first().click();
  await wait(rich.page, 900);
  await rich.page.evaluate(() => {
    for (let i = 0; i < 40; i++) document.querySelectorAll('.sats-trin')[1].click();
  });
  check(
    `${label}: a rich bank still stops at 20`,
    (await rich.page.locator('.sats-antal').textContent()) === '20',
  );
  const huge = await rich.page.evaluate(async () => {
    const { placeBet } = await import('/assets/js/cheese/bets.js');
    return placeBet('fang', 500, 2);
  });
  await waitForGame(rich.page);
  check(
    `${label}: placeBet clamps 500 to 20`,
    huge && (await read(rich.page, 'bmo-ostebank')) === '70',
    await read(rich.page, 'bmo-ostebank'),
  );
  await rich.context.close();

  const empty = await open(browser, options, { seed: bank(0) });
  await load(empty.page);
  const refused = await empty.page.evaluate(async () => {
    const { placeBet } = await import('/assets/js/cheese/bets.js');
    return placeBet('fang', 1, 0);
  });
  check(`${label}: no bet with an empty bank`, refused === false);
  await empty.context.close();
  check(`${label}: limits no page errors`, errors.length === 0, errors.join('\n'));
};

const focusChecks = async (browser, label, options) => {
  step = `focus ${label}`;
  const { context, page, errors } = await open(browser, options, { seed: bank(12) });
  await load(page);
  await openMenu(page);
  await page.keyboard.press('Tab');
  for (let i = 0; i < 6; i++) {
    if (await page.evaluate(() => document.activeElement?.classList.contains('sats'))) break;
    await page.keyboard.press('Tab');
  }
  const ring = await page.evaluate(() => {
    const el = document.activeElement;
    return {
      sats: el.classList.contains('sats'),
      visible: el.matches(':focus-visible'),
      outline: getComputedStyle(el).outlineStyle,
    };
  });
  check(
    `${label}: ring on Sats after Tab`,
    ring.sats && ring.visible && ring.outline !== 'none',
    JSON.stringify(ring),
  );
  await page.keyboard.press('Enter');
  await wait(page, 900);
  const inside = await page.evaluate(() => {
    const el = document.activeElement.closest('.sats-mulighed');
    return el ? getComputedStyle(el).outlineStyle : null;
  });
  check(
    `${label}: ring on the first choice after keyboard opening`,
    inside && inside !== 'none',
    inside,
  );
  await page.keyboard.press('ArrowDown');
  await wait(page, 200);
  check(
    `${label}: arrow keys move the choice`,
    await page.evaluate(() => document.querySelectorAll('.sats-mulighed input')[1].checked),
  );
  await page.keyboard.press('Escape');
  await wait(page, 900);
  const back = await page.evaluate(() => ({
    open: document.querySelector('#spil').open,
    bet: document.querySelector('#spil').classList.contains('paa-sats'),
    list: getComputedStyle(document.querySelector('#spil ol')).display,
    onSats: document.activeElement?.classList.contains('sats'),
    ring: document.activeElement?.matches(':focus-visible'),
  }));
  check(
    `${label}: Esc closes the bet view back to the list`,
    back.open && !back.bet && back.list !== 'none',
    JSON.stringify(back),
  );
  check(
    `${label}: focus is back on Sats with a ring after keyboard use`,
    back.onSats && back.ring,
    JSON.stringify(back),
  );
  await page.keyboard.press('Escape');
  await wait(page, 1200);
  check(
    `${label}: a second Esc closes the menu`,
    !(await page.evaluate(() => document.querySelector('#spil').open)),
  );

  await openMenu(page);
  await page.locator('#spil .sats').nth(3).click();
  await wait(page, 900);
  await page.locator('.sats-tilbage').click();
  await wait(page, 900);
  check(
    `${label}: no ring after Tilbage by click`,
    await page.evaluate(() => !document.querySelector('#spil :focus-visible')),
  );
  check(
    `${label}: Tilbage leaves the bet view`,
    await page.evaluate(() => !document.querySelector('#spil').classList.contains('paa-sats')),
  );
  check(`${label}: focus run has no violations`, (await violations(page)).length === 0);
  check(`${label}: focus run has no page errors`, errors.length === 0, errors.join('\n'));
  await context.close();
};

const betNight = async (browser, label, options) => {
  step = `bet night ${label}`;
  const { context, page } = await open(browser, options, {
    dark: true,
    seed: { ...bank(40), ...scores('fang', HISTORY) },
  });
  await load(page);
  await openMenu(page);
  await page.locator('#spil .sats').first().click();
  await wait(page, 1100);
  await page.locator('.sats-mulighed').nth(1).click();
  await wait(page, 500);
  await shot(page, `bet-${label}-night`);
  await page.locator('.sats-spil').click();
  await waitForGame(page);
  await pause(page, true);
  await wait(page, 300);
  await shot(page, `pause-${label}-bet-night`);
  await pause(page, false);
  await endGame(page, 130);
  await wait(page, 1500);
  await shot(page, `over-${label}-win-night`);
  await page.evaluate(async () => (await import('/assets/js/games/arcade.js')).leaveGame());
  await wait(page, 1800);
  await page.locator('#spil .sats').first().click();
  await wait(page, 900);
  await page.locator('.sats-spil').click();
  await waitForGame(page);
  await endGame(page, 1);
  await wait(page, 1500);
  await shot(page, `over-${label}-loss-night`);
  await context.close();
};

const caveLine = async (browser, label, options) => {
  step = `cave line ${label}`;
  const { context, page, errors } = await open(browser, options, { seed: bank(30) });
  await load(page);
  const fire = (name, detail) =>
    page.evaluate(({ name, detail }) => document.dispatchEvent(new CustomEvent(name, { detail })), {
      name,
      detail,
    });
  const add = count =>
    page.evaluate(
      async count => (await import('/assets/js/cheese/bank.js')).addCheese(count, 'flugt'),
      count,
    );
  const line = () => page.locator('.over .sats-svar');
  await page.evaluate(async () => {
    await (await import('/assets/js/games/loader.js')).loadGame('fang');
    (await import('/assets/js/games/session.js')).startGame('fang');
  });
  await waitForGame(page);
  await endGame(page, 3);
  await wait(page, 1300);
  await fire('spil:start', { id: 'flugt' });
  await add(12);
  await fire('spil:slut', { id: 'flugt', score: 410, best: 410, record: true });
  check(
    `${label}: the cave line for 12`,
    (await line().textContent()) === 'Du samlede 12 oste.' && (await line().isVisible()),
  );
  await shot(page, `over-${label}-flugt-day`);
  await add(1);
  check(
    `${label}: cheese added right after the end still counts`,
    (await line().textContent()) === 'Du samlede 13 oste.',
  );
  await fire('spil:forlad', { id: 'flugt', mode: 'over' });
  await fire('spil:start', { id: 'flugt' });
  check(`${label}: the line is emptied on every start`, await line().isHidden());
  await add(1);
  await fire('spil:slut', { id: 'flugt', score: 12, best: 410, record: false });
  check(`${label}: the cave line for 1`, (await line().textContent()) === 'Du samlede 1 ost.');
  await fire('spil:forlad', { id: 'flugt', mode: 'over' });
  await fire('spil:start', { id: 'flugt' });
  await fire('spil:slut', { id: 'flugt', score: 3, best: 410, record: false });
  check(`${label}: with none the line stays hidden`, await line().isHidden());
  await fire('spil:forlad', { id: 'flugt', mode: 'over' });
  await fire('spil:start', { id: 'flugt' });
  await add(4);
  await fire('spil:slut', { id: 'flugt', score: 50, best: 410, record: false });
  await fire('spil:forlad', { id: 'flugt', mode: 'over' });
  await fire('spil:start', { id: 'fang' });
  await fire('spil:slut', { id: 'fang', score: 3, best: 3, record: true });
  check(`${label}: a Kasino game after it shows no leftover`, await line().isHidden());
  check(`${label}: flugt writes no seneste`, (await read(page, 'bmo-flugt-seneste')) === null);
  check(`${label}: cave line no violations`, (await violations(page)).length === 0);
  check(`${label}: cave line no page errors`, errors.length === 0, errors.join('\n'));
  await context.close();
};

const cardWords = async (browser, options) => {
  step = 'chip card';
  const a = await open(browser, options, { seed: bank(128) });
  await load(a.page);
  await a.page.locator('.by-chip').click();
  await wait(a.page, 400);
  const lines = await a.page.locator('.by-maal p, .by-kort .by-ialt').allTextContents();
  check(
    'card: the bank and the next hat on top, the street slices below',
    /^Din ost: 128\|Næste hat: Festhat\. Du har ost nok\.\|Ost samlet: \d+ af 14$/.test(
      lines.join('|'),
    ),
    lines.join('|'),
  );
  await a.page.evaluate(() => {
    const card = document.querySelector('.by-kort');
    card.scrollTop = card.scrollHeight;
  });
  await wait(a.page, 300);
  await a.page.screenshot({ path: path.join(SHOTS, 'chipkort-desk-128-day.png') });
  check(
    'card: the chip label says the bank',
    (await a.page.locator('.by-chip').getAttribute('aria-label')).endsWith(
      '128 oste, nok til en festhat',
    ),
  );
  await a.context.close();
  const b = await open(browser, options);
  await load(b.page);
  check(
    'card: an empty bank still says what cheese is for',
    (await b.page.locator('.by-maal p').allTextContents()).join('|') ===
      'Din ost: 0|Næste hat: Festhat. Du mangler 10 oste.',
  );
  check(
    'card: label as today',
    (await b.page.locator('.by-chip').getAttribute('aria-label')).endsWith('0 af 14 oste'),
  );
  await b.context.close();
};

const firstSlice = async (browser, options) => {
  step = 'first slice';
  const { context, page, errors } = await open(browser, options, {
    seed: { 'bmo-by-ost': JSON.stringify(['g0', 'g1', 'g2']) },
  });
  await load(page);
  check('start fixed before any slice: 3', (await read(page, 'bmo-ostebank')) === '3');
  await page.keyboard.down('Space');
  await wait(page, 90);
  await page.keyboard.up('Space');
  await wait(page, 900);
  check(
    'the first new slice counts once: 4',
    (await read(page, 'bmo-ostebank')) === '4',
    await read(page, 'bmo-ostebank'),
  );
  check('the chip shows 4', (await chipNumber(page)) === '4');
  check('first slice: no errors', errors.length === 0, errors.join('\n'));
  await context.close();
};

(async () => {
  await pureTargets();
  let browser = await chromium.launch();
  const desk = { viewport: { width: 1440, height: 900 } };
  await bankModule(browser);
  await chipChecks(browser, 'desk', desk, 'desk');
  await chipChecks(
    browser,
    'w320',
    { viewport: { width: 320, height: 640 }, hasTouch: true },
    'w320',
  );
  await chipBehaviour(browser);
  await cardWords(browser, desk);
  await firstSlice(browser, desk);
  await caveLine(browser, 'desk', desk);
  await menuChecks(browser, 'desk', desk);
  await menuChecks(browser, 'w320', { viewport: { width: 320, height: 640 }, hasTouch: true });
  await betFlow(browser, 'desk', desk);
  await limits(browser, 'desk', desk);
  await focusChecks(browser, 'desk', desk);
  await betNight(browser, 'desk', desk);
  await betNight(browser, 'w320', { viewport: { width: 320, height: 640 }, hasTouch: true });
  await browser.close();
  browser = await webkit.launch();
  await chipChecks(browser, 'iphone', devices['iPhone 14'], 'iphone');
  await caveLine(browser, 'iphone', devices['iPhone 14']);
  await menuChecks(browser, 'iphone', devices['iPhone 14']);
  await betFlow(browser, 'iphone', devices['iPhone 14']);
  await limits(browser, 'iphone', devices['iPhone 14']);
  await betNight(browser, 'iphone', devices['iPhone 14']);
  await browser.close();
  console.log(`ost_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(error => {
  console.log('CRASH', `[${step}]`, error.stack || error);
  process.exit(1);
});
