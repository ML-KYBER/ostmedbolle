import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  DESK,
  NARROW,
  bank,
  endGame,
  loadTown,
  openMenu,
  openSaver,
  pause,
  read,
  waitForGame,
  shot,
} from '../../../support/games/cheese-page.mjs';

const BASE = await siteAddress();
const violations = page => page.evaluate(() => window.__violations);
const { check, begin, finish } = createSuite();

const HISTORY = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

const scores = (id, list) => ({ [`bmo-${id}-seneste`]: JSON.stringify(list) });

const tallEnough = async (page, selector, name) => {
  const heights = await page
    .locator(selector)
    .evaluateAll(list => list.map(b => b.getBoundingClientRect().height));
  check(
    name,
    heights.every(h => h >= 43.9),
    heights.join(),
  );
};

const betView = async (page, label) => {
  await page.locator('#spil .sats').first().click();
  await page.waitForTimeout(1100);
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
  await tallEnough(page, '.sats-trin', `${label}: stake buttons at least 2.75rem`);
  await tallEnough(page, '.sats-spil, .sats-tilbage', `${label}: bet buttons at least 2.75rem`);
  check(
    `${label}: no ring after clicking Sats`,
    await page.evaluate(() => !document.querySelector('#spil :focus-visible')),
  );
};

const chooseAndStake = async (page, label) => {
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
  await page.waitForTimeout(500);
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
};

const winTheBet = async (page, label) => {
  await page.locator('.sats-spil').click();
  await waitForGame(page);
  check(
    `${label}: the stake left the bank at the start`,
    (await read(page, 'bmo-ostebank')) === '36',
    await read(page, 'bmo-ostebank'),
  );
  await pause(page, true);
  await page.waitForTimeout(300);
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
  await page.waitForTimeout(1500);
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
      new CustomEvent('game:over', { detail: { id: 'fang', score: 500, best: 500, record: true } }),
    ),
  );
  await page.waitForTimeout(200);
  check(
    `${label}: a second game:over cannot pay twice`,
    (await read(page, 'bmo-ostebank')) === '56',
    await read(page, 'bmo-ostebank'),
  );
  check(
    `${label}: the line stays the first one`,
    (await page.locator('.over .sats-svar').textContent()) === win,
  );
};

const thenAFreeGame = async (page, label) => {
  await page.locator('.over .again').click();
  await waitForGame(page);
  check(`${label}: Spil igen is a free game`, (await read(page, 'bmo-ostebank')) === '56');
  check(`${label}: the win line is gone`, await page.locator('.over .sats-svar').isHidden());
  check(
    `${label}: no bet warning on the free game`,
    await page.locator('.pause .sats-pause').isHidden(),
  );
  await endGame(page, 90);
  await page.waitForTimeout(1200);
  check(`${label}: a free game pays nothing`, (await read(page, 'bmo-ostebank')) === '56');
  check(
    `${label}: a free game gives no result line`,
    await page.locator('.over .sats-svar').isHidden(),
  );
  check(
    `${label}: a free game is remembered too`,
    JSON.parse(await read(page, 'bmo-fang-seneste')).at(-1) === 90,
  );
};

const loseTheBet = async (page, label) => {
  await page.locator('.over .back').click();
  await page.waitForTimeout(1800);
  check(
    `${label}: the menu shows the new bank`,
    (await page.locator('#spil .sats-bank').textContent()).trim() === 'Din ost: 56',
  );
  await page.locator('#spil .sats').nth(1).click();
  await page.waitForTimeout(900);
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
  await page.waitForTimeout(1500);
  const lost = await page.locator('.over .sats-svar').textContent();
  check(
    `${label}: loss line`,
    lost === 'Du nåede 5. Målet var over 24, så indsatsen er væk.',
    lost,
  );
  check(`${label}: the loss costs only the stake`, (await read(page, 'bmo-ostebank')) === '51');
  await shot(page, `over-${label}-loss-day`);
  await page.locator('.over .back').click();
  await page.waitForTimeout(1800);
};

