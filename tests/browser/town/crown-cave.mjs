import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8913').replace(/\/$/, '');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition|Transition was skipped|due to access control checks/;
const BOT = fs.readFileSync(path.join(ROOT, 'tests/support/flugt-bot.mjs'), 'utf8');
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const TABLET = { viewport: { width: 820, height: 1180 } };
const PHONE = devices['iPhone 13'];
const sideways = (width, height) => ({
  ...PHONE,
  viewport: { width, height },
  screen: { width, height },
});
let ok = 0;
let fail = 0;
const checker = tag => (name, passed, info) => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', `[${tag}]`, name, info === undefined ? '' : JSON.stringify(info));
  }
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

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

const prepare = ({ seed, dark }) => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', e =>
    window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
  );
  document.addEventListener('DOMContentLoaded', () => {
    const section = document.querySelector('section.gade');
    section?.addEventListener('gade:skridt', e => (window.__p = e.detail.p));
  });
  if (sessionStorage.getItem('__seeded')) return;
  sessionStorage.setItem('__seeded', '1');
  for (const key of ['bmo-rum', 'bmo-by', 'bmo-holger-hej', 'bmo-herold', 'bmo-lulu', 'bmo-vogter'])
    localStorage.setItem(key, '1');
  localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  sessionStorage.setItem('bmo-nyhed-vist', '1');
  localStorage.setItem('bmo-by-ost', JSON.stringify(Array.from({ length: 20 }, (_, n) => `g${n}`)));
  if (dark) localStorage.setItem('bmo-mode', 'dark');
  for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
};

const fresh = async (browser, options, { seed = {}, dark = false, calm = false } = {}) => {
  const context = await browser.newContext({
    ...options,
    serviceWorkers: 'block',
    reducedMotion: calm ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(prepare, {
    seed: { 'bmo-ostebank': '27', 'bmo-hatte': '["fest"]', 'bmo-hat': 'fest', ...seed },
    dark,
  });
  await context.route(/\/api\/(stat|samtykke)\.php/, route =>
    route.fulfill({ status: 204, body: '' }),
  );
  await context.route(`${BASE}/__flugt_bot.mjs`, route =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: BOT }),
  );
  await context.route(/\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(BASE).origin || url.pathname.replace(/index\.html$/, '') !== '/')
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
  page.errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !TEARDOWN.test(m.text())) page.errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !TEARDOWN.test(e.message) && page.errors.push(e.message.slice(0, 200)));
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade.spil .by-chip');
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  await page.evaluate(async () => {
    const [{ state }, { police }, hats] = await Promise.all([
      import('/assets/js/core/state.js'),
      import('/assets/js/flugt/police.js'),
      import('/assets/js/kiosk/hats.js'),
    ]);
    window.__t = { state, police, hats };
  });
  return { context, page };
};

const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));
const steal = async page => {
  await page.evaluate(() => document.querySelector('.h-kiosk').click());
  await page.waitForSelector('#kiosk:not([hidden])');
  await filmOver(page);
  await page.waitForFunction(() =>
    document
      .querySelector('#kiosk')
      .getAnimations()
      .every(a => a.playState === 'finished'),
  );
  await page.click('.kiosk-hat[data-hat="krone"]');
  await page.click('.kiosk-stjael');
  await page.waitForSelector('.jagt-lag', { state: 'attached', timeout: 9000 });
  return Date.now();
};

const toSign = async page => {
  await page.evaluate(() => (location.hash = '#bolleflugten'));
  await page.waitForFunction(
    () =>
      (window.__still === window.__p && window.__p > 1000) ||
      ((window.__still = window.__p), false),
    null,
    { polling: 400, timeout: 20000 },
  );
};

const goIn = async (page, options) => {
  if (options.hasTouch) await page.locator('.flugt-skilt').tap();
  else await page.locator('.flugt-skilt').click();
  return page
    .waitForFunction(
      () =>
        window.__t.state.mode === 'play' &&
        window.__t.state.game?.game &&
        window.__t.police.seen === 2,
      null,
      { timeout: 8000 },
    )
    .then(
      () => true,
      () => false,
    );
};

