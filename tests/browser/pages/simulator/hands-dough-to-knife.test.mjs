import { chromium, webkit } from '../../../support/browsers.mjs';
import { DESKTOP, PHONE } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { dejSteps, haevningSteps } from '../../../support/bakery/hands-dough.mjs';
import { skaeringSteps } from '../../../support/bakery/hands-knife.mjs';
import { ovnSteps } from '../../../support/bakery/hands-oven.mjs';
import { answer, ready } from '../../../support/bakery/steps.mjs';
import { openBakery, quietCheck } from '../../../support/bakery/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const exposeStage = async context => {
  await context.route(/\/bag\/stage\/stage\.js(\?.*)?$/, async route => {
    const response = await route.fetch();
    const text = (await response.text()).replace('export const createStage =', 'const makeStage =');
    await route.fulfill({
      response,
      body: `${text}\nexport const createStage = (root, options) => { const made = makeStage(root, options); window.__stage = made; return made; };\n`,
    });
  });
};

const rememberPointer = () => {
  window.__pointer = 1;
  addEventListener('pointerdown', event => (window.__pointer = event.pointerId), true);
};

const suite = async (browser, label, device, still = false) => {
  const { context, page } = await openBakery(browser, BASE, { device, init: rememberPointer });
  await exposeStage(context);
  await ready(page, BASE);
  await answer(page, 'start');
  const touch = await page.evaluate(
    () => getComputedStyle(document.querySelector('.bageri')).touchAction,
  );
  check(`${label}: stage touch-action none`, touch === 'none', touch);
  await dejSteps(check, page, label, still);
  await haevningSteps(check, page, label, still);
  await ovnSteps(check, page, label, still);
  await skaeringSteps(check, page, label, still);
  await quiet(page, label);
  await context.close();
};

const computer = await chromium.launch();
await suite(computer, 'chromium desktop', DESKTOP);
await suite(computer, 'chromium reduced', { ...DESKTOP, reducedMotion: 'reduce' }, true);
await computer.close();
const phone = await webkit.launch();
await suite(phone, 'webkit iphone', PHONE);
await phone.close();
finish();
