import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();

const { check, finish } = createSuite();

// A sound card that only wakes inside a real tap, as on a phone.
const fake = () => {
  window.__resumes = 0;
  window.__gesture = false;
  addEventListener(
    'pointerdown',
    event => {
      if (!event.isTrusted) return;
      window.__gesture = true;
      setTimeout(() => (window.__gesture = false), 50);
    },
    true,
  );
  class FakeContext {
    constructor() {
      this.state = 'suspended';
      this.sampleRate = 8000;
      this.currentTime = 0;
      this.destination = {};
    }
    createGain() {
      return {
        gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
    createBuffer(channels, length) {
      return { getChannelData: () => new Float32Array(length) };
    }
    resume() {
      window.__resumes++;
      if (!window.__gesture) return new Promise(() => {});
      this.state = 'running';
      return Promise.resolve();
    }
  }
  window.AudioContext = FakeContext;
  window.webkitAudioContext = FakeContext;
};

/** A visitor whose browser keeps no worker, with `script` run before the page's own. */
const openWith = async (type, options, script) => {
  const browser = await type.launch();
  const visit = await openVisitor(browser, BASE, {
    device: { ...options, serviceWorkers: 'block' },
  });
  await visit.context.addInitScript(script);
  // The page for unknown addresses answers 404, which is its job.
  const errors = () => visit.troubles.filter(text => !/status of 404|^404 /.test(text));
  return { ...visit, errors, close: () => browser.close() };
};

const soundButton = async () => {
  const { sound } = await import('/assets/js/core/sound.js');
  window.__sound = sound;
  const button = document.createElement('button');
  button.id = 'tap';
  button.textContent = 'tap';
  button.style.cssText = 'position:fixed;left:10px;top:10px;width:120px;height:60px';
  button.addEventListener('click', () => sound.init());
  document.body.append(button);
};

const beforeATap = async (page, tag) => {
  check(`${tag} silent before any tap`, !(await page.evaluate(() => window.__sound.live)));
  await page.evaluate(() => {
    window.__first = window.__sound.init();
    window.__second = window.__sound.init();
  });
  const outside = await page.evaluate(() => ({
    resumes: window.__resumes,
    live: window.__sound.live,
    same: window.__first === window.__second,
  }));
  check(
    `${tag} each init outside a tap asks the context to resume`,
    outside.resumes === 2,
    outside,
  );
  check(`${tag} still silent after init outside a tap`, !outside.live, outside);
  check(`${tag} the stuck promises are not shared`, !outside.same, outside);
};

const tapTheButton = async (page, touch) => {
  const box = await page.evaluate(() => {
    const r = document.querySelector('#tap').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  });
  if (touch) await page.touchscreen.tap(...box);
  else await page.mouse.click(...box);
  await page.waitForTimeout(200);
};

const wakesOnATap = async (type, options, tag) => {
  const { page, errors, close } = await openWith(type, options, fake);
  await page.goto(`${BASE}/nf`);
  await page.evaluate(soundButton);
  await beforeATap(page, tag);
  await tapTheButton(page, options.hasTouch);
  const after = await page.evaluate(() => ({
    live: window.__sound.live,
    resumes: window.__resumes,
  }));
  check(`${tag} a tap after a stuck resume makes the sound live`, after.live, after);
  await page.evaluate(() => {
    window.__sound.init();
  });
  check(
    `${tag} no more resume calls once it runs`,
    (await page.evaluate(() => window.__resumes)) === after.resumes,
  );
  check(`${tag} no page errors`, errors().length === 0, errors());
  await close();
};

const noSoundDevice = () =>
  Object.defineProperty(BaseAudioContext.prototype, 'sampleRate', { get: () => 0 });

const startsWithoutSound = async (type, options, tag) => {
  const { page, errors, close } = await openWith(type, options, noSoundDevice);
  await page.goto(`${BASE}/`);
  const town = await page.waitForSelector('.gade.spil', { timeout: 15000 }).then(
    () => true,
    () => false,
  );
  check(`${tag} the town starts when the sound device does not answer`, town, errors());
  check(`${tag} no page errors without a sound device`, errors().length === 0, errors());
  await close();
};

const COMPUTER = { viewport: { width: 1440, height: 900 } };
await wakesOnATap(chromium, COMPUTER, 'computer');
await wakesOnATap(webkit, devices['iPhone 13'], 'iphone');
await startsWithoutSound(chromium, COMPUTER, 'computer');
await startsWithoutSound(webkit, devices['iPhone 13'], 'iphone');
finish();
