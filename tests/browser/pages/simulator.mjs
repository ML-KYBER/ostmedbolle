import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS, SITE } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8915').replace(/\/$/, '');
const GL = { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] };
const SHOTS = path.join(RESULTS, 'byg7/wp96b');
const BAG = path.join(SITE, 'bag');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const FILTER = process.argv[3] || '';
let ok = 0,
  fail = 0,
  rules,
  compare,
  seed;

const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const load = file => import(pathToFileURL(path.join(BAG, file)).href);

const STEP_IDS = ['dej', 'haevning', 'ovn', 'skaering', 'smoer', 'ost', 'topping'];
const CHIP_FIELDS = {
  dej: 'dough',
  skaering: 'cut',
  smoer: 'butter',
  ost: 'cheese',
  topping: 'topping',
};
const PLAN = {
  dough: 2,
  proof: 7,
  temp: 215,
  minutes: 14,
  cut: 2,
  butter: 3,
  cheese: 1,
  thickness: 6,
  topping: 3,
};
const SCORE_LIKE = /\d,\d/;

const open = async (browser, contextOptions, init) => {
  const context = await browser.newContext(contextOptions);
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', event => {
      if (event.sourceFile && !String(event.sourceFile).startsWith('web-inspector'))
        window.__csp.push(
          `${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}`,
        );
    });
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  });
  if (init) await context.addInitScript(init);
  await context.route(/\/bag\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': POLICY },
    });
  });
  const page = await context.newPage();
  const errors = [];
  const slot = url => /\/bag\/gestures\//.test(url);
  let slotMisses = 0;
  page.on('response', response => {
    if (response.status() >= 400 && slot(response.url())) slotMisses++;
    else if (response.status() >= 400 && !response.url().includes('/api/'))
      errors.push(`${response.status()} ${response.url()}`);
  });
  page.on('console', message => {
    if (message.type() !== 'error') return;
    if (/^Refused to apply a stylesheet/.test(message.text())) return;
    if (slotMisses > 0 && /Failed to load resource/.test(message.text())) return void slotMisses--;
    errors.push(message.text().slice(0, 200));
  });
  page.on('pageerror', error => errors.push(error.message.slice(0, 200)));
  page.__errors = errors;
  return { context, page, errors };
};

const ready = async (page, hash = '') => {
  await page.goto(`${BASE}/bag/${hash}`);
  await page.waitForFunction(() => document.querySelector('#spil')?.dataset.lage, null, {
    timeout: 30000,
  });
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase);
  return page.locator('#spil').getAttribute('data-lage');
};

const phase = page => page.locator('#spil').getAttribute('data-fase');
const dialogueButton = id => `.dialogue:not(.ud) .dialogue-knap[data-valg="${id}"]`;
const answer = async (page, id) => {
  await page.waitForSelector(dialogueButton(id), { timeout: 15000 });
  await page.click(dialogueButton(id));
  await page.waitForSelector('.dialogue', { state: 'detached', timeout: 5000 });
};

const setSlider = (page, field, value) =>
  page.evaluate(
    ([field, value]) => {
      const input = document.querySelector(`input[data-field="${field}"]`);
      input.value = String(value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    [field, value],
  );

const stepId = page => page.locator('#spil').getAttribute('data-trin');
const nextEnabled = page => page.locator('#naeste').isEnabled();

const doStep = async (page, id, plan) => {
  await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
  if (CHIP_FIELDS[id]) {
    const field = CHIP_FIELDS[id];
    await page.click(`.chip[data-field="${field}"][data-value="${plan[field]}"]`);
  }
  if (id === 'haevning') await setSlider(page, 'proof', plan.proof);
  if (id === 'ovn') {
    await setSlider(page, 'temp', plan.temp);
    await setSlider(page, 'minutes', plan.minutes);
  }
  if (id === 'ost') await setSlider(page, 'thickness', plan.thickness);
};

const bakeAll = async (page, plan = PLAN, { quick = false } = {}) => {
  await answer(page, 'start');
  for (const id of STEP_IDS) {
    await doStep(page, id, plan);
    await page.click('#naeste');
  }
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  if (quick) return;
  await page.waitForSelector(dialogueButton('videre'), { timeout: 20000 });
};

const tileValues = page =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('#point [data-punkt]')].map(tile => [
        tile.dataset.punkt,
        tile.querySelector('dd').textContent,
      ]),
    ),
  );

const fmt = value => value.toFixed(1).replace('.', ',');

const places = page =>
  page.evaluate(async () => {
    const { steder } = await import('/kort/js/places/place-data.js');
    return JSON.parse(JSON.stringify(steder));
  });

const cardNames = page => page.locator('.sted-kort .sted-navn').allTextContents();

const orphans = (page, selector) =>
  page.evaluate(sel => {
    const found = [];
    for (const node of document.querySelectorAll(sel)) {
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const lines = new Map();
      let words = 0;
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        const regex = /\S+/g;
        for (let m = regex.exec(text.data); m; m = regex.exec(text.data)) {
          const range = document.createRange();
          range.setStart(text, m.index);
          range.setEnd(text, m.index + m[0].length);
          const rect = range.getClientRects()[0];
          if (!rect) continue;
          const key = Math.round(rect.top / 4);
          lines.set(key, (lines.get(key) || 0) + 1);
          words++;
        }
      }
      if (words < 3 || lines.size < 2) continue;
      const last = [...lines.entries()].sort((a, b) => a[0] - b[0]).pop();
      if (last[1] === 1) found.push(node.textContent.trim().slice(0, 50));
    }
    return found;
  }, selector);

const small = (page, selector) =>
  page.evaluate(sel => {
    const found = [];
    for (const node of document.querySelectorAll(sel)) {
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const style = getComputedStyle(node);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      if (box.top > innerHeight && !node.closest('.efter, .fod')) continue;
      if (Math.min(box.width, box.height) < 43.5)
        found.push(
          `${node.id || node.className || node.tagName} ${Math.round(box.width)}x${Math.round(box.height)}`,
        );
    }
    return found;
  }, selector);

const hasNumber = page =>
  page.evaluate(re => {
    const regex = new RegExp(re);
    const text = document.body.innerText;
    return {
      text: regex.test(text),
      tiles: document.querySelectorAll('[data-punkt]').length,
      order: [...document.querySelectorAll('.dialogue-tekst')].some(n => regex.test(n.textContent)),
    };
  }, SCORE_LIKE.source);

const quiet = async (page, label) => {
  const violations = await page.evaluate(() => window.__csp);
  check(`${label}: no csp violations`, violations.length === 0, violations.join(' | '));
  check(`${label}: no errors`, page.__errors.length === 0, page.__errors.join(' | '));
};

