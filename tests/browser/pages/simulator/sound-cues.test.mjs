import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { ready, answer } from '../../../support/bakery/steps.mjs';
import { quietCheck, openBakery } from '../../../support/bakery/visit.mjs';
import { stubGestures } from '../../../support/bakery/baker.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const CUES = [
  'dough-swipe',
  'dough-pick',
  'dough-drop',
  'proof-tick',
  'proof-limit',
  'proof-sink',
  'dial-turn',
  'tray-in',
  'door-close',
  'bake-tick',
  'oven-smoke',
  'door-open',
  'tray-out',
  'knife-draw',
  'knife-cut',
  'knife-up',
  'spread',
  'stroke-done',
  'stroke-lost',
  'knife-down',
  'pot-lift',
  'butter-set',
  'butter-wipe',
  'cheese-swipe',
  'cheese-take',
  'slicer-tick',
  'slice-cut',
  'slice-land',
  'tool-pick',
  'grinder-turn',
  'grain-land',
  'salt-shake',
  'honey-draw',
  'honey-run',
  'jam-drop',
  'step',
  'line',
  'chip',
  'slide',
  'tile',
  'bell',
  'top',
  'burnt',
  'fine',
];

const LOOP_CUES = [
  ['proof-start', 'proof-stop'],
  ['bake-start', 'bake-stop'],
  ['toast-on', 'toast-off'],
];

const ARM = async () => {
  const { sound } = await import('/assets/js/core/sound.js');
  window.__snd = [];
  for (const name of ['tone', 'hiss', 'plop', 'puff', 'fanfare', 'crunch', 'gong', 'whoosh']) {
    if (sound[name].__armed) continue;
    const original = sound[name];
    sound[name] = (...args) => {
      window.__snd.push([name, ...args]);
      return original(...args);
    };
    sound[name].__armed = true;
  }
};

const heard = page => page.evaluate(() => window.__snd.length);

const overlap = (a, b) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const theButton = async (page, label) => {
  const button = page.locator('#lyd');
  const box = await button.boundingBox();
  check(
    `${label}: sound button is 44 px or more`,
    box.width >= 43.5 && box.height >= 43.5,
    JSON.stringify(box),
  );
  check(
    `${label}: sound button starts off`,
    (await button.getAttribute('aria-pressed')) === 'false',
  );
  check(
    `${label}: sound button says what it does`,
    (await button.getAttribute('aria-label')) === 'Slå lyden til',
  );
  const rects = await page.evaluate(() => {
    const r = sel => document.querySelector(sel).getBoundingClientRect().toJSON();
    return { lyd: r('#lyd'), hjem: r('.bag-bar .hjem'), menu: r('.sm-knap'), scene: r('#scene') };
  });
  check(
    `${label}: sound button clear of menu and home`,
    !overlap(rects.lyd, rects.menu) && !overlap(rects.lyd, rects.hjem),
    JSON.stringify(rects),
  );
  check(
    `${label}: sound button inside the stage`,
    rects.lyd.right <= rects.scene.right + 1 && rects.lyd.top >= 0,
  );
};

const everyCue = async (page, label) => {
  const button = page.locator('#lyd');
  await page.evaluate(() => window.__ctx.dej.cue('dough-drop', 1));
  await page.waitForTimeout(150);
  check(`${label}: nothing sounds while sound is off`, (await heard(page)) === 0);
  await button.click();
  await page.waitForFunction(
    () => document.querySelector('#lyd').getAttribute('aria-pressed') === 'true',
    null,
    { timeout: 8000 },
  );
  check(`${label}: sound button on`, (await button.getAttribute('aria-label')) === 'Slå lyden fra');
  await page
    .waitForFunction(() => window.__snd.length > 0, null, { timeout: 8000 })
    .catch(() => {});
  check(`${label}: turning on plays a plop`, (await heard(page)) > 0);
  await page.waitForFunction(
    async () => (await import('/assets/js/core/sound.js')).sound.live === true,
    null,
    { timeout: 8000 },
  );
  await page.evaluate(() => (window.__snd.length = 0));
  const missing = [];
  for (const name of CUES) {
    await page.evaluate(n => {
      window.__snd.length = 0;
      window.__ctx.dej.cue(n, 0.6);
    }, name);
    await page.waitForTimeout(45);
    if ((await heard(page)) === 0) missing.push(name);
  }
  check(`${label}: every cue makes a sound`, missing.length === 0, missing.join());
  await page.evaluate(() => {
    window.__snd.length = 0;
    const c = window.__ctx.dej;
    c.cue('slicer-pull', 0);
  });
  await page.waitForTimeout(80);
  await page.evaluate(() => window.__ctx.dej.cue('slicer-pull', 0.6));
  await page.waitForTimeout(60);
  check(`${label}: slicer follows the pull`, (await heard(page)) > 0);
};

