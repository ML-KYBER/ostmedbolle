import { setTimeout as sleep } from 'node:timers/promises';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  onGalaxyScreens,
  openGalaxy,
  ready,
  expectedPlanets,
  openSearch,
  loseContext,
} from '../../../support/galaxy/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();

const keysStayWhereTheyAre = async (page, label) => {
  const rings = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.ring-navn')].map(n => n.style.transform).join('|'),
    );
  await page.evaluate(() => document.activeElement.blur());
  let base = await rings();
  for (let i = 0; i < 25; i++) {
    await sleep(700);
    const again = await rings();
    if (again === base) break;
    base = again;
  }
  await openSearch(page);
  await page.focus('#sog-felt');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(1200);
  check(label + ' arrow keys in the search field do not turn the camera', (await rings()) === base);
  await page.fill('#sog-felt', 'ha');
  await page.waitForSelector('#forslag button');
  await page.focus('#forslag button');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(800);
  check(label + ' arrow keys in the result list do not turn the camera', (await rings()) === base);
  await page.keyboard.press('Escape');
  if ((await page.locator('#sog-knap').getAttribute('aria-expanded')) === 'true')
    await page.click('#sog-knap');
  await page.click('.sm-knap');
  await page.waitForTimeout(300);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(800);
  check(label + ' arrow keys in the site menu do not turn the camera', (await rings()) === base);
  await page.keyboard.press('Escape');
  const sheetKeys = await page.evaluate(() =>
    ['#sted', '#forklaring'].map(selector => {
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      });
      document.querySelector(selector).dispatchEvent(event);
      return event.defaultPrevented;
    }),
  );
  check(
    label + ' arrow keys in a sheet are left to the sheet',
    sheetKeys.every(prevented => !prevented),
    JSON.stringify(sheetKeys),
  );
  await page.evaluate(() => document.activeElement.blur());
  await page.mouse.move(5, 5);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(1200);
  check(label + ' arrow keys on the page still turn the camera', (await rings()) !== base);
};

const lostContext = async (page, label) => {
  await loseContext(page);
  await page.waitForSelector('#tabt', { state: 'visible', timeout: 5000 });
  check(
    label + ' lost context: the card says the galaxy went out',
    (await page.locator('#tabt h2').textContent()) === 'Galaksen gik ud, genindlæs siden' &&
      (await page.locator('#genindlaes').isVisible()),
  );
  await page.waitForTimeout(500);
  check(
    label + ' lost context: the loop is stopped',
    (await page.locator('#galakse').getAttribute('data-loeb')) === 'nej',
  );
  const listed = await page.evaluate(() => ({
    places: document.querySelectorAll('#fald-ringe .fald-kort').length,
    list: document.querySelector('#uden-webgl').getBoundingClientRect().top,
    card: document.querySelector('#tabt').getBoundingClientRect().bottom,
  }));
  check(
    label + ' lost context: every place is listed under the message',
    listed.places === (await expectedPlanets(page)) &&
      listed.list >= listed.card - 1 &&
      (await page.locator('#uden-webgl').isVisible()) &&
      !(await page.locator('#galakse').isVisible()),
    JSON.stringify(listed),
  );
  await page.evaluate(() => window.__lose.restoreContext());
  await page.waitForSelector('#tabt', { state: 'hidden', timeout: 5000 });
  await page.waitForTimeout(1500);
  check(
    label + ' restored context: the list is gone and the galaxy is back',
    !(await page.locator('#uden-webgl').isVisible()) &&
      (await page.locator('#laerred').isVisible()) &&
      (await page.locator('.knapper').isVisible()),
  );
  check(
    label + ' restored context: the loop runs again',
    (await page.locator('#galakse').getAttribute('data-loeb')) === 'ja',
  );
  check(
    label + ' restored context: the sun label is back',
    await page.evaluate(() => Number(document.querySelector('.ring-navn.sol').style.opacity) > 0.5),
  );
};

const keysSuite = async (browser, label, options) => {
  const keys = await openGalaxy(browser, BASE, options);
  await ready(keys.page, BASE);
  await keys.page.waitForTimeout(3000);
  await keysStayWhereTheyAre(keys.page, label);
  await lostContext(keys.page, label);
  check(
    label + ' keys and lost context: no violations',
    (await keys.page.evaluate(() => window.__violations)).length === 0,
  );
  check(
    label + ' keys and lost context: no page errors',
    keys.errors.length === 0,
    keys.errors.join(' / '),
  );
  await keys.context.close();
};

await onGalaxyScreens(keysSuite);
finish();