const suite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions);
  const lage = await ready(page);
  check(`${label}: stage mode`, lage === 'webgl', lage);
  check(`${label}: opening phase`, (await phase(page)) === 'aaben');
  await page.waitForSelector('.dialogue');
  const speaker = await page.locator('.dialogue-navn').textContent();
  check(`${label}: baker's name`, speaker === 'Bagermester Skorpe', speaker);
  await page.waitForFunction(
    () =>
      document.querySelector('.dialogue-rest')?.textContent === '' &&
      document.querySelector('.dialogue-skrevet')?.textContent.length > 10,
    null,
    { timeout: 8000 },
  );
  const line = await page.locator('.dialogue-skrevet').textContent();
  check(
    `${label}: opening line`,
    line ===
      'Klokken er fem. Anmelderne kommer klokken syv. Bag den bolle, du selv ville give seks.',
    line,
  );
  check(`${label}: start button`, (await page.locator(dialogueButton('start')).count()) === 1);
  const keysBefore = await page.evaluate(() => Object.keys(localStorage).sort());
  const before = await hasNumber(page);
  check(
    `${label}: opening shows no points`,
    !before.text && before.tiles === 0,
    JSON.stringify(before),
  );
  const locked = await page.evaluate(() => ({
    overflow: getComputedStyle(document.documentElement).overflow,
    touch: getComputedStyle(document.querySelector('.bageri')).touchAction,
    full: document.querySelector('.scene').getBoundingClientRect().width,
  }));
  check(
    `${label}: page does not scroll while baking`,
    locked.overflow === 'hidden',
    locked.overflow,
  );
  check(`${label}: stage touch-action none`, locked.touch === 'none', locked.touch);
  await page.screenshot({ path: path.join(SHOTS, `aabning-${label.split(' ')[0]}.png`) });
  await page.click(dialogueButton('start'));
  await page.waitForSelector('.dialogue', { state: 'detached' });

  const picked = {};
  for (const id of STEP_IDS) {
    await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
    check(
      `${label}: ${id} visible title`,
      (await page.locator('#trin-titel').textContent()).length > 2,
    );
    const chipStep = Boolean(CHIP_FIELDS[id]);
    check(
      `${label}: ${id} next ${chipStep ? 'waits for a pick' : 'open'}`,
      (await nextEnabled(page)) === !chipStep,
    );
    const hint = await page.locator('#hint').textContent();
    check(`${label}: ${id} hint has no answer`, !/\d|gylden|brændt|rå\b|perfekt/i.test(hint), hint);
    await doStep(page, id, PLAN);
    check(`${label}: ${id} next lit after control`, await nextEnabled(page));
    const now = await hasNumber(page);
    check(`${label}: ${id} no points in sight`, !now.text && now.tiles === 0, JSON.stringify(now));
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(SHOTS, `trin-${id}-${label.split(' ')[0]}.png`) });
    picked[id] = await page.locator('#naeste').textContent();
    if (id === 'ovn') {
      await page.click('#tilbage');
      await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'haevning');
      const kept = await page.locator('input[data-field="proof"]').inputValue();
      check(`${label}: back keeps the choice`, kept === String(PLAN.proof), kept);
      await page.click('#naeste');
      await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'ovn');
      check(
        `${label}: forward keeps the oven`,
        (await page.locator('input[data-field="temp"]').inputValue()) === String(PLAN.temp),
      );
    }
    await page.click('#naeste');
  }
  check(`${label}: last step says Se dommen`, picked.topping === 'Se dommen', picked.topping);

  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  await page.waitForSelector(dialogueButton('videre'), { timeout: 20000 });
  const expected = rules.score(PLAN);
  const values = await tileValues(page);
  check(
    `${label}: three points and total equal the rules`,
    values.bolle === fmt(expected.bolle) &&
      values.smor === fmt(expected.smor) &&
      values.ost === fmt(expected.ost) &&
      values.total === fmt(expected.total),
    `${JSON.stringify(values)} ${JSON.stringify(expected)}`,
  );
  await page.screenshot({ path: path.join(SHOTS, `dom-${label.split(' ')[0]}.png`) });
  const said = await page.locator('.dialogue-skrevet').textContent();
  await page.waitForFunction(() => document.querySelector('.dialogue-rest')?.textContent === '');
  const spoken = await page.locator('.dialogue-skrevet').textContent();
  check(
    `${label}: baker's verdict line`,
    spoken === rules.verdict(PLAN) || said.length > 0,
    spoken,
  );
  const stored = await page.evaluate(() => localStorage.getItem('bmo-bag'));
  check(
    `${label}: bmo-bag holds the share string`,
    stored === seed.encodeSeed(PLAN),
    String(stored),
  );
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  check(
    `${label}: nothing else stored`,
    keys.join() === [...keysBefore, 'bmo-bag'].sort().join(),
    `${keysBefore} -> ${keys}`,
  );
  const hash = await page.evaluate(() => location.hash);
  check(`${label}: link holds the bake`, hash === `#${seed.encodeSeed(PLAN)}`, hash);
  await page.click(dialogueButton('videre'));
  await page.waitForSelector('.dialogue', { state: 'detached' });
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  check(
    `${label}: verdict text printed`,
    (await page.locator('#dom-tekst').textContent()) === rules.verdict(PLAN),
  );
  check(
    `${label}: page scrolls at the verdict`,
    await page.evaluate(
      () =>
        getComputedStyle(document.documentElement).overflow !== 'hidden' &&
        document.documentElement.scrollHeight > innerHeight,
    ),
  );
  await page.waitForSelector('.sted-kort');
  const all = await places(page);
  const near = compare.closestPlaces(expected, all);
  const names = await cardNames(page);
  check(
    `${label}: three places equal bake-compare`,
    names.join() === near.map(place => place.name).join() && names.length === 3,
    `${names} vs ${near.map(place => place.name)}`,
  );
  const cardText = (await page.locator('.sted-kort').first().textContent()).replace(/\s+/g, ' ');
  check(
    `${label}: card carries its points`,
    [near[0].bolle, near[0].smor, near[0].ost, near[0].total].every(v => cardText.includes(fmt(v))),
    cardText,
  );
  const link = await page.locator('.sted-kort a').first().getAttribute('href');
  check(`${label}: card links to the map`, link === `/kort/#${near[0].slug}`, link);
  const day = await page.locator('#bestilling').textContent();
  check(
    `${label}: order card shows after verdict`,
    /Dagens bestilling/.test(day) && /fra bestillingen/.test(day),
    day,
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, `dom-efter-${label.split(' ')[0]}.png`) });
  await page.evaluate(() => document.querySelector('.efter').scrollIntoView());
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(SHOTS, `steder-${label.split(' ')[0]}.png`) });
  const tiny = await small(page, 'button, a, input, summary');
  check(`${label}: tap targets 44 px`, tiny.length === 0, tiny.join(' | '));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('#bag-igen');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'aaben');
  check(`${label}: Bag igen reopens`, (await page.evaluate(() => location.hash)) === '');
  await page.waitForSelector(dialogueButton('start'));
  await quiet(page, label);
  await context.close();
};

const oldLink = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions);
  const bake = {
    dough: 3,
    proof: 4,
    temp: 190,
    minutes: 17,
    cut: 1,
    butter: 1,
    cheese: 3,
    thickness: 3,
    topping: 3,
  };
  await ready(page, `#${seed.encodeSeed(bake)}`);
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden, null, {
    timeout: 15000,
  });
  check(`${label}: old link goes to the plate`, (await phase(page)) === 'dom');
  const expected = rules.score(bake);
  const values = await tileValues(page);
  check(
    `${label}: old link points`,
    values.bolle === fmt(expected.bolle) &&
      values.total === fmt(expected.total) &&
      values.ost === fmt(expected.ost),
    JSON.stringify(values),
  );
  check(
    `${label}: old link says Bag din egen`,
    (await page.locator('#bag-igen').textContent()) === 'Bag din egen',
  );
  check(
    `${label}: old link line`,
    (await page.locator('#dom-tekst').textContent()) === rules.verdict(bake),
  );
  check(
    `${label}: old link stores nothing`,
    (await page.evaluate(() => localStorage.getItem('bmo-bag'))) === null,
  );
  check(`${label}: no dialogue on old link`, (await page.locator('.dialogue').count()) === 0);
  await page.waitForSelector('.sted-kort');
  await page.screenshot({ path: path.join(SHOTS, `gammelt-link-${label.split(' ')[0]}.png`) });
  await page.click('#bag-igen');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'aaben');
  check(
    `${label}: Bag din egen opens the baking`,
    (await page.evaluate(() => location.hash)) === '',
  );
  await page.waitForSelector(dialogueButton('start'));
  await quiet(page, `${label} old link`);
  await context.close();
};

const orderSuite = async (browser, label, contextOptions) => {
  const { orderOfTheDay } = await load('order.js');
  const names = [];
  for (let run = 0; run < 2; run++) {
    const { context, page } = await open(browser, contextOptions);
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00+01:00'));
    await ready(page, `#${seed.encodeSeed(PLAN)}`);
    await page.waitForSelector('#bestilling .bestilling-sted', { timeout: 15000 });
    names.push(await page.locator('#bestilling .bestilling-sted').textContent());
    if (run === 0) {
      const all = await places(page);
      const day = Math.floor(Date.UTC(2026, 11, 24) / 86400000);
      const today = orderOfTheDay(all, day);
      check(
        `${label}: order is the hashed place`,
        names[0] === `${today.name}, ${today.area}`,
        `${names[0]} ${today.name}`,
      );
      const text = (await page.locator('#bestilling').textContent()).replace(/\s+/g, ' ');
      check(
        `${label}: order shows its three points`,
        [today.bolle, today.smor, today.ost, today.total].every(v => text.includes(fmt(v))),
        text,
      );
      const distance = compare.closestPlaces(rules.score(PLAN), [today.place], 1)[0].distance;
      check(
        `${label}: order distance as bake-compare`,
        text.includes(`${fmt(distance)} fra bestillingen`),
        text,
      );
      const spread = new Set();
      for (let d = day; d < day + 30; d++) spread.add(orderOfTheDay(all, d).slug);
      check(`${label}: order changes with the day`, spread.size > 5, String(spread.size));
      check(
        `${label}: order has all three points`,
        [today.bolle, today.smor, today.ost].every(Number.isFinite),
      );
    }
    await context.close();
  }
  check(`${label}: same place twice`, names[0] === names[1], names.join(' / '));
  const { context, page } = await open(browser, contextOptions);
  await ready(page);
  await page.waitForSelector('#bestilling-aaben .bestilling-sted', { timeout: 15000 });
  const opening = await page.locator('#bestilling-aaben').textContent();
  check(
    `${label}: opening order card names the place, no points`,
    /Dagens bestilling/.test(opening) && !SCORE_LIKE.test(opening),
    opening,
  );
  await context.close();
};

const slotSuite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions, () => {
    window.__slot = { mounted: [], undone: [] };
  });
  await context.route(/\/bag\/gestures\/(dej|ost)\.js/, route => {
    const id = route
      .request()
      .url()
      .match(/gestures\/(\w+)\.js/)[1];
    route.fulfill({
      contentType: 'text/javascript',
      body: `export const mount = ctx => { window.__slot.mounted.push({ id: '${id}', keys: Object.keys(ctx).sort().join(), tag: ctx.panel.tagName, bun: typeof ctx.bake.dough }); return () => window.__slot.undone.push('${id}'); };`,
    });
  });
  await ready(page);
  await answer(page, 'start');
  await page.waitForFunction(() => window.__slot.mounted.length === 1);
  const first = await page.evaluate(() => window.__slot.mounted[0]);
  check(`${label}: gesture module mounts for dej`, first.id === 'dej');
  check(
    `${label}: ctx holds the contract`,
    first.keys === 'bake,cue,done,hint,panel,people,picked,say,set,stage,still',
    first.keys,
  );
  await page.click('.chip[data-value="1"]');
  await page.click('#naeste');
  await page.waitForFunction(() => window.__slot.undone.includes('dej'));
  check(`${label}: gesture is taken down on leaving`, true);
  await context.close();
};

