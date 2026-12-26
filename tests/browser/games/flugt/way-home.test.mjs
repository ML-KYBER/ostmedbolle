import { chromium, webkit } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  checkHome,
  checkThrownOut,
  checkWalksAgain,
  crash,
  goIn,
  home,
  homeDone,
  watchGame,
} from '../../../support/flugt-home.mjs';
import { DESK, PHONE, loadStreet, openStreet } from '../../../support/flugt-street.mjs';

const BASE = await siteAddress();
const { check, begin, finish } = createSuite();

const playAndCrash = async page => {
  await page.evaluate(() => (window.__pilot.on = true));
  await page.waitForTimeout(15000);
  const far = await page.evaluate(() => window.__t.state.game?.game?.score ?? -1);
  check('the bot plays 15 s', far > 0, far);
  await page.evaluate(() => (window.__pilot.on = false));
  check('he crashes and the card shows', await crash(page));
  const back = await page.evaluate(() => document.querySelector('.over .back').textContent);
  check('the card reads Hjem til byen', back === 'Hjem til byen', back);
};

const playAgain = async (page, phone) => {
  if (phone) await page.locator('.again').tap();
  else await page.locator('.again').click();
  await page.waitForTimeout(600);
  const restarted = await page.evaluate(() => ({
    mode: window.__t.state.mode,
    main: getComputedStyle(document.querySelector('main')).visibility,
    classes: document.documentElement.className,
    hjem: window.__t.log.filter(entry => entry.name === 'game:home').length,
  }));
  check(
    'Spil igen restarts without the street',
    restarted.mode === 'play' && restarted.main === 'hidden' && !restarted.hjem,
    restarted,
  );
  check('he crashes again', await crash(page));
};

const goHome = async (page, phone) => {
  const before = await page.evaluate(() => history.length);
  if (phone) await page.locator('.over .back').tap();
  else await page.locator('.over .back').click();
  check('the way home ends', await homeDone(page));
  const h = await home(page);
  checkHome(check, h);
  await checkThrownOut(check, page);
  check('the way home takes about 2 s', h.took > 900 && h.took < 2600, h.took);
  const after = await page.evaluate(() => history.length);
  check('history length unchanged', after === before, [before, after]);
  await checkWalksAgain(check, page, phone);
};

for (const [engine, device, phone] of [
  [chromium, DESK, false],
  [webkit, PHONE, true],
]) {
  begin(`game ${phone ? 'iphone' : 'desk'}`);
  const browser = await engine.launch();
  const { page, troubles, violations } = await openStreet(browser, BASE, device);
  await loadStreet(page, BASE);
  await watchGame(page, BASE);
  check('walks into the game', await goIn(page, phone));
  await playAndCrash(page);
  await playAgain(page, phone);
  await goHome(page, phone);
  check('no page errors', troubles.length === 0, troubles);
  const refused = await violations();
  check('no violations', refused.length === 0, refused);
  await browser.close();
}
finish();