const band = page =>
  page
    .waitForFunction(
      () =>
        document
          .querySelector('.snuppet-baand')
          ?.getAnimations()
          .every(a => a.playState === 'finished'),
      null,
      { timeout: 60000 },
    )
    .then(() =>
      page.evaluate(() => ({
        word: document.querySelector('.snuppet-ord').textContent,
        lines: [...document.querySelectorAll('.snuppet-tekst span')].map(s => s.textContent),
        bank: localStorage.getItem('bmo-ostebank'),
        card: !document.querySelector('.over').hidden,
        said: [...document.querySelectorAll('body > .jagt-sagt, .gade > .jagt-sagt')].map(
          el => el.textContent,
        ),
      })),
    );

const after = page =>
  page.evaluate(() => ({
    bank: localStorage.getItem('bmo-ostebank'),
    worn: localStorage.getItem('bmo-hat'),
    owned: localStorage.getItem('bmo-hatte'),
    hat: window.__t.hats.wornHat(),
    chase: document.documentElement.classList.contains('jagt'),
    police: window.__t.police.on,
    left: document.querySelectorAll('[class*="jagt"], [class*="snuppet"], link[href*="heist"]')
      .length,
    keys: Object.keys(localStorage).sort().join(' '),
    stop: document.querySelector('.gade').dataset.stop,
  }));

const clean = async (page, check) =>
  check(
    'csp and errors',
    !(await page.evaluate(() => window.__csp.length)) && !page.errors.length,
    [await page.evaluate(() => window.__csp), page.errors],
  );

const cave = async (browser, options, tag, { calm = false } = {}) => {
  const check = checker(`${tag} cave${calm ? ' calm' : ''}`);
  const { context, page } = await fresh(browser, options, { calm });
  const keysBefore = (await after(page)).keys;
  const t0 = await steal(page);
  await toSign(page);
  const brink = await page.evaluate(() => ({
    barrier: document.querySelectorAll('.jagt-spaerring').length,
    sign: getComputedStyle(document.querySelector('.flugt-skilt')).visibility,
  }));
  check('the brink is open', brink.barrier === 0 && brink.sign === 'visible', brink);
  check('the run starts with the officers in view', await goIn(page, options));
  check(
    'reduced motion: the officers stand',
    (await page.evaluate(() => window.__t.police.still)) === calm,
  );
  check(
    'the screen reader hears that the police follow',
    (await page.evaluate(() => document.querySelector('body > .jagt-sagt')?.textContent)) ===
      'Politiet følger efter dig ind i hulen.',
  );
  await page.keyboard.press('Escape');
  check('Esc pauses the run', await page.evaluate(() => window.__t.state.paused));
  const paused = Date.now();
  await sleep(5000);
  const held = (Date.now() - paused) / 1000;
  await page.keyboard.press('Escape');
  check('Esc goes on', !(await page.evaluate(() => window.__t.state.paused)));
  const text = await band(page);
  const total = (Date.now() - t0) / 1000;
  const seconds = Number(/^Du holdt i (\d+) sekunder\.$/.exec(text.lines[0])?.[1]);
  check('a crash ends in the band', text.word === 'Snuppet!', text);
  check('the pause holds the clock', seconds <= total - held + 0.5 && seconds >= total - held - 3, {
    seconds,
    total,
    held,
  });
  check('the bail line', text.lines[1] === 'Kautionen kostede al din ost.', text);
  check('the card waits for the band', !text.card, text);
  check('the end is said', text.said.includes(`Snuppet! ${text.lines.join(' ')}`), text);
  check('not paid yet', Number(text.bank) >= 27, text);
  await page.waitForSelector('.over:not([hidden])', { timeout: 9000 });
  const end = await after(page);
  check('then the game card', true);
  check('the cheese is 0', end.bank === '0', end);
  check('the crown is gone', end.hat === 'fest' && end.worn === 'fest', end);
  check('the chase is over', !end.chase && !end.police && end.left === 0, end);
  check(
    'nothing new is saved',
    end.keys
      .split(' ')
      .every(
        k =>
          keysBefore.includes(k) ||
          /^bmo-(gade|by-vink|by-fest|flugt-rekord|flugt-seneste|navn.*)$/.test(k),
      ),
    [keysBefore, end.keys],
  );
  await page.click('.again');
  await page.waitForFunction(() => window.__t.state.mode === 'play' && window.__t.state.game?.game);
  await sleep(600);
  check(
    'Igen is an ordinary run',
    await page.evaluate(() => !window.__t.police.on && window.__t.police.seen === 0),
  );
  await page.waitForFunction(() => window.__t.state.mode === 'over', null, { timeout: 30000 });
  await sleep(1200);
  check(
    'no band after an ordinary crash',
    await page.evaluate(
      () => !document.querySelector('.snuppet-lag') && !document.querySelector('.over').hidden,
    ),
  );
  await clean(page, check);
  await context.close();
};