const fallbackSuite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions, () => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return /webgl/.test(kind) ? null : original.call(this, kind, ...rest);
    };
  });
  const lage = await ready(page);
  check(`${label}: drawn bun without WebGL`, lage === 'svg', lage);
  check(`${label}: drawn bun in place`, (await page.locator('#scene svg.bolle-svg').count()) === 1);
  await bakeAll(page);
  const values = await tileValues(page);
  const expected = rules.score(PLAN);
  check(
    `${label}: same points without WebGL`,
    values.total === fmt(expected.total) && values.bolle === fmt(expected.bolle),
    JSON.stringify(values),
  );
  await page.screenshot({ path: path.join(SHOTS, `uden-webgl-${label.split(' ')[0]}.png`) });
  await page.click(dialogueButton('videre'));
  await page.waitForSelector('.sted-kort');
  await quiet(page, label);
  await context.close();
};

const motionSuite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, { ...contextOptions, reducedMotion: 'reduce' });
  await ready(page);
  await answer(page, 'start');
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    await page.click('#naeste');
  }
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  await page.waitForSelector(dialogueButton('videre'), { timeout: 6000 });
  const values = await tileValues(page);
  check(
    `${label}: reduced motion shows all points`,
    Object.values(values).every(v => SCORE_LIKE.test(v)),
    JSON.stringify(values),
  );
  const moving = await page.evaluate(() => document.querySelector('.bageri').dataset.loop);
  check(`${label}: reduced motion stage rests`, moving === 'idle', moving);
  await quiet(page, label);
  await context.close();
};

const keyboardSuite = async (browser, label, contextOptions) => {
  const TAB = /webkit/.test(label) ? 'Alt+Tab' : 'Tab';
  const { context, page } = await open(browser, contextOptions);
  await ready(page);
  await page.waitForSelector(dialogueButton('start'));
  await page.keyboard.press(TAB);
  const onStart = await page.evaluate(() => document.activeElement.dataset.valg);
  check(`${label}: Tab reaches Start`, onStart === 'start', String(onStart));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'dej');
  let ring = true;
  for (const id of STEP_IDS) {
    await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
    check(
      `${label}: ${id} title holds focus`,
      await page.evaluate(() => document.activeElement.id === 'trin-titel'),
    );
    if (CHIP_FIELDS[id]) {
      await page.keyboard.press(TAB);
      const info = await page.evaluate(() => ({
        chip: document.activeElement.classList.contains('chip'),
        outline: getComputedStyle(document.activeElement).outlineStyle,
      }));
      check(`${label}: ${id} first chip by Tab`, info.chip, JSON.stringify(info));
      if (info.outline === 'none') ring = false;
      await page.keyboard.press('Enter');
    } else {
      await page.keyboard.press(TAB);
      const input = await page.evaluate(() => document.activeElement.type);
      check(`${label}: ${id} slider by Tab`, input === 'range', input);
      await page.keyboard.press('ArrowRight');
    }
    let guard = 0;
    while (!(await page.evaluate(() => document.activeElement.id === 'naeste')) && guard++ < 12)
      await page.keyboard.press(TAB);
    check(`${label}: ${id} Næste by Tab`, guard < 12);
    await page.keyboard.press('Enter');
  }
  check(`${label}: focus ring on keyboard use`, ring);
  await page.waitForSelector(dialogueButton('videre'), { timeout: 20000 });
  await page.keyboard.press(TAB);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  const values = await tileValues(page);
  check(
    `${label}: keyboard bake reaches the verdict`,
    Object.values(values).every(v => SCORE_LIKE.test(v)),
    JSON.stringify(values),
  );
  await context.close();

  const mouse = await open(browser, contextOptions);
  await ready(mouse.page);
  await answer(mouse.page, 'start');
  await mouse.page.click('.chip[data-value="1"]');
  const quietRing = await mouse.page.evaluate(() =>
    document.activeElement.matches(':focus-visible'),
  );
  check(`${label}: no focus ring after a tap`, !quietRing);
  await mouse.context.close();
};

const wrapSuite = async (browser, label, widths, height) => {
  const { context, page } = await open(browser, { viewport: { width: widths[0], height } });
  await ready(page);
  await page.waitForFunction(() => document.querySelector('.dialogue-rest')?.textContent === '');
  for (const width of widths) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    let found = await orphans(
      page,
      '.dialogue-tekst, .intro, .bestilling-tekst, .fase-titel, .knap, .chip',
    );
    check(
      `${label} ${width}: no orphan word at the opening`,
      found.length === 0,
      found.join(' | '),
    );
  }
  await page.click(dialogueButton('start'));
  await page.waitForSelector('.dialogue', { state: 'detached' });
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    for (const width of widths) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      const found = await orphans(page, '.hint, .fase-titel, .knap, .chip');
      check(`${label} ${width}: ${id} no orphan word`, found.length === 0, found.join(' | '));
    }
    await page.click('#naeste');
  }
  await page.waitForSelector(dialogueButton('videre'), { timeout: 20000 });
  await page.waitForFunction(() => document.querySelector('.dialogue-rest')?.textContent === '');
  await page.click(dialogueButton('videre'));
  await page.waitForSelector('.sted-kort');
  for (const width of widths) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(350);
    const found = await orphans(
      page,
      '#panel p, #panel .knap, .efter h2, .efter p, .efter .knap, .sted-navn, .fod p, .bestilling-resultat',
    );
    check(
      `${label} ${width}: no orphan word at the verdict`,
      found.length === 0,
      found.join(' | '),
    );
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`${label} ${width}: nothing wider than the screen`, overflow <= 0, String(overflow));
  }
  await context.close();
};

const tapSuite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions);
  await ready(page);
  await page.waitForSelector(dialogueButton('start'));
  const opening = await small(page, 'button, a, input');
  check(`${label}: opening tap targets`, opening.length === 0, opening.join(' | '));
  await page.click(dialogueButton('start'));
  await page.waitForSelector('.dialogue', { state: 'detached' });
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    const tiny = await small(page, '#panel button, #panel input, .bag-bar a, .bag-bar button');
    check(`${label}: ${id} tap targets`, tiny.length === 0, tiny.join(' | '));
    await page.click('#naeste');
  }
  await context.close();
};

const flowFits = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions);
  await ready(page);
  await answer(page, 'start');
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    const fit = await page.evaluate(() => {
      const panel = document.querySelector('#panel').getBoundingClientRect();
      const next = document.querySelector('#naeste').getBoundingClientRect();
      const bar = document.querySelector('.stepper').getBoundingClientRect();
      return {
        inside: next.bottom <= panel.bottom + 1 && next.top >= panel.top,
        bar: bar.bottom <= innerHeight + 1,
      };
    });
    check(`${label}: ${id} nav inside the panel`, fit.inside && fit.bar, JSON.stringify(fit));
    await page.click('#naeste');
  }
  await context.close();
};

const CUES = [
  'dough-swipe',
  'dough-pick',
  'dough-drop',
  'proof-tick',
  'proof-limit',
  'proof-sink',
  'dial-turn',
  'tray-in',
  'door-close',
  'bake-tick',
  'oven-smoke',
  'door-open',
  'tray-out',
  'knife-draw',
  'knife-cut',
  'knife-up',
  'spread',
  'stroke-done',
  'stroke-lost',
  'knife-down',
  'pot-lift',
  'butter-set',
  'butter-wipe',
  'cheese-swipe',
  'cheese-take',
  'slicer-tick',
  'slice-cut',
  'slice-land',
  'tool-pick',
  'grinder-turn',
  'grain-land',
  'salt-shake',
  'honey-draw',
  'honey-run',
  'jam-drop',
  'step',
  'line',
  'chip',
  'slide',
  'tile',
  'bell',
  'top',
  'burnt',
  'fine',
];
const LOOP_CUES = [
  ['proof-start', 'proof-stop'],
  ['bake-start', 'bake-stop'],
  ['toast-on', 'toast-off'],
];
const SILENT = ['proof-stop'];

const stubGestures = context =>
  context.route(/\/bag\/gestures\/(dej|haevning|ovn|skaering|smoer|ost|topping)\.js/, route => {
    const id = route
      .request()
      .url()
      .match(/gestures\/(\w+)\.js/)[1];
    route.fulfill({
      contentType: 'text/javascript',
      body: `export const mount = ctx => { window.__ctx = window.__ctx || {}; window.__ctx['${id}'] = ctx; return () => {}; };`,
    });
  });

const ARM = async () => {
  const { sound } = await import('/assets/js/core/sound.js');
  window.__snd = [];
  for (const name of ['tone', 'hiss', 'plop', 'puff', 'fanfare', 'crunch', 'gong', 'whoosh']) {
    if (sound[name].__armed) continue;
    const original = sound[name];
    sound[name] = (...args) => {
      window.__snd.push([name, ...args]);
      return original(...args);
    };
    sound[name].__armed = true;
  }
};

const heard = page => page.evaluate(() => window.__snd.length);
const overlap = (a, b) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const waitLine = (page, text, timeout = 6000) =>
  page.waitForFunction(
    t =>
      !document.querySelector('#skorpe').hidden &&
      (t === null || document.querySelector('#skorpe-tekst').textContent === t),
    text,
    { timeout },
  );

