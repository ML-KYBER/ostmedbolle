import { setTimeout as sleep } from 'node:timers/promises';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openTower, ready, quietCheck, onBothScreens } from '../../../support/tower/visit.mjs';
import { countSounds, gatedAudio } from '../../../support/tower/stubs.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const twoSteps = async page => {
  await page.evaluate(() => {
    const tower = window.bolletaarn;
    tower.walker.goTo(Math.round(tower.walker.progress) + 2);
  });
  await page.waitForTimeout(1600);
};

const silentByDefault = async (page, label) => {
  const before = await page.evaluate(() => localStorage.getItem('bmo-lyd'));
  const button = page.locator('#lyd');
  check(
    `${label} sound: it starts off`,
    (await button.getAttribute('aria-pressed')) === 'false' &&
      (await button.getAttribute('aria-label')) === 'Slå lyden til',
  );
  await twoSteps(page);
  check(`${label} sound: silent while off`, (await page.evaluate(() => window.__sounds)) === 0);
  return before;
};

const onAndOff = async (page, label, before) => {
  const button = page.locator('#lyd');
  const step = () => twoSteps(page);
  await button.click();
  await page.waitForTimeout(500);
  check(
    `${label} sound: the button turns it on`,
    (await button.getAttribute('aria-pressed')) === 'true' &&
      (await button.getAttribute('aria-label')) === 'Slå lyden fra',
  );
  const first = await page.evaluate(() => window.__sounds);
  await step();
  const second = await page.evaluate(() => window.__sounds);
  check(
    `${label} sound: steps and notes sound while on`,
    first > 0 && second > first,
    `${first} ${second}`,
  );
  await button.click();
  await page.waitForTimeout(400);
  check(
    `${label} sound: the button turns it off`,
    (await button.getAttribute('aria-pressed')) === 'false',
  );
  const off = await page.evaluate(() => window.__sounds);
  await step();
  check(`${label} sound: silent again`, (await page.evaluate(() => window.__sounds)) === off);
  check(
    `${label} sound: nothing is stored for later`,
    (await page.evaluate(() => localStorage.getItem('bmo-lyd'))) === before,
  );
  await button.click();
  await page.waitForTimeout(500);
  await ready(page, BASE);
  check(
    `${label} sound: a new visit starts off`,
    (await page.locator('#lyd').getAttribute('aria-pressed')) === 'false',
  );
};

const soundSuite = async (browser, label, options) => {
  const { context, page } = await openTower(browser, BASE, {
    device: options,
    stubs: [countSounds],
  });
  await ready(page, BASE);
  const before = await silentByDefault(page, label);
  await onAndOff(page, label, before);
  await quiet(page, `${label} sound`);
  await context.close();
};

const soundState = page =>
  page.evaluate(() => ({
    pressed: document.querySelector('#lyd').getAttribute('aria-pressed'),
    on: window.bolletaarn.page.sound.on,
    live: window.bolletaarn.page.sound.live,
    flag: localStorage.getItem('bmo-lyd'),
  }));

const leavingAndComingBack = async (page, label) => {
  let now;
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
  });
  now = await soundState(page);
  check(
    `${label} pagehide: the site's own sound flag is put back`,
    now.flag === '0',
    JSON.stringify(now),
  );
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  now = await soundState(page);
  check(
    `${label} pageshow from the back and forward cache: the button matches the sound`,
    now.pressed === String(now.on) && now.on && now.flag === '1',
    JSON.stringify(now),
  );
  await page.mouse.click(60, 300);
  await page.waitForTimeout(500);
  now = await soundState(page);
  check(`${label} a later tap keeps the sound live`, now.live && now.pressed === 'true');
  await page.locator('#lyd').click();
  await page.waitForTimeout(400);
  now = await soundState(page);
  check(
    `${label} sound gate: the button turns it off and the flag is as it was`,
    now.pressed === 'false' && !now.on && now.flag === '0',
    JSON.stringify(now),
  );
};

const gatedSoundSuite = async (browser, label, options) => {
  const made = await openTower(browser, BASE, {
    device: options,
    stubs: [countSounds, gatedAudio],
    seeds: { 'bmo-lyd': '0' },
  });
  await ready(made.page, BASE);
  await made.page.waitForFunction(
    () =>
      performance
        .getEntriesByType('resource')
        .some(r => r.name.includes('/assets/js/core/sound.js')),
    null,
    { timeout: 8000 },
  );
  await made.page.waitForTimeout(300);
  const button = made.page.locator('#lyd');
  await button.click();
  await made.page.waitForTimeout(700);
  const now = await soundState(made.page);
  check(
    `${label} sound gate: the first tap paints the button and the sound is live`,
    now.pressed === 'true' && now.on && now.live && now.flag === '1',
    JSON.stringify(now),
  );
  check(
    `${label} sound gate: the audio context was only resumed inside a tap`,
    (await made.page.evaluate(() => window.__resumeCalls)).every(Boolean),
  );
  await leavingAndComingBack(made.page, label);
  await quiet(made.page, `${label} sound gate`);
  await made.context.close();
};

const lateEngineSuite = async (browser, label, options) => {
  const made = await openTower(browser, BASE, {
    device: options,
    stubs: [countSounds, gatedAudio],
  });
  await made.context.route(/assets\/js\/core\/sound\.js/, async route => {
    await sleep(2600);
    await route.continue();
  });
  await ready(made.page, BASE);
  await made.page.locator('#lyd').click();
  await made.page.waitForTimeout(300);
  check(
    `${label} sound before the engine has loaded: the button still paints`,
    (await made.page.locator('#lyd').getAttribute('aria-pressed')) === 'true' &&
      (await made.page.locator('#lyd').getAttribute('aria-label')) === 'Slå lyden fra',
  );
  await made.page.waitForTimeout(3500);
  check(
    `${label} sound before the engine has loaded: nothing resumed outside a tap`,
    (await made.page.evaluate(() => window.__resumeCalls)).every(Boolean),
    JSON.stringify(await made.page.evaluate(() => window.__resumeCalls)),
  );
  await made.page.mouse.click(60, 300);
  await made.page.waitForTimeout(700);
  check(
    `${label} sound before the engine has loaded: the next tap makes it live`,
    await made.page.evaluate(() => window.bolletaarn.page.sound.live),
  );
  await quiet(made.page, `${label} late sound`);
  await made.context.close();
};

await onBothScreens(async (browser, label, options, shot) => {
  await soundSuite(browser, label, options, shot);
  await gatedSoundSuite(browser, label, options, shot);
  await lateEngineSuite(browser, label, options, shot);
});
finish();