const leaveMidGame = async (page, label) => {
  await page.locator('#spil .sats').nth(2).click();
  await page.waitForTimeout(900);
  await page.locator('.sats-spil').click();
  await waitForGame(page);
  check(
    `${label}: a stake on Ost på ost left the bank`,
    (await read(page, 'bmo-ostebank')) === '46',
    await read(page, 'bmo-ostebank'),
  );
  await page.evaluate(async () => {
    const { state } = await import('/assets/js/front/state.js');
    const { leaveGame } = await import('/assets/js/games/arcade.js');
    state.run.game.score = 99999;
    leaveGame();
  });
  await page.waitForTimeout(1800);
  check(`${label}: leaving mid-game loses the stake`, (await read(page, 'bmo-ostebank')) === '46');
  await page.evaluate(() =>
    document.dispatchEvent(
      new CustomEvent('game:over', {
        detail: { id: 'ost', score: 99999, best: 99999, record: true },
      }),
    ),
  );
  await page.waitForTimeout(200);
  check(`${label}: no payout after leaving`, (await read(page, 'bmo-ostebank')) === '46');
  check(
    `${label}: the menu after leaving shows the lower bank`,
    (await page.locator('#spil .sats-bank').textContent()).trim() === 'Din ost: 46',
  );
  check(`${label}: no bet warning left`, await page.locator('.pause .sats-pause').isHidden());
};

const betFlow = async (browser, label, options) => {
  begin(`bet ${label}`);
  const {
    context,
    page,
    troubles: errors,
  } = await openSaver(browser, BASE, options, {
    store: { ...bank(40), ...scores('fang', HISTORY) },
  });
  await loadTown(page, BASE);
  await openMenu(page);
  await betView(page, label);
  await chooseAndStake(page, label);
  await winTheBet(page, label);
  await thenAFreeGame(page, label);
  await loseTheBet(page, label);
  await leaveMidGame(page, label);
  check(
    `${label}: the bet run has no violations`,
    (await violations(page)).length === 0,
    (await violations(page)).join(),
  );
  check(`${label}: the bet run has no page errors`, errors.length === 0, errors.join('\n'));
  await context.close();
};

const betNight = async (browser, label, options) => {
  begin(`bet night ${label}`);
  const { context, page } = await openSaver(browser, BASE, options, {
    dark: true,
    store: { ...bank(40), ...scores('fang', HISTORY) },
  });
  await loadTown(page, BASE);
  await openMenu(page);
  await page.locator('#spil .sats').first().click();
  await page.waitForTimeout(1100);
  await page.locator('.sats-mulighed').nth(1).click();
  await page.waitForTimeout(500);
  await shot(page, `bet-${label}-night`);
  await page.locator('.sats-spil').click();
  await waitForGame(page);
  await pause(page, true);
  await page.waitForTimeout(300);
  await shot(page, `pause-${label}-bet-night`);
  await pause(page, false);
  await endGame(page, 130);
  await page.waitForTimeout(1500);
  await shot(page, `over-${label}-win-night`);
  await page.evaluate(async () => (await import('/assets/js/games/arcade.js')).leaveGame());
  await page.waitForTimeout(1800);
  await page.locator('#spil .sats').first().click();
  await page.waitForTimeout(900);
  await page.locator('.sats-spil').click();
  await waitForGame(page);
  await endGame(page, 1);
  await page.waitForTimeout(1500);
  await shot(page, `over-${label}-loss-night`);
  await context.close();
};

const desktop = await chromium.launch();
await betFlow(desktop, 'desk', DESK);
await betNight(desktop, 'desk', DESK);
await betNight(desktop, 'w320', NARROW);
await desktop.close();
const safari = await webkit.launch();
await betFlow(safari, 'iphone', devices['iPhone 14']);
await betNight(safari, 'iphone', devices['iPhone 14']);
await safari.close();
finish();