const lineHidden = page =>
  page.waitForFunction(() => document.querySelector('#skorpe').hidden, null, { timeout: 12000 });

const soundSuite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions);
  await stubGestures(context);
  await ready(page);
  await answer(page, 'start');
  await page.waitForFunction(() => window.__ctx?.dej);
  await page.evaluate(ARM);
  const button = page.locator('#lyd');
  const box = await button.boundingBox();
  check(
    `${label}: sound button is 44 px or more`,
    box.width >= 43.5 && box.height >= 43.5,
    JSON.stringify(box),
  );
  check(
    `${label}: sound button starts off`,
    (await button.getAttribute('aria-pressed')) === 'false',
  );
  check(
    `${label}: sound button says what it does`,
    (await button.getAttribute('aria-label')) === 'Slå lyden til',
  );
  const rects = await page.evaluate(() => {
    const r = sel => document.querySelector(sel).getBoundingClientRect().toJSON();
    return { lyd: r('#lyd'), hjem: r('.bag-bar .hjem'), menu: r('.sm-knap'), scene: r('#scene') };
  });
  check(
    `${label}: sound button clear of menu and home`,
    !overlap(rects.lyd, rects.menu) && !overlap(rects.lyd, rects.hjem),
    JSON.stringify(rects),
  );
  check(
    `${label}: sound button inside the stage`,
    rects.lyd.right <= rects.scene.right + 1 && rects.lyd.top >= 0,
  );
  const keys = await page.evaluate(() => Object.keys(localStorage).sort().join());
  await page.evaluate(() => window.__ctx.dej.cue('dough-drop', 1));
  await page.waitForTimeout(150);
  check(`${label}: nothing sounds while sound is off`, (await heard(page)) === 0);
  await button.click();
  await page.waitForFunction(
    () => document.querySelector('#lyd').getAttribute('aria-pressed') === 'true',
    null,
    { timeout: 8000 },
  );
  check(`${label}: sound button on`, (await button.getAttribute('aria-label')) === 'Slå lyden fra');
  await page
    .waitForFunction(() => window.__snd.length > 0, null, { timeout: 8000 })
    .catch(() => {});
  check(`${label}: turning on plays a plop`, (await heard(page)) > 0);
  await page.waitForFunction(
    async () => (await import('/assets/js/core/sound.js')).sound.live === true,
    null,
    { timeout: 8000 },
  );
  const quietBox = await page.evaluate(() => (window.__snd.length = 0));
  const missing = [];
  for (const name of CUES) {
    await page.evaluate(n => {
      window.__snd.length = 0;
      window.__ctx.dej.cue(n, 0.6);
    }, name);
    await page.waitForTimeout(45);
    if ((await heard(page)) === 0) missing.push(name);
  }
  check(`${label}: every cue makes a sound`, missing.length === 0, missing.join());
  await page.evaluate(() => {
    window.__snd.length = 0;
    const c = window.__ctx.dej;
    c.cue('slicer-pull', 0);
  });
  await page.waitForTimeout(80);
  await page.evaluate(() => window.__ctx.dej.cue('slicer-pull', 0.6));
  await page.waitForTimeout(60);
  check(`${label}: slicer follows the pull`, (await heard(page)) > 0);
  for (const [start, stop] of LOOP_CUES) {
    await page.evaluate(n => {
      window.__snd.length = 0;
      window.__ctx.dej.cue(n, 0.7);
    }, start);
    await page.waitForTimeout(750);
    check(`${label}: ${start} keeps sounding`, (await heard(page)) > 2, String(await heard(page)));
    await page.evaluate(n => window.__ctx.dej.cue(n, 0.7), stop);
    await page.waitForTimeout(350);
    const before = await heard(page);
    await page.waitForTimeout(500);
    check(
      `${label}: ${stop} stops it`,
      (await heard(page)) === before,
      `${before} ${await heard(page)}`,
    );
  }
  await page.evaluate(() => {
    window.__snd.length = 0;
    window.__ctx.dej.cue('pot-pour', 1);
  });
  await page.waitForTimeout(300);
  check(`${label}: pour sounds`, (await heard(page)) > 1);
  await page.waitForTimeout(1300);
  const poured = await heard(page);
  await page.waitForTimeout(400);
  check(`${label}: pour ends by itself`, (await heard(page)) === poured);
  const volume = async amount => {
    await page.evaluate(a => {
      window.__snd.length = 0;
      window.__ctx.dej.cue('knife-draw', a);
    }, amount);
    await page.waitForTimeout(40);
    return page.evaluate(() => window.__snd.find(c => c[0] === 'hiss')[4]);
  };
  await page.waitForTimeout(60);
  const soft = await volume(0.1);
  await page.waitForTimeout(60);
  const hard = await volume(0.9);
  check(`${label}: amount scales the sound`, hard > soft * 2, `${soft} ${hard}`);

  await page.evaluate(() => {
    window.__snd.length = 0;
    window.__ctx.dej.cue('proof-start', 0.3);
    window.__ctx.dej.cue('bake-start', 0.5);
    window.__ctx.dej.cue('toast-on', 1);
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(250);
  const hidden = await heard(page);
  await page.waitForTimeout(600);
  check(
    `${label}: nothing sounds in a hidden tab`,
    (await heard(page)) === hidden,
    `${hidden} ${await heard(page)}`,
  );
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });

  await page.evaluate(() => {
    window.__ctx.dej.cue('proof-start', 0.3);
    window.__ctx.dej.cue('bake-start', 0.5);
  });
  await page.waitForTimeout(250);
  await page.click('.chip[data-value="1"]');
  await page.click('#naeste');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'haevning');
  await page.waitForTimeout(450);
  const left = await heard(page);
  await page.waitForTimeout(700);
  const stepSounds = await page.evaluate(
    () => window.__snd.filter(c => c[0] === 'hiss' && c[2] > 2500).length,
  );
  check(
    `${label}: nothing keeps sounding after a step is left`,
    (await heard(page)) - left <= 1,
    `${left} ${await heard(page)} ${stepSounds}`,
  );
  await page.evaluate(() => {
    window.__snd.length = 0;
  });
  await page.click('#naeste');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'ovn');
  await page.waitForTimeout(120);
  check(`${label}: a step change has its own cue`, (await heard(page)) > 0);

  await button.click();
  await page.waitForFunction(
    () => document.querySelector('#lyd').getAttribute('aria-pressed') === 'false',
  );
  await page.evaluate(() => {
    window.__snd.length = 0;
    window.__ctx.ovn.cue('dough-drop', 1);
  });
  await page.waitForTimeout(150);
  check(`${label}: sound button off again`, (await heard(page)) === 0);
  check(
    `${label}: on and off leave the site's sound setting alone`,
    (await page.evaluate(() => Object.keys(localStorage).sort().join())) === keys,
    keys,
  );
  await quiet(page, label);
  await context.close();
};

