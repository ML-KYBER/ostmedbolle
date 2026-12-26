import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { ready } from '../../../support/bakery/steps.mjs';
import { quietCheck, openBakery } from '../../../support/bakery/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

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
  const { context, page } = await openBakery(browser, BASE, {
    device: contextOptions,
    init: RESUME_NEVER,
  });
  let release;
  const gate = new Promise(resolve => (release = resolve));
  await context.route(/\/assets\/js\/core\/sound\.js/, async route => {
    await gate;
    await route.continue();
  });
  await ready(page, BASE);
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

await onBothScreens(async (browser, label, device) => {
  await soundLifeSuite(browser, label, device);
});
finish();
