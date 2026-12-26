import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import path from 'node:path';
import {
  DESK,
  NARROW,
  bank,
  chipNumber,
  endGame,
  fire,
  loadTown,
  openSaver,
  read,
  waitForGame,
  shot,
  SHOTS,
} from '../../../support/games/cheese-page.mjs';

const BASE = await siteAddress();
const violations = page => page.evaluate(() => window.__violations);
const { check, begin, finish } = createSuite();

const BASELINE_CHIP =
  '<button class="by-chip" type="button" aria-expanded="false" aria-controls="by-kort" aria-label="Byens steder: 0 af 12 besøgt, 0 af 14 oste"><svg viewBox="0 0 24 24" class="by-pin"><path d="M12 21.5s-6.5-5.9-6.5-11a6.5 6.5 0 0 1 13 0c0 5.1-6.5 11-6.5 11z"></path><circle cx="12" cy="10.5" r="2.2"></circle></svg><span class="by-steder"><span class="by-n">0/12</span></span><span class="by-ost"><svg viewBox="0 0 48 48" class="by-skive"><use href="assets/gade.svg#ostskive"></use></svg><b class="by-tal">0</b></span></button>';

const BASELINE_BOX = {
  desk: { w: 141.3, h: 38.3 },
  w320: { w: 85.9, h: 44 },
  iphone: { w: 116.2, h: 44 },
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

const chipClip = async page => {
  const box = await page.locator('.by-chip').boundingBox();
  const view = page.viewportSize();
  const x = Math.max(0, Math.min(view.width - 320, box.x + box.width / 2 - 160));
  return { x, y: Math.max(0, box.y - 70), width: Math.min(320, view.width), height: 150 };
};

const chipChecks = async (browser, label, options, kind) => {
  begin(`chip ${label}`);
  const { context, page, troubles: errors } = await openSaver(browser, BASE, options);
  await loadTown(page, BASE);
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
    const run = await openSaver(browser, BASE, options, { store: bank(n) });
    await loadTown(run.page, BASE);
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
    check(`${label}: ${n} no page errors`, run.troubles.length === 0, run.troubles.join('\n'));
    await run.context.close();
  }
  const night = await openSaver(browser, BASE, options, { store: bank(1204), dark: true });
  await loadTown(night.page, BASE);
  await shot(night.page, `chip-${label}-1204-night`, await chipClip(night.page));
  await night.context.close();
  const nightZero = await openSaver(browser, BASE, options, { dark: true });
  await loadTown(nightZero.page, BASE);
  await shot(nightZero.page, `chip-${label}-0-night`, await chipClip(nightZero.page));
  await nightZero.context.close();
  check(`${label}: no page errors`, errors.length === 0, errors.join('\n'));
};

const chipBehaviour = async browser => {
  begin('chip behaviour');
  const {
    context,
    page,
    troubles: errors,
  } = await openSaver(
    browser,
    BASE,
    { viewport: { width: 1440, height: 900 } },
    { store: bank(10) },
  );
  await loadTown(page, BASE);
  await fire(page, 'game:start', { id: 'fang' });
  await changeBank(page, 'spendCheese', 4);
  await changeBank(page, 'addCheese', 1);
  await page.waitForTimeout(800);
  check(
    'chip does not move while a game is on',
    (await chipNumber(page)) === '10',
    await chipNumber(page),
  );
  await fire(page, 'game:leave', { id: 'fang', mode: 'over' });
  await page.waitForTimeout(1200);
  check(
    'chip counts to the new bank when the game is left',
    (await chipNumber(page)) === '7',
    await chipNumber(page),
  );
  await changeBank(page, 'addCheese', 20);
  await page.waitForTimeout(1300);
  check('chip counts up outside a game', (await chipNumber(page)) === '27', await chipNumber(page));

  await chipHops(page);
  check('no violations in the chip run', (await violations(page)).length === 0);
  check('no page errors in the chip run', errors.length === 0, errors.join('\n'));
  await context.close();
  await calmChip(browser);
};

const changeBank = (page, fn, arg) =>
  page.evaluate(
    async ({ fn, arg }) => (await import('/assets/js/cheese/bank.js'))[fn](arg, 'test'),
    { fn, arg },
  );

