import { chromium, webkit } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  checkHome,
  checkThrownOut,
  crash,
  goIn,
  home,
  homeDone,
  watchGame,
} from '../../../support/flugt/home.mjs';
import { DESK, PHONE, loadStreet, openStreet } from '../../../support/flugt/street.mjs';

const BASE = await siteAddress();
// Where the visitor was before the town: Back has to lead there again.
const BEFORE = `${BASE}/robots.txt`;
const { check, begin, finish } = createSuite();

const back = async (browser, device, phone, onCard) => {
  const { page, troubles, close } = await openStreet(browser, BASE, device);
  await page.goto(BEFORE);
  await loadStreet(page, BASE);
  await watchGame(page, BASE);
  const length = await page.evaluate(() => history.length);
  check('walks into the game', await goIn(page, phone));
  const pushed = await page.evaluate(() => [history.length, location.hash]);
  check(
    'one history entry with the address',
    pushed[0] === length + 1 && pushed[1] === '#bolleflugten',
    pushed,
  );
  if (onCard) check('he crashes', await crash(page));
  else await page.waitForTimeout(1500);
  await page.goBack();
  check('the short way home ends', await homeDone(page, 4000));
  const h = await home(page);
  checkHome(check, h);
  await checkThrownOut(check, page);
  check('short way is quick', h.took >= 0 && h.took < 1300, h.took);
  const url = await page.evaluate(() => location.pathname);
  check('still on the page', url === '/', url);
  await page.goBack();
  await page.waitForTimeout(800);
  check('a second Back leaves the page', page.url() === BEFORE, page.url());
  check('no page errors', troubles.length === 0, troubles);
  await close();
};

for (const [engine, device, phone] of [
  [chromium, DESK, false],
  [webkit, PHONE, true],
]) {
  const browser = await engine.launch();
  for (const onCard of [false, true]) {
    begin(`back ${phone ? 'iphone' : 'desk'} ${onCard ? 'on the card' : 'in play'}`);
    await back(browser, device, phone, onCard);
  }
  await browser.close();
}
finish();