const giveUp = async (browser, options, tag, how) => {
  const check = checker(`${tag} leaving by ${how}`);
  const { context, page } = await fresh(browser, options);
  await steal(page);
  await toSign(page);
  check('in the run', await goIn(page, options));
  if (how === 'pause') {
    await page.keyboard.press('Escape');
    await page.waitForSelector('.pause:not([hidden]) .quit');
    await page.click('.quit');
  } else await page.evaluate(() => history.back());
  const text = await band(page);
  check(
    'leaving ends in the band',
    text.word === 'Snuppet!' && /^Du holdt i \d+ sekunder\.$/.test(text.lines[0]),
    text,
  );
  const settled = await page
    .waitForFunction(
      () =>
        [...document.querySelectorAll('.jagt-betjent > div')].every(el =>
          el.getAnimations().every(a => a.playState === 'finished'),
        ),
      null,
      { timeout: 4000 },
    )
    .then(
      () => true,
      () => false,
    );
  const standing = await page.evaluate(() => ({
    quiet: document.querySelectorAll('.jagt-stille').length,
    officers: [...document.querySelectorAll('.jagt-betjent > div')].map(el => ({
      height: Math.round(el.getBoundingClientRect().height),
      held: el.getAnimations().filter(a => a.playState === 'paused').length,
    })),
  }));
  check('the chase layer is not held quiet', standing.quiet === 0, standing);
  check(
    'both officers stand in the street, taller than 0 px',
    settled &&
      standing.officers.length === 2 &&
      standing.officers.every(o => o.height > 0 && o.held === 0),
    [settled, standing],
  );
  await page.waitForFunction(
    () =>
      !document.querySelector('.snuppet-lag, .jagt-lag, link[href*="heist"]') &&
      document.querySelector('.by-tal').textContent === '0',
    null,
    { timeout: 15000 },
  );
  const end = await after(page);
  check(
    'back at the start with no cheese and no crown',
    end.stop === '0' && end.bank === '0' && end.hat === 'fest' && !end.chase && !end.police,
    end,
  );
  check(
    'the game is closed',
    await page.evaluate(
      () =>
        window.__t.state.mode === 'idle' && !document.documentElement.classList.contains('playing'),
    ),
  );
  await clean(page, check);
  await context.close();
};