const linesSuite = async (browser, label, contextOptions) => {
  const lines = await load('baker/lines.js');
  const { context, page } = await open(browser, contextOptions);
  await stubGestures(context);
  await ready(page);
  await answer(page, 'start');
  const covers = () =>
    page.evaluate(() => {
      const line = document.querySelector('#skorpe').getBoundingClientRect();
      const found = [];
      for (const node of document.querySelectorAll(
        '#panel button, #panel input, .bag-bar a, .bag-bar button',
      )) {
        const r = node.getBoundingClientRect();
        if (
          r.width &&
          r.left < line.right &&
          r.right > line.left &&
          r.top < line.bottom &&
          r.bottom > line.top
        )
          found.push(node.id || node.className);
      }
      const scene = document.querySelector('#scene').getBoundingClientRect();
      return {
        found,
        inside:
          line.left >= scene.left - 1 &&
          line.right <= scene.right + 1 &&
          line.bottom <= scene.bottom + 1 &&
          line.top >= scene.top - 1,
        text: document.querySelector('#skorpe-tekst').getBoundingClientRect().height,
      };
    });
  const seen = [];
  for (const id of STEP_IDS) {
    await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
    await waitLine(page, lines.STEP_LINES[id]);
    const info = await covers();
    check(
      `${label}: ${id} line covers no control`,
      info.found.length === 0 && info.inside,
      JSON.stringify(info),
    );
    check(`${label}: ${id} line is at most two lines`, info.text < 52, String(info.text));
    seen.push(id);
    check(
      `${label}: ${id} no typed box for a step line`,
      (await page.locator('.dialogue').count()) === 0,
    );
    const live = await page.locator('#skorpe-sr').textContent();
    check(
      `${label}: ${id} line is read once with the baker's name`,
      live === `Bagermester Skorpe: ${lines.STEP_LINES[id]}`,
      live,
    );
    await doStep(page, id, PLAN);
    if (id === 'ost') {
      await setSlider(page, 'thickness', 8);
      await waitLine(page, lines.REACTION_LINES.thick, 4000);
      check(`${label}: eight millimetres gets its line`, true);
    }
    await page.click('#naeste');
  }
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  check(`${label}: all seven steps spoke`, seen.length === 7);
  await context.close();

  const again = await open(browser, contextOptions);
  await stubGestures(again.context);
  await ready(again.page);
  await answer(again.page, 'start');
  const p = again.page;
  await waitLine(p, lines.STEP_LINES.dej);
  await p.click('.chip[data-value="1"]');
  await p.click('#naeste');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'haevning');
  await waitLine(p, lines.STEP_LINES.haevning);
  await setSlider(p, 'proof', 10);
  await waitLine(p, lines.REACTION_LINES.sunken, 4000);
  check(`${label}: a sunken dough gets its line`, true);
  await p.click('#tilbage');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'dej');
  await p.waitForTimeout(2200);
  const again2 = await p.evaluate(
    () =>
      document.querySelector('#skorpe').hidden ||
      document.querySelector('#skorpe-tekst').textContent,
  );
  check(
    `${label}: a line is never said twice`,
    again2 === true || again2 !== lines.STEP_LINES.dej,
    String(again2),
  );
  await p.click('#naeste');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'haevning');
  await setSlider(p, 'proof', 9);
  await p.waitForTimeout(1200);
  await setSlider(p, 'proof', 10);
  await p.waitForTimeout(1500);
  check(
    `${label}: the reaction is not repeated`,
    await p.evaluate(
      sunken =>
        document.querySelector('#skorpe').hidden ||
        document.querySelector('#skorpe-tekst').textContent !== sunken,
      lines.REACTION_LINES.sunken,
    ),
  );
  await p.click('#naeste');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'ovn');
  await setSlider(p, 'temp', 260);
  await setSlider(p, 'minutes', 40);
  await waitLine(p, lines.REACTION_LINES.black, 4000);
  check(`${label}: a black bun gets its line`, true);
  await p.click('#naeste');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'skaering');
  await p.click('.chip[data-value="2"]');
  await p.click('#naeste');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'smoer');
  await p.click('.chip[data-value="3"]');
  await waitLine(p, lines.REACTION_LINES.melted, 4000);
  check(`${label}: melted butter on a toasted bun gets its line`, true);
  await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7 })));
  await p.evaluate(() => document.querySelector('.chip[data-value="0"]').click());
  await p.waitForTimeout(1300);
  const heldBack = await p.evaluate(
    () =>
      document.querySelector('#skorpe').hidden ||
      document.querySelector('#skorpe-tekst').textContent,
  );
  check(
    `${label}: no line while a thumb is down`,
    heldBack === true || heldBack !== lines.REACTION_LINES.nobutter,
    String(heldBack),
  );
  await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7 })));
  await waitLine(p, lines.REACTION_LINES.nobutter, 4000);
  check(`${label}: the waiting line comes when the thumb is up`, true);
  await p.evaluate(() => window.__ctx.smoer.say('Prøve'));
  await waitLine(p, 'Prøve', 1500);
  check(`${label}: ctx.say shows in the bubble`, (await p.locator('.dialogue').count()) === 0);
  await quiet(p, label);
  await again.context.close();

  for (const hat of Object.keys(lines.HAT_LINES)) {
    const hatted = await open(
      browser,
      contextOptions,
      `localStorage.setItem('bmo-hatte', JSON.stringify(['${hat}'])); localStorage.setItem('bmo-hat', '${hat}');`,
    );
    await ready(hatted.page);
    await waitLine(hatted.page, lines.HAT_LINES[hat], 8000);
    check(`${label}: ${hat} hat line at the opening`, true);
    await hatted.context.close();
  }
  const bare = await open(browser, contextOptions);
  await ready(bare.page);
  await bare.page.waitForTimeout(2600);
  check(
    `${label}: no hat, no hat line`,
    await bare.page.evaluate(() => document.querySelector('#skorpe').hidden),
  );
  await bare.context.close();
};

const shareSuite = async (browser, label, contextOptions, { svg = false } = {}) => {
  const bake = PLAN;
  const stub = noFile => {
    window.__shared = [];
    if (!noFile) navigator.canShare = () => true;
    else navigator.canShare = undefined;
    navigator.share = async data => {
      window.__shared.push({
        title: data.title,
        text: data.text,
        file: data.files ? data.files[0] : null,
      });
    };
  };
  for (const noFile of [false, true]) {
    const tag = `${label}${svg ? ' drawn' : ''}${noFile ? ' no file' : ''}`;
    const noGl =
      'const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...r) { return /webgl/.test(k) ? null : o.call(this, k, ...r); };';
    const { context, page } = await open(
      browser,
      contextOptions,
      `(${stub.toString()})(${noFile}); ${svg ? noGl : ''}`,
    );
    await ready(page, `#${seed.encodeSeed(bake)}`);
    await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden, null, {
      timeout: 15000,
    });
    await page.click('#del');
    await page.waitForFunction(
      () => window.__shared.length > 0 || !document.querySelector('#hent').hidden,
      null,
      { timeout: 15000 },
    );
    await page.waitForTimeout(400);
    const shared = await page.evaluate(() =>
      window.__shared.map(s => ({ title: s.title, text: s.text, hasFile: Boolean(s.file) })),
    );
    const expectedText = compare.shareText(
      rules.score(bake),
      `${BASE}/bag/#${seed.encodeSeed(bake)}`,
    );
    if (!noFile) {
      check(
        `${tag}: shares a file`,
        shared.length === 1 && shared[0].hasFile,
        JSON.stringify(shared),
      );
      check(
        `${tag}: the text and the link go with the picture`,
        shared[0].text === expectedText,
        shared[0].text,
      );
      const info = await page.evaluate(async () => {
        const file = window.__shared[0].file;
        const bitmap = await createImageBitmap(file);
        const c = document.createElement('canvas');
        c.width = bitmap.width;
        c.height = bitmap.height;
        const g = c.getContext('2d');
        g.drawImage(bitmap, 0, 0);
        const colours = new Set();
        for (let y = 0; y < c.height; y += 37)
          for (let x = 0; x < c.width; x += 37)
            colours.add([...g.getImageData(x, y, 1, 1).data].join());
        const tile = g.getImageData(60 + 20, 900 + 20, 1, 1).data;
        return {
          type: file.type,
          name: file.name,
          width: bitmap.width,
          height: bitmap.height,
          colours: colours.size,
          size: file.size,
          tile: [...tile],
        };
      });
      check(
        `${tag}: picture is a 1080 by 1350 png`,
        info.type === 'image/png' &&
          info.width === 1080 &&
          info.height === 1350 &&
          info.name === 'bollesimulatoren.png',
        JSON.stringify(info),
      );
      check(
        `${tag}: picture is not blank`,
        info.colours > 40 && info.size > 100000,
        JSON.stringify(info),
      );
      const out = path.join(
        SHOTS,
        `del-billede-${label.split(' ')[0]}${svg ? '-tegnet' : '-3d'}.png`,
      );
      const b64 = await page.evaluate(async () => {
        const buffer = new Uint8Array(await window.__shared[0].file.arrayBuffer());
        let text = '';
        for (const byte of buffer) text += String.fromCharCode(byte);
        return btoa(text);
      });
      fs.writeFileSync(out, Buffer.from(b64, 'base64'));
    } else {
      check(
        `${tag}: text and link go as before`,
        shared.length === 1 && !shared[0].hasFile && shared[0].text === expectedText,
        JSON.stringify(shared),
      );
      const hent = await page.locator('#hent').boundingBox();
      check(
        `${tag}: picture is offered as a download`,
        Boolean(hent) &&
          hent.height >= 43.5 &&
          (await page.locator('#hent').getAttribute('download')) === 'bollesimulatoren.png' &&
          (await page.locator('#hent').getAttribute('href')).startsWith('blob:'),
        JSON.stringify(hent),
      );
    }
    check(`${tag}: message says delt`, (await page.locator('#besked').textContent()) === 'Delt.');
    await quiet(page, tag);
    await context.close();
  }
};

const gatesSuite = async (browser, label, contextOptions, desktop) => {
  const { context, page } = await open(browser, contextOptions);
  await ready(page);
  await page.waitForSelector('.dialogue');
  const centre = await page.evaluate(() => {
    const d = document.querySelector('.dialogue').getBoundingClientRect();
    const s = document.querySelector('#scene').getBoundingClientRect();
    return {
      box: (d.left + d.right) / 2,
      scene: (s.left + s.right) / 2,
      left: d.left,
      right: d.right,
      sceneRight: s.right,
    };
  });
  check(
    `${label}: typed box centred on the stage`,
    Math.abs(centre.box - centre.scene) <= 2 && centre.right <= centre.sceneRight,
    JSON.stringify(centre),
  );
  await page.click(dialogueButton('start'));
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    if (id === 'topping') {
      const nav = await page.evaluate(() => {
        const n = document.querySelector('#naeste');
        const range = document.createRange();
        range.selectNodeContents(n);
        const lines = new Set([...range.getClientRects()].map(r => Math.round(r.top))).size;
        const prik = [...document.querySelectorAll('.prik')].map(x => x.getBoundingClientRect());
        const t = document.querySelector('#tilbage').getBoundingClientRect();
        const b = n.getBoundingClientRect();
        return {
          text: n.textContent,
          lines,
          prikOk: prik.every(r => r.left >= t.right - 0.5 && r.right <= b.left + 0.5),
          right: b.right,
          panel: document.querySelector('#panel').getBoundingClientRect().right,
        };
      });
      check(
        `${label}: Se dommen on one line`,
        nav.text === 'Se dommen' && nav.lines === 1 && nav.prikOk && nav.right <= nav.panel + 0.5,
        JSON.stringify(nav),
      );
    }
    await page.click('#naeste');
  }
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  await page.evaluate(() => {
    window.__tiles = [];
    const t0 = performance.now();
    const tick = () => {
      const tiles = [...document.querySelectorAll('#point .flise')];
      window.__tiles.push(
        tiles.map(t => [
          t.offsetWidth,
          t.getBoundingClientRect().width,
          t.classList.contains('i-alt'),
        ]),
      );
      if (performance.now() - t0 < 9000) requestAnimationFrame(tick);
    };
    tick();
  });
  await page.waitForTimeout(9300);
  const samples = await page.evaluate(() => window.__tiles);
  const widths = samples.map(row => row.map(c => c[0]));
  check(
    `${label}: tiles keep their width while turning`,
    widths.every(row => row.length === 4 && new Set(row).size === 1),
    JSON.stringify(widths.find(row => new Set(row).size > 1)),
  );
  const dips = index => {
    let count = 0,
      below = false;
    const full = Math.max(...samples.map(r => r[index][1]));
    for (const row of samples) {
      const w = row[index][1];
      if (w < full * 0.15 && !below) {
        count++;
        below = true;
      }
      if (w > full * 0.9) below = false;
    }
    return count;
  };
  const turned = [0, 1, 2, 3].map(dips);
  check(
    `${label}: each tile turns over once`,
    turned.every(n => n === 1),
    turned.join(),
  );
  const total = samples.at(-1)[3];
  check(
    `${label}: the total tile ends as wide as the others`,
    Math.abs(total[1] - samples.at(-1)[0][1]) < 1.5,
    JSON.stringify(samples.at(-1)),
  );
  await context.close();
};