const chipHops = async page => {
  await fire(page, 'game:start', { id: 'flugt' });
  await changeBank(page, 'addCheese', 3);
  await fire(page, 'game:leave', { id: 'flugt', mode: 'over' });
  await page.waitForTimeout(600);
  check(
    'after Bolleflugten the chip waits for the walk home',
    (await chipNumber(page)) === '27',
    await chipNumber(page),
  );
  await fire(page, 'cheese:home', { won: 3, x: 300, y: 700 });
  await page.waitForTimeout(250);
  const flying = await page.locator('.by-hop').count();
  check('slices hop into the chip', flying >= 1 && flying <= 3, flying);
  await page.waitForTimeout(1600);
  check(
    'the hop counts the number up to the bank',
    (await chipNumber(page)) === '30',
    await chipNumber(page),
  );
  check('hop marks are gone', (await page.locator('.by-hop').count()) === 0);
  await changeBank(page, 'addCheese', 40);
  await page.waitForTimeout(1300);
  await fire(page, 'cheese:home', { won: 12, x: 200, y: 600 });
  await page.waitForTimeout(420);
  const many = await page.locator('.by-hop').count();
  check('at most eight slices are drawn', many >= 1 && many <= 8, many);
  await page.waitForTimeout(2400);
  check(
    'twelve slices count up to the bank',
    (await chipNumber(page)) === '70',
    await chipNumber(page),
  );
  await shot(page, 'chip-hop-desk-day');
};

const calmChip = async browser => {
  const calm = await openSaver(
    browser,
    BASE,
    { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' },
    { store: bank(5) },
  );
  await loadTown(calm.page, BASE);
  await calm.page.evaluate(async () => {
    const mod = await import('/assets/js/cheese/bank.js');
    mod.addCheese(4, 'flugt');
    document.dispatchEvent(new CustomEvent('cheese:home', { detail: { won: 4, x: 200, y: 600 } }));
  });
  await calm.page.waitForTimeout(150);
  check('reduced motion: no hopping marks', (await calm.page.locator('.by-hop').count()) === 0);
  check('reduced motion: the number just changes', (await chipNumber(calm.page)) === '9');
  await calm.context.close();
};

const caveLine = async (browser, label, options) => {
  begin(`cave line ${label}`);
  const {
    context,
    page,
    troubles: errors,
  } = await openSaver(browser, BASE, options, { store: bank(30) });
  await loadTown(page, BASE);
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
  await page.waitForTimeout(1300);
  await fire(page, 'game:start', { id: 'flugt' });
  await add(12);
  await fire(page, 'game:over', { id: 'flugt', score: 410, best: 410, record: true });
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
  await fire(page, 'game:leave', { id: 'flugt', mode: 'over' });
  await fire(page, 'game:start', { id: 'flugt' });
  check(`${label}: the line is emptied on every start`, await line().isHidden());
  await add(1);
  await fire(page, 'game:over', { id: 'flugt', score: 12, best: 410, record: false });
  check(`${label}: the cave line for 1`, (await line().textContent()) === 'Du samlede 1 ost.');
  await fire(page, 'game:leave', { id: 'flugt', mode: 'over' });
  await fire(page, 'game:start', { id: 'flugt' });
  await fire(page, 'game:over', { id: 'flugt', score: 3, best: 410, record: false });
  check(`${label}: with none the line stays hidden`, await line().isHidden());
  await fire(page, 'game:leave', { id: 'flugt', mode: 'over' });
  await fire(page, 'game:start', { id: 'flugt' });
  await add(4);
  await fire(page, 'game:over', { id: 'flugt', score: 50, best: 410, record: false });
  await fire(page, 'game:leave', { id: 'flugt', mode: 'over' });
  await fire(page, 'game:start', { id: 'fang' });
  await fire(page, 'game:over', { id: 'fang', score: 3, best: 3, record: true });
  check(`${label}: a Kasino game after it shows no leftover`, await line().isHidden());
  check(`${label}: flugt writes no seneste`, (await read(page, 'bmo-flugt-seneste')) === null);
  check(`${label}: cave line no violations`, (await violations(page)).length === 0);
  check(`${label}: cave line no page errors`, errors.length === 0, errors.join('\n'));
  await context.close();
};

const cardWords = async (browser, options) => {
  begin('chip card');
  const a = await openSaver(browser, BASE, options, { store: bank(128) });
  await loadTown(a.page, BASE);
  await a.page.locator('.by-chip').click();
  await a.page.waitForTimeout(400);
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
  await a.page.waitForTimeout(300);
  await a.page.screenshot({ path: path.join(SHOTS, 'chipkort-desk-128-day.png') });
  check(
    'card: the chip label says the bank',
    (await a.page.locator('.by-chip').getAttribute('aria-label')).endsWith(
      '128 oste, nok til en festhat',
    ),
  );
  await a.context.close();
  const b = await openSaver(browser, BASE, options);
  await loadTown(b.page, BASE);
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

const desktop = await chromium.launch();
await chipChecks(desktop, 'desk', DESK, 'desk');
await chipChecks(desktop, 'w320', NARROW, 'w320');
await chipBehaviour(desktop);
await cardWords(desktop, DESK);
await caveLine(desktop, 'desk', DESK);
await desktop.close();
const safari = await webkit.launch();
await chipChecks(safari, 'iphone', devices['iPhone 14'], 'iphone');
await caveLine(safari, 'iphone', devices['iPhone 14']);
await safari.close();
finish();