const drive = page =>
  page.evaluate(async () => {
    const [{ loadedGames }, sim, bot] = await Promise.all([
      import('/assets/js/core/state.js'),
      import('/assets/js/games/sim/flugt.js'),
      import('/__flugt_bot.mjs'),
    ]);
    const state = window.__t.state;
    let brain = null;
    let mine = null;
    const loop = () => {
      const game = state.game && state.game.game;
      const view = loadedGames.flugt;
      if (game && !game.over && !state.paused && view) {
        if (mine !== game) {
          mine = game;
          brain = bot.createBot(sim);
        }
        for (const code of brain.decide(game)) {
          if (code === 'd')
            view.down({ pointerId: 1, clientX: 10, clientY: 10, pointerType: 'touch' });
          else if (code === 'e') view.up({ pointerId: 1, clientX: 10, clientY: 10 });
        }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });

const hiddenInCave = async (browser, options, tag) => {
  const check = checker(`${tag} hidden tab in the cave`);
  const { context, page } = await fresh(browser, options);
  const t0 = await steal(page);
  await toSign(page);
  check('in the run', await goIn(page, options));
  await drive(page);
  await sleep(1000);
  const mark = Date.now();
  await page.evaluate(() =>
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }),
  );
  await sleep(6000);
  await page.evaluate(() => delete document.hidden);
  const held = (Date.now() - mark) / 1000;
  check(
    'the run is still on after the hidden spell',
    await page.evaluate(() => window.__t.state.mode === 'play'),
  );
  await page.evaluate(() => history.back());
  const text = await band(page);
  const total = (Date.now() - t0) / 1000;
  const seconds = Number(/^Du holdt i (\d+) sekunder\.$/.exec(text.lines[0])?.[1]);
  check('the run ends in the band', text.word === 'Snuppet!', text);
  check('the chase clock stood still while the tab was hidden', seconds <= total - held + 0.5, {
    seconds,
    total,
    held,
  });
  check('the clock ran before and after', seconds >= 1, { seconds });
  await clean(page, check);
  await context.close();
};

const offline = async (browser, options, tag) => {
  const check = checker(`${tag} sprite fails in the cave`);
  const { context, page } = await fresh(browser, options);
  let asked = 0;
  await context.route(/\/assets\/heist\.svg/, route => {
    asked++;
    if (asked === 1) return route.fallback();
    return route.abort();
  });
  await steal(page);
  await toSign(page);
  const before = asked;
  if (options.hasTouch) await page.locator('.flugt-skilt').tap();
  else await page.locator('.flugt-skilt').click();
  await page.waitForFunction(() => window.__t.state.mode === 'play' && window.__t.state.game?.game);
  await sleep(3500);
  const tries = asked - before;
  check('no officers are drawn', await page.evaluate(() => window.__t.police.seen === 0));
  check('a failed sprite is asked for at most once a second', tries >= 1 && tries <= 5, {
    asked,
    before,
    tries,
  });
  await context.close();
};

const restored = page =>
  page.evaluate(async () => {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    await wait(300);
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await wait(700);
  });

const bfcache = async (browser, options, tag) => {
  const check = checker(`${tag} back and forward cache`);
  const { context, page } = await fresh(browser, options);
  await steal(page);
  const walk = () => page.evaluate(() => window.__p);
  const before = await walk();
  await restored(page);
  const street = await page.evaluate(() => ({
    chase: document.documentElement.classList.contains('jagt'),
    layer: document.querySelectorAll('.jagt-lag').length,
    quiet: document.querySelectorAll('.jagt-stille').length,
    held: document
      .querySelector('.jagt-lag')
      .getAnimations({ subtree: true })
      .filter(a => a.playState === 'paused').length,
    door: document.documentElement.className.match(/hus-ud|fra-hus-ud/)?.[0] || '',
    over: document.querySelectorAll('.snuppet-lag').length,
  }));
  check(
    'back in the street the chase goes on',
    street.chase && street.layer === 1 && street.quiet === 0 && street.held === 0 && !street.over,
    street,
  );
  check('no door transition is left over', street.door === '', street);
  await page.keyboard.down('ArrowRight');
  await sleep(900);
  await page.keyboard.up('ArrowRight');
  check('he can still run', (await walk()) > before + 20, [before, await walk()]);
  await toSign(page);
  check('in the run', await goIn(page, options));
  await restored(page);
  const inside = await page.evaluate(() => ({
    mode: window.__t.state.mode,
    paused: window.__t.state.paused,
    police: window.__t.police.on,
    seen: window.__t.police.seen,
    chase: document.documentElement.classList.contains('jagt'),
  }));
  check(
    'back in the cave the run goes on with both officers',
    inside.mode === 'play' && inside.police && inside.seen === 2 && inside.chase,
    inside,
  );
  await page.evaluate(() => history.back());
  const text = await band(page);
  check('leaving still ends in the band', text.word === 'Snuppet!', text);
  await clean(page, check);
  await context.close();
};

