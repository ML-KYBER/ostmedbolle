import { chromium, webkit } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { checkHome, crash, goIn, home, homeDone, watchGame } from '../../../support/flugt-home.mjs';
import {
  DESK,
  PHONE,
  atGate,
  inGame,
  loadStreet,
  openStreet,
  settle,
} from '../../../support/flugt-street.mjs';

const BASE = await siteAddress();
const BEFORE = `${BASE}/robots.txt`;
const { check, begin, finish } = createSuite();
const chrome = await chromium.launch();
const safari = await webkit.launch();

const leftTheCard = page =>
  page
    .waitForFunction(() => window.__t.log.some(entry => entry.name === 'spil:hjem'), null, {
      timeout: 4000,
    })
    .catch(() => {});

const watched = async (browser, device, { calm = false, start } = {}) => {
  const visit = await openStreet(browser, BASE, device, { calm });
  if (start) await visit.page.goto(start);
  await loadStreet(visit.page, BASE);
  await watchGame(visit.page, BASE);
  return visit;
};

const noPageErrors = async ({ troubles, close }) => {
  check('no page errors', troubles.length === 0, troubles);
  await close();
};

const paused = async () => {
  const visit = await watched(chrome, DESK, { start: BEFORE });
  const { page } = visit;
  check('walks into the game', await goIn(page, false));
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const card = await page.evaluate(() => [
    !document.querySelector('.pause').hidden,
    document.querySelector('.pause .quit').textContent,
  ]);
  check('Esc pauses, the card reads Hjem til byen', card[0] && card[1] === 'Hjem til byen', card);
  await page.locator('.pause .quit').click();
  check('the way home ends', await homeDone(page));
  checkHome(check, await home(page));
  await page.goBack();
  await page.waitForTimeout(800);
  check('Back afterwards leaves the page as before', page.url() === BEFORE, page.url());
  await noPageErrors(visit);
};

const checkSkipped = async (page, name) => {
  const h = await home(page);
  check(name, h.homes === 1 && !h.dark && !h.classes.length, h);
  checkHome(check, h);
};

const escapeOnCard = async () => {
  const visit = await watched(chrome, DESK);
  const { page } = visit;
  check('walks into the game', await goIn(page, false));
  check('he crashes', await crash(page));
  await page.keyboard.press('Escape');
  await leftTheCard(page);
  await page.waitForTimeout(250);
  await page.keyboard.press('Shift');
  await page.waitForTimeout(150);
  await checkSkipped(page, 'a key skips to the end');
  await noPageErrors(visit);
};

const keyboardOnCard = async () => {
  const { page, close } = await watched(chrome, DESK);
  check('walks into the game', await goIn(page, false));
  check('he crashes', await crash(page));
  await page.locator('.over .back').focus();
  await page.keyboard.press('Enter');
  check('the way home ends', await homeDone(page));
  checkHome(check, await home(page), { keyboard: true });
  await close();
};

const tapToSkip = async () => {
  const visit = await watched(safari, PHONE);
  const { page } = visit;
  check('walks into the game', await goIn(page, true));
  check('he crashes', await crash(page));
  await page.locator('.over .back').tap();
  await leftTheCard(page);
  await page.waitForTimeout(200);
  await page.touchscreen.tap(195, 300);
  await page.waitForTimeout(150);
  await checkSkipped(page, 'a tap skips to the end');
  check('the tap opens nothing', (await page.evaluate(() => location.pathname)) === '/');
  await noPageErrors(visit);
};

const reducedMotion = async () => {
  const visit = await watched(chrome, DESK, { calm: true });
  const { page } = visit;
  await atGate(page);
  await page.keyboard.press('ArrowRight');
  await settle(page);
  await page.waitForTimeout(500);
  const pressed = Date.now();
  await page.keyboard.press('ArrowRight');
  check('the signpost cuts to the game', await inGame(page));
  check('no dark rise to wait for', Date.now() - pressed < 1500, Date.now() - pressed);
  const running = await page.evaluate(() =>
    document.querySelector('.bollenaut').classList.contains('loeber'),
  );
  check('no run', !running);
  check('he crashes', await crash(page));
  await page.locator('.over .back').click();
  check('the way home ends', await homeDone(page, 4000));
  const h = await home(page);
  checkHome(check, h);
  check('cut home', Math.abs(h.took) < 150 && h.homes && h.hjem, h.took);
  await noPageErrors(visit);
};

for (const [name, way] of [
  ['pause desk', paused],
  ['esc on card desk', escapeOnCard],
  ['keyboard card desk', keyboardOnCard],
  ['tap skip iphone', tapToSkip],
  ['reduced motion', reducedMotion],
]) {
  begin(name);
  await way();
}

await chrome.close();
await safari.close();
finish();