const loopsAndLevels = async (page, label) => {
  for (const [start, stop] of LOOP_CUES) {
    await page.evaluate(n => {
      window.__snd.length = 0;
      window.__ctx.dej.cue(n, 0.7);
    }, start);
    await page.waitForTimeout(750);
    check(`${label}: ${start} keeps sounding`, (await heard(page)) > 2, String(await heard(page)));
    await page.evaluate(n => window.__ctx.dej.cue(n, 0.7), stop);
    await page.waitForTimeout(350);
    const before = await heard(page);
    await page.waitForTimeout(500);
    check(
      `${label}: ${stop} stops it`,
      (await heard(page)) === before,
      `${before} ${await heard(page)}`,
    );
  }
  await page.evaluate(() => {
    window.__snd.length = 0;
    window.__ctx.dej.cue('pot-pour', 1);
  });
  await page.waitForTimeout(300);
  check(`${label}: pour sounds`, (await heard(page)) > 1);
  await page.waitForTimeout(1300);
  const poured = await heard(page);
  await page.waitForTimeout(400);
  check(`${label}: pour ends by itself`, (await heard(page)) === poured);
  const volume = async amount => {
    await page.evaluate(a => {
      window.__snd.length = 0;
      window.__ctx.dej.cue('knife-draw', a);
    }, amount);
    await page.waitForTimeout(40);
    return page.evaluate(() => window.__snd.find(c => c[0] === 'hiss')[4]);
  };
  await page.waitForTimeout(60);
  const soft = await volume(0.1);
  await page.waitForTimeout(60);
  const hard = await volume(0.9);
  check(`${label}: amount scales the sound`, hard > soft * 2, `${soft} ${hard}`);
};

const quietWhenAway = async (page, label) => {
  await page.evaluate(() => {
    window.__snd.length = 0;
    window.__ctx.dej.cue('proof-start', 0.3);
    window.__ctx.dej.cue('bake-start', 0.5);
    window.__ctx.dej.cue('toast-on', 1);
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(250);
  const hidden = await heard(page);
  await page.waitForTimeout(600);
  check(
    `${label}: nothing sounds in a hidden tab`,
    (await heard(page)) === hidden,
    `${hidden} ${await heard(page)}`,
  );
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });

  await page.evaluate(() => {
    window.__ctx.dej.cue('proof-start', 0.3);
    window.__ctx.dej.cue('bake-start', 0.5);
  });
  await page.waitForTimeout(250);
  await page.click('.chip[data-value="1"]');
  await page.click('#naeste');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'haevning');
  await page.waitForTimeout(450);
  const left = await heard(page);
  await page.waitForTimeout(700);
  const stepSounds = await page.evaluate(
    () => window.__snd.filter(c => c[0] === 'hiss' && c[2] > 2500).length,
  );
  check(
    `${label}: nothing keeps sounding after a step is left`,
    (await heard(page)) - left <= 1,
    `${left} ${await heard(page)} ${stepSounds}`,
  );
  await page.evaluate(() => {
    window.__snd.length = 0;
  });
  await page.click('#naeste');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'ovn');
  await page.waitForTimeout(120);
  check(`${label}: a step change has its own cue`, (await heard(page)) > 0);
};

const offAgain = async (page, label, keys) => {
  await page.locator('#lyd').click();
  await page.waitForFunction(
    () => document.querySelector('#lyd').getAttribute('aria-pressed') === 'false',
  );
  await page.evaluate(() => {
    window.__snd.length = 0;
    window.__ctx.ovn.cue('dough-drop', 1);
  });
  await page.waitForTimeout(150);
  check(`${label}: sound button off again`, (await heard(page)) === 0);
  check(
    `${label}: on and off leave the site's sound setting alone`,
    (await page.evaluate(() => Object.keys(localStorage).sort().join())) === keys,
    keys,
  );
};

const soundSuite = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, { device: contextOptions });
  await stubGestures(context);
  await ready(page, BASE);
  await answer(page, 'start');
  await page.waitForFunction(() => window.__ctx?.dej);
  await page.evaluate(ARM);
  await theButton(page, label);
  const keys = await page.evaluate(() => Object.keys(localStorage).sort().join());
  await everyCue(page, label);
  await loopsAndLevels(page, label);
  await quietWhenAway(page, label);
  await offAgain(page, label, keys);
  await quiet(page, label);
  await context.close();
};

await onBothScreens(async (browser, label, device) => {
  await soundSuite(browser, label, device);
});
finish();
