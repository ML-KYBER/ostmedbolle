import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8919').replace(/\/$/, '');
let ok = 0;
let fail = 0;
const check = (name, passed, info) => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info));
  }
};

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

const run = async (type, options, tag) => {
  const browser = await type.launch();
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(fake);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  await page.goto(`${BASE}/nf`);
  await page.evaluate(async () => {
    const { sound } = await import('/assets/js/core/sound.js');
    window.__sound = sound;
    const button = document.createElement('button');
    button.id = 'tap';
    button.textContent = 'tap';
    button.style.cssText = 'position:fixed;left:10px;top:10px;width:120px;height:60px';
    button.addEventListener('click', () => sound.init());
    document.body.append(button);
  });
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
  const box = await page.evaluate(() => {
    const r = document.querySelector('#tap').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  });
  if (options.hasTouch) await page.touchscreen.tap(...box);
  else await page.mouse.click(...box);
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => ({
    live: window.__sound.live,
    resumes: window.__resumes,
  }));
  check(`${tag} a tap after a stuck resume makes the sound live`, after.live, after);
  const calls = after.resumes;
  await page.evaluate(() => {
    window.__sound.init();
  });
  check(
    `${tag} no more resume calls once it runs`,
    (await page.evaluate(() => window.__resumes)) === calls,
  );
  check(`${tag} no page errors`, errors.length === 0, errors);
  await context.close();
  await browser.close();
};

const deaf = async (type, options, tag) => {
  const browser = await type.launch();
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(() => {
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    Object.defineProperty(BaseAudioContext.prototype, 'sampleRate', { get: () => 0 });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  await page.goto(`${BASE}/`);
  const town = await page.waitForSelector('.gade.spil', { timeout: 15000 }).then(
    () => true,
    () => false,
  );
  check(`${tag} the town starts when the sound device does not answer`, town, errors);
  check(`${tag} no page errors without a sound device`, errors.length === 0, errors);
  await browser.close();
};

(async () => {
  await run(chromium, { viewport: { width: 1440, height: 900 } }, 'computer');
  await run(webkit, devices['iPhone 13'], 'iphone');
  await deaf(chromium, { viewport: { width: 1440, height: 900 } }, 'computer');
  await deaf(webkit, devices['iPhone 13'], 'iphone');
  console.log(`sound_resume: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