const barricade = async (browser, options, tag, { calm = false, dark = false } = {}) => {
  const check = checker(`${tag} barricade${calm ? ' calm' : ''}${dark ? ' night' : ''}`);
  const { context, page } = await fresh(browser, options, { calm, dark });
  const look = () =>
    page.evaluate(() => {
      const box = el => document.querySelector(el).getBoundingClientRect();
      const walker = box('.bollenaut');
      const bar = box('.gade-sperre');
      const gate = box('.kortknap');
      const castle = box('li.borg');
      return {
        walkerLeft: Math.round(walker.left),
        walkerMid: Math.round(walker.left + walker.width / 2),
        gate: Math.round(gate.left + gate.width / 2),
        barLeft: Math.round(bar.left),
        barRight: Math.round(bar.right),
        castle: Math.round(castle.left),
        width: innerWidth,
        p: window.__p,
        sx: document.querySelector('.gade-strip').scrollLeft,
        tone: getComputedStyle(document.querySelector('.gade-sperre'))
          .getPropertyValue('--sperre-planke')
          .trim(),
      };
    });
  const start = await look();
  const rest = Math.min(0.5, options.viewport.width < 768 ? 0.62 : 0.3) * start.width;
  check(
    'the first view is as before: the gate where it stood',
    Math.abs(start.walkerMid - start.gate) <= 2 && Math.abs(start.gate - rest) <= 2,
    start,
  );
  if (calm) {
    await page.evaluate(() => (document.querySelector('.gade-strip').scrollLeft = 0));
    await sleep(500);
  } else {
    await page.keyboard.down('ArrowLeft');
    await sleep(3500);
    await page.keyboard.up('ArrowLeft');
    await sleep(900);
  }
  const end = await look();
  check('the barricade is seen whole', end.barLeft >= 0 && end.barRight < end.width, end);
  check("the barricade stands at the street's left edge", end.barLeft <= 24, end);
  check(
    calm ? 'he is never past the barricade' : 'he stops at the barricade',
    end.walkerLeft >= end.barRight - 2 && (calm || end.walkerLeft - end.barRight < 40),
    end,
  );
  check('the barricade is clear of Bolleborgen', end.barRight <= end.castle + 2, end);
  if (!calm) {
    await page.keyboard.down('ArrowLeft');
    await sleep(900);
    await page.keyboard.up('ArrowLeft');
    await sleep(500);
    const again = await look();
    check(
      'he cannot go further',
      Math.abs(again.p - end.p) < 1 && again.walkerLeft === end.walkerLeft,
      [end, again],
    );
  }
  check('night tones', dark ? end.tone === '#9194ab' : end.tone === '', end.tone);
  if (!calm) {
    await steal(page);
    await page.waitForFunction(() => document.querySelectorAll('.jagt-bil').length >= 1, null, {
      timeout: 6000,
    });
    const order = await page.evaluate(() => {
      const strip = [...document.querySelector('.gade-strip').children];
      const pynt = document.querySelector('.gade-pynt');
      const lag = document.querySelector('.jagt-lag');
      return {
        after: strip.indexOf(lag) > strip.indexOf(pynt),
        z: [getComputedStyle(pynt).zIndex, getComputedStyle(lag).zIndex],
      };
    });
    check(
      'a car comes in past it, in front of its planks',
      order.after && order.z.every(z => z === 'auto'),
      order,
    );
  }
  await clean(page, check);
  await context.close();
};