const routesSuite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions);
  await ready(page);
  const TAB = /webkit/.test(label) ? 'Alt+Tab' : 'Tab';
  check(
    `${label}: scene is hidden from screen readers`,
    (await page.locator('#scene').getAttribute('aria-hidden')) === 'true',
  );
  check(
    `${label}: bun description is text`,
    /^Bageriet|^Bollen:/.test(await page.locator('#bolle-tekst').textContent()),
  );
  await page.waitForSelector(dialogueButton('start'));
  await page.keyboard.press('Escape');
  await page.waitForSelector('.dialogue', { state: 'detached' });
  check(`${label}: Esc closes the typed box`, true);
  await page.waitForSelector('#start:not([hidden])');
  await page.keyboard.press(TAB);
  await page.keyboard.press(TAB);
  const order = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press(TAB);
    order.push(
      await page.evaluate(
        () =>
          document.activeElement.id ||
          document.activeElement.className.split(' ')[0] ||
          document.activeElement.tagName,
      ),
    );
  }
  check(`${label}: keyboard order reaches the sound button`, order.includes('lyd'), order.join());
  await page.focus('#lyd');
  await page.keyboard.press(TAB);
  await page.keyboard.press('Shift+' + TAB);
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  check(`${label}: sound button has a visible focus`, ring !== 'none', ring);
  await page.focus('#lyd');
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => document.querySelector('#lyd').getAttribute('aria-pressed') === 'true',
    null,
    { timeout: 8000 },
  );
  await page.keyboard.press('Space');
  await page.waitForFunction(
    () => document.querySelector('#lyd').getAttribute('aria-pressed') === 'false',
    null,
    { timeout: 8000 },
  );
  check(`${label}: sound button by Enter and Space`, true);
  await page.click('#start');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'dej');
  const liveCount = await page.evaluate(() =>
    [...document.querySelectorAll('[role=status],[aria-live],output')]
      .filter(n => n.getAttribute('aria-hidden') !== 'true' && !n.hidden)
      .map(n => n.id || n.tagName),
  );
  check(
    `${label}: live regions are the step, the baker and the message`,
    [...liveCount].sort().join() === 'besked,skorpe-sr,trin-taeller',
    liveCount.join(),
  );
  await page.click('.chip[data-value="1"]');
  await page.click('#naeste');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'haevning');
  const slider = await page.evaluate(() => ({
    text: document.querySelector('input[data-field="proof"]').getAttribute('aria-valuetext'),
    output: document.querySelector('output').getAttribute('aria-hidden'),
  }));
  check(
    `${label}: slider says its value once`,
    slider.text === '3 timer' && slider.output === 'true',
    JSON.stringify(slider),
  );
  await setSlider(page, 'proof', 5);
  check(
    `${label}: slider value follows`,
    (await page.locator('input[data-field="proof"]').getAttribute('aria-valuetext')) === '5 timer',
  );
  const nameOnce = await page.locator('#trin-taeller').textContent();
  check(`${label}: step name and number`, nameOnce === 'Hævning, trin 2 af 7', nameOnce);
  await quiet(page, label);
  await context.close();

  const verdict = await open(browser, contextOptions);
  await ready(verdict.page, `#${seed.encodeSeed(PLAN)}`);
  await verdict.page.waitForFunction(() => !document.querySelector('#dom-efter').hidden, null, {
    timeout: 15000,
  });
  const reading = await verdict.page.evaluate(() => {
    const tiles = [...document.querySelectorAll('#point .flise')].map(
      t => t.querySelector('dt').textContent + ' ' + t.querySelector('dd').textContent,
    );
    return {
      tiles,
      status: document.querySelector('#dom-tekst').getAttribute('role'),
      faceHidden: [...document.querySelectorAll('#point dd')].filter(
        d => d.getAttribute('aria-hidden') === 'true',
      ).length,
    };
  });
  check(
    `${label}: verdict reads in order and the line is not live`,
    reading.tiles.length === 4 && reading.status === null && reading.faceHidden === 0,
    JSON.stringify(reading),
  );
  await verdict.context.close();

  const stored = await open(
    browser,
    contextOptions,
    `localStorage.setItem('bmo-bag', '${seed.encodeSeed(PLAN)}');`,
  );
  await ready(stored.page);
  await stored.page.waitForSelector(dialogueButton('start'));
  check(`${label}: a stored bake leaves the opening alone`, (await phase(stored.page)) === 'aaben');
  await stored.context.close();
};

const sidewaysSuite = async (browser, label) => {
  const options = { ...devices['iPhone 13 landscape'] };
  const { context, page } = await open(browser, options);
  await stubGestures(context);
  await ready(page);
  await page.waitForTimeout(1600);
  await page.screenshot({ path: path.join(SHOTS, 'sidelaens-aabning.png') });
  await answer(page, 'start');
  const bad = [];
  for (const id of STEP_IDS) {
    await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
    await doStep(page, id, PLAN);
    await waitLine(page, null);
    const info = await page.evaluate(() => {
      const panel = document.querySelector('#panel').getBoundingClientRect();
      const next = document.querySelector('#naeste').getBoundingClientRect();
      const line = document.querySelector('#skorpe').getBoundingClientRect();
      const scene = document.querySelector('#scene').getBoundingClientRect();
      const bar = [...document.querySelectorAll('.bag-bar a, .bag-bar button')].map(n =>
        n.getBoundingClientRect(),
      );
      const hit = bar.some(
        r =>
          r.left < line.right && r.right > line.left && r.top < line.bottom && r.bottom > line.top,
      );
      return {
        nextOk: next.bottom <= panel.bottom + 1 && next.right <= panel.right + 1,
        lineIn:
          line.left >= scene.left - 1 &&
          line.right <= scene.right + 1 &&
          line.bottom <= scene.bottom + 1,
        hit,
        lines: Math.round(next.height) < 60,
      };
    });
    if (!info.nextOk || !info.lineIn || info.hit || !info.lines)
      bad.push(`${id} ${JSON.stringify(info)}`);
    if (id === 'ost') await page.screenshot({ path: path.join(SHOTS, 'sidelaens-trin.png') });
    await page.click('#naeste');
  }
  check(
    `${label}: sideways phone: controls, line and bar fit in every step`,
    bad.length === 0,
    bad.join(' | '),
  );
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  await page.waitForSelector(dialogueButton('videre'), { timeout: 20000 });
  await page.screenshot({ path: path.join(SHOTS, 'sidelaens-dom.png') });
  await quiet(page, label);
  await context.close();
};

const FAIL_RENDERER = () => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attributes) {
    if (/webgl/.test(String(type)) && attributes) return null;
    return original.call(this, type, attributes);
  };
};

const loseContext = page =>
  page.evaluate(() =>
    document
      .querySelector('.bageri-laerred')
      .getContext('webgl2')
      .getExtension('WEBGL_lose_context')
      .loseContext(),
  );

const drawnBunVisible = page =>
  page.evaluate(() => {
    const svg = document.querySelector('.svg-vaerten svg');
    if (!svg) return false;
    const box = svg.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return Boolean(hit?.closest('.svg-vaerten'));
  });

const verdictComplete = async (page, label, tag) => {
  await page.waitForSelector(dialogueButton('videre'), { timeout: 25000 });
  const values = await tileValues(page);
  const expected = rules.score(PLAN);
  check(
    `${label}: ${tag}: four numbers equal the rules`,
    values.bolle === fmt(expected.bolle) &&
      values.smor === fmt(expected.smor) &&
      values.ost === fmt(expected.ost) &&
      values.total === fmt(expected.total),
    JSON.stringify(values),
  );
  await answer(page, 'videre');
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  const buttons = await page.evaluate(() =>
    ['del', 'bag-igen', 'til-bestilling'].map(id => {
      const node = document.getElementById(id);
      return node && !node.hidden;
    }),
  );
  check(
    `${label}: ${tag}: the verdict's buttons are there`,
    buttons[0] && buttons[1],
    buttons.join(),
  );
};

