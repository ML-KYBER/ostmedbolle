import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { loadTown, openMenu } from '../../../support/games/cheese-page.mjs';
import {
  CASES,
  openPlayer,
  overflow,
  shot,
  state,
  texts,
} from '../../../support/games/highscores-page.mjs';

const BASE = await siteAddress();
const { check, begin, finish } = createSuite();

const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud', 'flugt'];

const UNITS = {
  fang: 'boller',
  slange: 'oste',
  ost: 'skiver',
  vende: 'point',
  brud: 'point',
  flugt: 'meter',
};

const onTheList = async (page, label) => {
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
};

const theView = async (page, label, log) => {
  await page.locator('.topliste').click();
  await page.waitForTimeout(1200);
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
};

const eachGame = async (page, label, log) => {
  for (const id of GAMES) {
    await page.locator(`.top-gm[data-top="${id}"]`).click();
    await page.waitForTimeout(350);
    const pressed = await page.locator('.top-gm[aria-pressed="true"]').getAttribute('data-top');
    check(`${label}: ${id} gets pressed`, pressed === id);
    check(`${label}: ${id} asked the board`, log.gets.includes(id), JSON.stringify(log.gets));
    const unit = await texts(page, '.top-raekke:first-child small');
    check(`${label}: ${id} unit`, unit[0] === UNITS[id], unit[0]);
  }
};

const theTabs = async (page, label) => {
  await page.locator('.top-fane[data-tab="all"]').click();
  await page.waitForTimeout(200);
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
};

const backAndAgain = async (page, label) => {
  await page.locator('.top-tilbage').click();
  await page.waitForTimeout(1000);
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
  await page.waitForTimeout(900);
  check(
    `${label}: reopening keeps the game last chosen (Bolleflugten)`,
    (await page.locator('.top-gm[aria-pressed="true"]').getAttribute('data-top')) === 'flugt',
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  const afterEsc = await state(page);
  check(
    `${label}: Esc steps back to the list, the card stays`,
    afterEsc.open && !afterEsc.top && afterEsc.listShown,
    JSON.stringify(afterEsc),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1200);
  check(`${label}: a second Esc closes the card`, !(await state(page)).open);
  await openMenu(page);
  check(`${label}: a closed card drops the view`, !(await state(page)).top);
};

const run = async (browser, label, options, extra = {}) => {
  begin(label);
  const { context, page, errors, violations, log } = await openPlayer(browser, BASE, options, {
    fixture: true,
    dark: extra.dark,
    store: extra.seed,
  });
  await loadTown(page, BASE);
  await openMenu(page);
  await onTheList(page, label);
  await theView(page, label, log);
  await eachGame(page, label, log);
  await theTabs(page, label);
  await backAndAgain(page, label);
  check(`${label}: no policy violations`, (await violations()).length === 0);
  check(`${label}: no page errors`, errors().length === 0, errors().join('\n'));
  await context.close();
};

const keyboard = async (browser, label, options) => {
  begin(label);
  const { context, page, errors } = await openPlayer(browser, BASE, options, { fixture: true });
  await loadTown(page, BASE);
  await openMenu(page);
  await page.locator('.topliste').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1100);
  let s = await state(page);
  check(`${label}: Enter opens the view`, s.top, JSON.stringify(s));
  check(
    `${label}: focus on the first game button with a ring`,
    s.focusClass.includes('top-gm') && s.focusVisible,
    JSON.stringify(s),
  );
  await page.locator('.top-gm[data-top="slange"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  check(
    `${label}: Enter picks a game`,
    (await page.locator('.top-gm[aria-pressed="true"]').getAttribute('data-top')) === 'slange',
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  s = await state(page);
  check(
    `${label}: Esc by keyboard returns focus to Topliste with a ring`,
    s.open && !s.top && s.focusClass.includes('topliste') && s.focusVisible,
    JSON.stringify(s),
  );
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000);
  await page.locator('.top-tilbage').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000);
  s = await state(page);
  check(
    `${label}: Tilbage by keyboard returns focus to Topliste with a ring`,
    !s.top && s.focusClass.includes('topliste') && s.focusVisible,
    JSON.stringify(s),
  );
  check(`${label}: no page errors`, errors().length === 0, errors().join('\n'));
  await context.close();
};

const lastPlayed = async (browser, options) => {
  begin('last played');
  const { context, page } = await openPlayer(browser, BASE, options, { fixture: true });
  await loadTown(page, BASE);
  await page.evaluate(async () => {
    (await import('/assets/js/front/state.js')).state.gameId = 'brud';
  });
  await openMenu(page);
  await page.locator('.topliste').click();
  await page.waitForTimeout(900);
  check(
    'last played: the view starts on the game last played',
    (await page.locator('.top-gm[aria-pressed="true"]').getAttribute('data-top')) === 'brud',
  );
  await context.close();
};

const states = async (browser, label, options) => {
  begin(label);
  for (const [mode, text] of [
    ['empty', 'Ingen på listen endnu. Bliv den første.'],
    ['fail', 'Listen kunne ikke hentes.'],
    ['abort', 'Listen kunne ikke hentes.'],
  ]) {
    const { context, page, errors } = await openPlayer(browser, BASE, options, { fixture: mode });
    await loadTown(page, BASE);
    await openMenu(page);
    await page.locator('.topliste').click();
    await page.waitForTimeout(1100);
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
        await page.waitForTimeout(900);
        return !(await state(page)).top;
      })(),
    );
    check(`${label}: ${mode}, no page errors`, errors().length === 0, errors().join('\n'));
    if (mode === 'empty') await shot(page, `${label}-empty`);
    await context.close();
  }
  await hostileNames(browser, label, options);
};

const hostileNames = async (browser, label, options) => {
  const data = {
    day: [
      { n: '<img src=x onerror=alert(1)>', s: 5 },
      { n: 'Mmmmmmmmmmmm', s: 1234567 },
      { n: 'W W W W W W', s: 1 },
    ],
    all: [],
  };
  const custom = await openPlayer(browser, BASE, options, { fixture: 'custom', data });
  await loadTown(custom.page, BASE);
  await openMenu(custom.page);
  await custom.page.locator('.topliste').click();
  await custom.page.waitForTimeout(1100);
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
  check(`${label}: no page errors`, custom.errors().length === 0, custom.errors().join('\n'));
  await custom.context.close();
};

const [narrow, , wide] = CASES.map(([, device]) => device);
const iphone = devices['iPhone 14'];
const desktop = await chromium.launch();
for (const [label, options] of CASES) {
  await run(desktop, `chromium ${label}`, options);
  await run(desktop, `chromium ${label} dark`, options, { dark: true });
}
await run(desktop, 'chromium w320 reduced motion', { ...narrow, reducedMotion: 'reduce' });
await keyboard(desktop, 'chromium keyboard', wide);
await keyboard(desktop, 'chromium keyboard w320', narrow);
await lastPlayed(desktop, narrow);
await states(desktop, 'chromium w320 states', narrow);
await states(desktop, 'chromium w1440 states', wide);
await desktop.close();
const safari = await webkit.launch();
await run(safari, 'webkit iphone', iphone);
await run(safari, 'webkit iphone dark', iphone, { dark: true });
await run(safari, 'webkit w320', narrow);
await run(safari, 'webkit w1440', wide);
await keyboard(safari, 'webkit keyboard', wide);
await states(safari, 'webkit iphone states', iphone);
await safari.close();
finish();
