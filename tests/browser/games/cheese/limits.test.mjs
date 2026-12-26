import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  DESK,
  bank,
  loadTown,
  openMenu,
  openSaver,
  read,
  waitForGame,
} from '../../../support/games/cheese-page.mjs';

const BASE = await siteAddress();
const { check, begin, finish } = createSuite();

const limits = async (browser, label, options) => {
  begin(`limits ${label}`);
  const {
    context,
    page,
    troubles: errors,
  } = await openSaver(browser, BASE, options, { store: bank(4) });
  await loadTown(page, BASE);
  await openMenu(page);
  await page.locator('#spil .sats').first().click();
  await page.waitForTimeout(900);
  check(
    `${label}: a bank of 4 starts the stake at 4`,
    (await page.locator('.sats-antal').textContent()) === '4',
  );
  check(`${label}: plus is off at the bank`, await page.locator('.sats-trin').nth(1).isDisabled());
  await page.evaluate(() => {
    localStorage.setItem('bmo-ostebank', '2');
    window.dispatchEvent(new StorageEvent('storage', { key: 'bmo-ostebank' }));
  });
  await page.waitForTimeout(300);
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
  await page.waitForTimeout(1500);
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
  await richBank(browser, label, options);
  await emptyBank(browser, label, options);
  check(`${label}: limits no page errors`, errors.length === 0, errors.join('\n'));
};

const richBank = async (browser, label, options) => {
  const rich = await openSaver(browser, BASE, options, { store: bank(90) });
  await loadTown(rich.page, BASE);
  await openMenu(rich.page);
  await rich.page.locator('#spil .sats').first().click();
  await rich.page.waitForTimeout(900);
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
};

const emptyBank = async (browser, label, options) => {
  const empty = await openSaver(browser, BASE, options, { store: bank(0) });
  await loadTown(empty.page, BASE);
  const refused = await empty.page.evaluate(async () => {
    const { placeBet } = await import('/assets/js/cheese/bets.js');
    return placeBet('fang', 1, 0);
  });
  check(`${label}: no bet with an empty bank`, refused === false);
  await empty.context.close();
};

const desktop = await chromium.launch();
await limits(desktop, 'desk', DESK);
await desktop.close();
const safari = await webkit.launch();
await limits(safari, 'iphone', devices['iPhone 14']);
await safari.close();
finish();