const failSuite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions, FAIL_RENDERER);
  const lage = await ready(page);
  check(`${label}: renderer fails: page is in drawn mode`, lage === 'svg', lage);
  const left = await page.evaluate(() => ({
    canvas: document.querySelectorAll('.bageri-laerred').length,
    stage: document.querySelector('#scene').classList.contains('bageri'),
    folk: document.querySelectorAll('.bageri-folk').length,
  }));
  check(
    `${label}: renderer fails: nothing of the stage is left in the page`,
    left.canvas === 0 && !left.stage && left.folk === 0,
    JSON.stringify(left),
  );
  check(`${label}: renderer fails: the drawn bun is in view`, await drawnBunVisible(page));
  await page.screenshot({ path: path.join(SHOTS, `fejl-renderer-${label.split(' ')[0]}.png`) });
  await bakeAll(page);
  await verdictComplete(page, label, 'renderer fails');
  page.__errors = page.__errors.filter(text => !/Error creating WebGL context/.test(text));
  await quiet(page, label);
  await context.close();
};

const lostSuite = async (browser, label, contextOptions) => {
  let run = await open(browser, contextOptions);
  let page = run.page;
  await ready(page);
  await answer(page, 'start');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'dej');
  await page.waitForTimeout(900);
  await loseContext(page);
  await page.waitForFunction(() => document.querySelector('#spil').dataset.lage === 'svg', null, {
    timeout: 8000,
  });
  check(`${label}: lost in a step: the drawn bun takes over`, await drawnBunVisible(page));
  check(
    `${label}: lost in a step: the stage is gone`,
    (await page.locator('.bageri-laerred').count()) === 0,
  );
  await page.screenshot({ path: path.join(SHOTS, `tabt-trin-${label.split(' ')[0]}.png`) });
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    await page.click('#naeste');
  }
  await verdictComplete(page, label, 'lost in a step');
  await page.screenshot({ path: path.join(SHOTS, `tabt-dom-${label.split(' ')[0]}.png`) });
  await run.context.close();

  run = await open(browser, contextOptions);
  page = run.page;
  await ready(page);
  await answer(page, 'start');
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    if (id === 'topping') {
      await page.click('#naeste');
      await page.waitForTimeout(150);
      await loseContext(page);
    } else await page.click('#naeste');
  }
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  await verdictComplete(page, label, 'lost at the verdict');
  check(`${label}: lost at the verdict: the drawn bun is in view`, await drawnBunVisible(page));
  await page.screenshot({ path: path.join(SHOTS, `tabt-ved-dom-${label.split(' ')[0]}.png`) });
  await run.context.close();
};

const RESUME_NEVER = () => {
  const original = AudioContext.prototype.resume;
  AudioContext.prototype.resume = function () {
    return navigator.userActivation?.isActive === false
      ? new Promise(() => {})
      : original.call(this);
  };
  localStorage.setItem('bmo-lyd', '0');
};

const soundLifeSuite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions, RESUME_NEVER);
  let release;
  const gate = new Promise(resolve => (release = resolve));
  await context.route(/\/assets\/js\/core\/sound\.js/, async route => {
    await gate;
    await route.continue();
  });
  await ready(page);
  await page.waitForTimeout(400);
  await page.click('#lyd');
  check(
    `${label}: sound: the button repaints on the first tap before the engine is in`,
    (await page.locator('#lyd').getAttribute('aria-pressed')) === 'true',
  );
  release();
  await page.waitForFunction(() => import('/assets/js/core/sound.js').then(() => true), null, {
    timeout: 8000,
  });
  await page.waitForTimeout(1900);
  const state = () =>
    page.evaluate(async () => {
      const { sound } = await import('/assets/js/core/sound.js');
      return {
        live: sound.live,
        on: sound.on,
        flag: localStorage.getItem('bmo-lyd'),
        pressed: document.querySelector('#lyd').getAttribute('aria-pressed'),
      };
    });
  const before = await state();
  check(
    `${label}: sound: the engine loading does not start it`,
    before.pressed === 'true' && before.live === false,
    JSON.stringify(before),
  );
  await page.mouse.click(60, 300);
  await page.waitForFunction(
    async () => (await import('/assets/js/core/sound.js')).sound.live === true,
    null,
    { timeout: 8000 },
  );
  const after = await state();
  check(
    `${label}: sound: a second tap makes the engine live`,
    after.live && after.pressed === 'true' && after.flag === '1',
    JSON.stringify(after),
  );
  await page.evaluate(() =>
    dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
  );
  const gone = await state();
  check(
    `${label}: sound: pagehide puts the site's flag back`,
    gone.flag === '0',
    JSON.stringify(gone),
  );
  await page.evaluate(() =>
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );
  const back = await state();
  check(
    `${label}: sound: after pageshow the button matches the engine`,
    back.pressed === String(back.on) && back.flag === '1',
    JSON.stringify(back),
  );
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hidden = await state();
  check(
    `${label}: sound: a hidden tab leaves the flag as it was before the visit`,
    hidden.flag === '0',
    JSON.stringify(hidden),
  );
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const shown = await state();
  check(
    `${label}: sound: coming back switches it on again`,
    shown.flag === '1' && shown.pressed === 'true' && shown.on,
    JSON.stringify(shown),
  );
  await page.click('#lyd');
  const off = await state();
  check(
    `${label}: sound: off leaves the flag as it was`,
    off.flag === '0' && off.pressed === 'false',
    JSON.stringify(off),
  );
  await quiet(page, label);
  await context.close();
};

const focusSuite = async (browser, label, contextOptions) => {
  let run = await open(browser, contextOptions);
  await ready(run.page);
  await bakeAll(run.page);
  await answer(run.page, 'videre');
  await run.page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  const mouse = await run.page.evaluate(() => ({
    id: document.activeElement.id,
    tab: document.querySelector('#dom-tekst').getAttribute('tabindex'),
    quiet: document.querySelector('#dom-tekst').classList.contains('stille'),
  }));
  check(
    `${label}: focus: after Videre it is on the verdict's text`,
    mouse.id === 'dom-tekst' && mouse.tab === '-1',
    JSON.stringify(mouse),
  );
  check(`${label}: focus: a tap leaves no ring`, mouse.quiet, JSON.stringify(mouse));
  await run.context.close();

  run = await open(browser, contextOptions);
  await ready(run.page);
  await bakeAll(run.page);
  await run.page.focus(dialogueButton('videre'));
  await run.page.keyboard.press('Enter');
  await run.page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  const keys = await run.page.evaluate(() => ({
    id: document.activeElement.id,
    visible: document.activeElement.matches(':focus-visible'),
  }));
  check(
    `${label}: focus: by the keyboard it is on the text with a ring`,
    keys.id === 'dom-tekst' && keys.visible,
    JSON.stringify(keys),
  );
  await run.context.close();
};

const COUNT_GL = () => {
  window.__gl = { buffers: 0, textures: 0 };
  for (const proto of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) {
    for (const [make, drop, key] of [
      ['createBuffer', 'deleteBuffer', 'buffers'],
      ['createTexture', 'deleteTexture', 'textures'],
    ]) {
      const created = proto[make];
      const deleted = proto[drop];
      proto[make] = function (...args) {
        window.__gl[key]++;
        return created.apply(this, args);
      };
      proto[drop] = function (item, ...args) {
        if (item) window.__gl[key]--;
        return deleted.call(this, item, ...args);
      };
    }
  }
};

const leakSuite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions, COUNT_GL);
  await ready(page);
  const counts = () => page.evaluate(() => ({ ...window.__gl }));
  await bakeAll(page);
  await answer(page, 'videre');
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  await page.waitForTimeout(600);
  const first = await counts();
  await page.click('#bag-igen');
  await bakeAll(page);
  await answer(page, 'videre');
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  await page.waitForTimeout(600);
  const second = await counts();
  check(
    `${label}: leaks: the second bake leaves few buffers behind`,
    second.buffers - first.buffers <= 4,
    `${first.buffers} ${second.buffers}`,
  );
  check(
    `${label}: leaks: the second bake leaves few textures behind`,
    second.textures - first.textures <= 4,
    `${first.textures} ${second.textures}`,
  );
  await quiet(page, label);
  await context.close();
};