const frames = async (browser, options, tag) => {
  const check = checker(`${tag} frames`);
  const count = page =>
    page.evaluate(
      () =>
        new Promise(resolve => {
          const gaps = [];
          const t0 = performance.now();
          let last = t0;
          const tick = now => {
            gaps.push(now - last);
            last = now;
            if (now - t0 < 4000) return requestAnimationFrame(tick);
            resolve(Math.round((gaps.length / (now - t0)) * 1000));
          };
          requestAnimationFrame(tick);
        }),
    );
  const run = async chase => {
    const { context, page } = await fresh(browser, options);
    if (chase) await steal(page);
    await toSign(page);
    await drive(page);
    if (options.hasTouch) await page.locator('.flugt-skilt').tap();
    else await page.locator('.flugt-skilt').click();
    await page.waitForFunction(
      () => window.__t.state.mode === 'play' && window.__t.state.game?.game,
    );
    await sleep(1500);
    const fps = await count(page);
    const seen = await page.evaluate(() => window.__t.police.seen);
    const alive = await page.evaluate(() => window.__t.state.mode === 'play');
    await context.close();
    return { fps, seen, alive };
  };
  const plain = await run(false);
  const chase = await run(true);
  console.log(
    `  ${tag}: ${plain.fps} frames a second in the game, ${chase.fps} with the officers (${chase.seen} in view)`,
  );
  check(
    'the officers are in view while measured',
    chase.seen === 2 && chase.alive && plain.alive,
    chase,
  );
  check('no more than one frame a second lower', chase.fps >= plain.fps - 1, [plain, chase]);
};

const want = name => !ONLY || ONLY.includes(name);
(async () => {
  for (const [launcher, groups] of [
    [
      chromium,
      [
        ['barricade', b => barricade(b, DESKTOP, '1440')],
        ['barricade', b => barricade(b, DESKTOP, '1440', { dark: true })],
        ['barricade', b => barricade(b, TABLET, '820')],
        ['barricade', b => barricade(b, DESKTOP, '1440', { calm: true })],
        ['cave', b => cave(b, DESKTOP, 'computer')],
        ['cave', b => cave(b, DESKTOP, 'computer', { calm: true })],
        ['leave', b => giveUp(b, DESKTOP, 'computer', 'pause')],
        ['leave', b => giveUp(b, DESKTOP, 'computer', 'back')],
        ['hidden', b => hiddenInCave(b, DESKTOP, 'computer')],
        ['cache', b => bfcache(b, DESKTOP, 'computer')],
        ['offline', b => offline(b, DESKTOP, 'computer')],
      ],
    ],
    [
      webkit,
      [
        ['barricade', b => barricade(b, PHONE, '393')],
        ['barricade', b => barricade(b, PHONE, '393', { dark: true })],
        ['barricade', b => barricade(b, PHONE, '393', { calm: true })],
        ['barricade', b => barricade(b, sideways(667, 375), '667x375')],
        ['barricade', b => barricade(b, sideways(740, 360), '740x360')],
        ['barricade', b => barricade(b, sideways(568, 320), '568x320')],
        ['barricade', b => barricade(b, sideways(844, 390), '844x390')],
        ['cave', b => cave(b, PHONE, 'iphone')],
        ['cave', b => cave(b, PHONE, 'iphone', { calm: true })],
        ['leave', b => giveUp(b, PHONE, 'iphone', 'back')],
        ['hidden', b => hiddenInCave(b, PHONE, 'iphone')],
        ['cache', b => bfcache(b, PHONE, 'iphone')],
        ['frames', b => frames(b, PHONE, 'iphone')],
      ],
    ],
  ]) {
    const wanted = groups.filter(([name]) => want(name));
    if (!wanted.length) continue;
    const browser = await launcher.launch();
    for (const [name, run] of wanted)
      await run(browser).catch(error => {
        fail++;
        console.log('FAIL', name, String(error).slice(0, 400));
      });
    await browser.close();
  }
  console.log(`heist_cave_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