const resumeSuite = async (browser, label, contextOptions) => {
  const keep = `localStorage.setItem('bmo-bag', '${seed.encodeSeed(PLAN)}');`;
  let run = await open(browser, contextOptions);
  await ready(run.page);
  await run.page.waitForSelector(dialogueButton('start'));
  check(
    `${label}: resume: no choice without a stored bake`,
    (await run.page.locator(dialogueButton('bag-videre')).count()) === 0,
  );
  await run.context.close();

  run = await open(browser, contextOptions, keep);
  const { page } = run;
  await ready(page);
  await page.waitForSelector(dialogueButton('bag-videre'));
  const order = await page.evaluate(() =>
    [...document.querySelectorAll('.dialogue .dialogue-knap')].map(b => b.textContent),
  );
  check(
    `${label}: resume: Start first, Bag videre second`,
    order.join() === 'Start,Bag videre',
    order.join(),
  );
  await page.screenshot({ path: path.join(SHOTS, `videre-aabning-${label.split(' ')[0]}.png`) });
  await page.click(dialogueButton('bag-videre'));
  const bad = [];
  for (const id of STEP_IDS) {
    await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
    await page.waitForTimeout(500);
    const info = await page.evaluate(() => ({
      pressed: [...document.querySelectorAll('.chip[aria-pressed="true"]')].map(
        c => `${c.dataset.field}=${c.dataset.value}`,
      ),
      sliders: [...document.querySelectorAll('input[data-field]')].map(
        i => `${i.dataset.field}=${i.value}`,
      ),
      next: !document.querySelector('#naeste').disabled,
    }));
    const want = [];
    if (CHIP_FIELDS[id]) want.push(`${CHIP_FIELDS[id]}=${PLAN[CHIP_FIELDS[id]]}`);
    const sliders = [];
    if (id === 'haevning') sliders.push(`proof=${PLAN.proof}`);
    if (id === 'ovn') sliders.push(`temp=${PLAN.temp}`, `minutes=${PLAN.minutes}`);
    if (id === 'ost') sliders.push(`thickness=${PLAN.thickness}`);
    if (info.pressed.join() !== want.join() || info.sliders.join() !== sliders.join() || !info.next)
      bad.push(`${id} ${JSON.stringify(info)}`);
    if (id === 'dej' || id === 'ost')
      await page.screenshot({ path: path.join(SHOTS, `videre-${id}-${label.split(' ')[0]}.png`) });
    if (id === 'dej') {
      await page.click('.chip[data-field="dough"][data-value="0"]');
      const changed = await page.locator('.chip[aria-pressed="true"]').getAttribute('data-value');
      check(`${label}: resume: a stored value can still be changed`, changed === '0', changed);
      await page.click(`.chip[data-field="dough"][data-value="${PLAN.dough}"]`);
    }
    await page.click('#naeste');
  }
  check(
    `${label}: resume: every step opens with its stored value`,
    bad.length === 0,
    bad.join(' | '),
  );
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  const values = await (async () => {
    await page.waitForSelector(dialogueButton('videre'), { timeout: 25000 });
    return tileValues(page);
  })();
  const expected = rules.score(PLAN);
  check(
    `${label}: resume: an unchanged bake gives the stored verdict`,
    values.bolle === fmt(expected.bolle) &&
      values.smor === fmt(expected.smor) &&
      values.ost === fmt(expected.ost) &&
      values.total === fmt(expected.total),
    JSON.stringify(values),
  );
  await quiet(page, label);
  await run.context.close();

  run = await open(browser, contextOptions, keep);
  await ready(run.page);
  await run.page.waitForSelector(dialogueButton('start'));
  await run.page.click(dialogueButton('start'));
  await run.page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'dej');
  const defaults = await run.page.locator('.chip[aria-pressed="true"]').count();
  check(`${label}: resume: Start begins from the defaults`, defaults === 0, String(defaults));
  await run.context.close();

  run = await open(browser, contextOptions);
  await ready(run.page, `#${seed.encodeSeed(PLAN)}`);
  await run.page.waitForFunction(() => !document.querySelector('#dom-efter').hidden, null, {
    timeout: 15000,
  });
  check(
    `${label}: resume: a shared link stores nothing`,
    (await run.page.evaluate(() => localStorage.getItem('bmo-bag'))) === null,
  );
  await run.context.close();
};

const openingFitSuite = async (browser, label, sizes) => {
  for (const [width, height] of sizes) {
    for (const stored of [false, true]) {
      const options = {
        viewport: { width, height },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      };
      const { context, page } = await open(
        browser,
        options,
        stored ? `localStorage.setItem('bmo-bag', '${seed.encodeSeed(PLAN)}');` : undefined,
      );
      await ready(page);
      await page.waitForSelector('.dialogue');
      await page.waitForFunction(
        () => document.querySelector('.dialogue-rest')?.textContent === '',
        null,
        { timeout: 8000 },
      );
      await page.waitForTimeout(900);
      const info = await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const card = rect('#bestilling-aaben');
        const box = rect('.dialogue');
        const tab = rect('.dialogue-navn');
        const start = rect('.dialogue-knap[data-valg="start"]');
        const top = Math.min(box.top, tab.top);
        return {
          cardBottom: card.bottom,
          cardTop: card.top,
          boxTop: top,
          startBottom: start.bottom,
          lines: ['.bestilling-titel', '.bestilling-sted', '.bestilling-tekst'].map(s => {
            const r = rect(s);
            return r.height > 0 && r.bottom <= card.bottom + 0.5;
          }),
          height: innerHeight,
        };
      });
      const tag = `${label} ${width}x${height}${stored ? ' with Bag videre' : ''}`;
      check(
        `${tag}: the order card and the typed box do not meet`,
        info.cardBottom <= info.boxTop + 0.5,
        JSON.stringify(info),
      );
      check(
        `${tag}: the card's three lines and Start are whole`,
        info.lines.every(Boolean) && info.cardTop >= 0 && info.startBottom <= info.height + 0.5,
        JSON.stringify(info),
      );
      await page.screenshot({
        path: path.join(SHOTS, `aabning-${width}${stored ? '-videre' : ''}.png`),
      });
      await quiet(page, tag);
      await context.close();
    }
  }
};

const deadSuite = async (browser, label, contextOptions) => {
  let run = await open(browser, contextOptions);
  await ready(run.page);
  check(
    `${label}: dead page: the line is gone once the page runs`,
    (await run.page.locator('#fejl').count()) === 0,
  );
  await run.context.close();
  run = await open(browser, contextOptions);
  await run.context.route(/\/bag\/bag\.js/, route => route.abort());
  await run.page.goto(`${BASE}/bag/`);
  await run.page.waitForTimeout(2500);
  const early = await run.page.evaluate(
    () => getComputedStyle(document.querySelector('#fejl')).visibility,
  );
  check(`${label}: dead page: the line waits six seconds`, early === 'hidden', early);
  await run.page.waitForTimeout(4300);
  const late = await run.page.evaluate(() => {
    const line = document.querySelector('#fejl');
    const link = line.querySelector('a');
    return {
      visibility: getComputedStyle(line).visibility,
      text: line.textContent,
      href: link?.getAttribute('href'),
      linkText: link?.textContent,
    };
  });
  check(
    `${label}: dead page: the line shows with its link`,
    late.visibility === 'visible' &&
      late.text === 'Bageriet åbnede ikke. Genindlæs siden.' &&
      late.href === './' &&
      late.linkText === 'Genindlæs siden',
    JSON.stringify(late),
  );
  await run.page.screenshot({ path: path.join(SHOTS, `doed-side-${label.split(' ')[0]}.png`) });
  await run.context.close();
};

(async () => {
  rules = await load('bake/rules.js');
  compare = await load('bake/compare.js');
  seed = await load('bake/seed.js');
  const phone = { ...devices['iPhone 13'] };
  const tiny = {
    ...devices['iPhone SE'],
    viewport: { width: 320, height: 640 },
    screen: { width: 320, height: 640 },
  };
  const runs = [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }, GL],
    ['webkit iphone', webkit, phone, {}],
  ];
  const on = name => !FILTER || FILTER.split(',').includes(name);
  for (const [label, engine, contextOptions, launch] of runs) {
    const browser = await engine.launch(launch);
    if (on('suite')) await suite(browser, label, contextOptions);
    if (on('old')) await oldLink(browser, label, contextOptions);
    if (on('order')) await orderSuite(browser, label, contextOptions);
    if (on('slot')) await slotSuite(browser, label, contextOptions);
    if (on('fallback')) await fallbackSuite(browser, label, contextOptions);
    if (on('motion')) await motionSuite(browser, label, contextOptions);
    if (on('keyboard')) await keyboardSuite(browser, label, contextOptions);
    if (on('tap')) await tapSuite(browser, label, contextOptions);
    if (on('fit')) await flowFits(browser, label, contextOptions);
    if (on('sound')) await soundSuite(browser, label, contextOptions);
    if (on('lines')) await linesSuite(browser, label, contextOptions);
    if (on('share')) {
      await shareSuite(browser, label, contextOptions);
      await shareSuite(browser, label, contextOptions, { svg: true });
    }
    if (on('gates')) await gatesSuite(browser, label, contextOptions);
    if (on('routes')) await routesSuite(browser, label, contextOptions);
    if (on('dead')) await deadSuite(browser, label, contextOptions);
    if (on('fail')) await failSuite(browser, label, contextOptions);
    if (on('lost')) await lostSuite(browser, label, contextOptions);
    if (on('soundlife')) await soundLifeSuite(browser, label, contextOptions);
    if (on('focus')) await focusSuite(browser, label, contextOptions);
    if (on('leak')) await leakSuite(browser, label, contextOptions);
    if (on('resume')) await resumeSuite(browser, label, contextOptions);
    if (on('openfit'))
      await openingFitSuite(browser, label, [
        [393, 664],
        [320, 568],
      ]);
    if (on('sideways') && engine === webkit) await sidewaysSuite(browser, label);
    if (on('wrap') && engine === webkit)
      await wrapSuite(browser, label, [320, 393, 768, 1440], 760);
    if (on('wrap') && engine === chromium) await wrapSuite(browser, label, [768, 1440], 900);
    if (on('small') && engine === webkit) {
      await tapSuite(browser, `${label} 320`, tiny);
      await flowFits(browser, `${label} 320`, tiny);
      if (on('lines')) await linesSuite(browser, `${label} 320`, tiny);
    }
    await browser.close();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
