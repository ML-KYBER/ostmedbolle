import { chromium, webkit } from '../../support/browsers.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';
import * as lines from '../../../site/havet/game/lines.js';

const BASE = await siteAddress();
const { check, begin, finish } = createSuite();
const launch = (name = 'chromium') => (name === 'webkit' ? webkit.launch() : chromium.launch());

const withoutWebGL = () => {
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    return /webgl/.test(kind) ? null : real.call(this, kind, ...rest);
  };
};

const largeText = size =>
  addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = size));

const open = async (browser, options = {}) => {
  const {
    size = [1440, 900],
    night = false,
    still = false,
    store = {},
    noGl = false,
    big = false,
  } = options;
  const [width, height] = size;
  const phone = width < 700 || height < 500;
  const visitor = await openVisitor(browser, BASE, {
    device: {
      viewport: { width, height },
      deviceScaleFactor: 1,
      hasTouch: phone,
      isMobile: phone && browser.browserType().name() === 'chromium',
      colorScheme: night ? 'dark' : 'light',
      reducedMotion: still ? 'reduce' : 'no-preference',
    },
    store: {
      'bmo-mode': night ? 'dark' : 'light',
      'bmo-samtykke': { v: 1, valg: 'nej', tid: Date.now() },
      ...store,
    },
    first: true,
  });
  const { context, page, troubles: errors, violations } = visitor;
  if (noGl) await context.addInitScript(withoutWebGL);
  if (big) await context.addInitScript(largeText, big);
  page.setDefaultTimeout(15000);
  const foreign = [];
  page.on('request', request => {
    const url = request.url();
    if (!url.startsWith(BASE) && !url.startsWith('data:')) foreign.push(url);
  });
  await page.goto(`${BASE}/havet/`);
  await page.waitForFunction(() => window.havet);
  return { context, page, errors, foreign, violations };
};

const clean = async (name, { errors, foreign, violations }) => {
  const csp = await violations().catch(() => []);
  check(`${name}: no console errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  check(`${name}: no other host`, foreign.length === 0, foreign.slice(0, 3).join(' '));
  check(`${name}: no CSP violation`, csp.length === 0, csp.slice(0, 3).join(' | '));
};

const seaTools = page => {
  const run = code =>
    page.evaluate(
      `(() => { const v = window.havet.voyage(), o = v.ocean, at = v.at; return (${code}); })()`,
    );
  const sim = (seconds, until = 'false') =>
    page.evaluate(`(async () => {
      const v = window.havet.voyage(), o = v.ocean, at = v.at;
      const reached = () => Boolean(${until});
      v.stop();
      for (let i = 1; i <= ${Math.round(seconds * 60)}; i++) {
        v.step(1 / 60);
        if (i % 10) continue;
        await 0;
        if (reached()) return true;
        if (i % 120 === 0) await new Promise(resolve => setTimeout(resolve));
      }
      return reached();
    })()`);
  const put = (x, z, heading = 0, speed = 0) =>
    run(`o.motion.place(${x}, ${z}, ${heading}, ${speed}), o.view.snap(at), 1`);
  const choice = id => `document.querySelector('#tilbud:not([hidden]) [data-valg="${id}"]')`;
  const offered = (id, seconds = 8) => sim(seconds, `Boolean(${choice(id)})`);
  const pick = async (id, seconds = 8) => {
    if (!(await offered(id, seconds))) return false;
    await page.evaluate(`${choice(id)}.click()`);
    return true;
  };
  const dock = id =>
    run(`(() => { const d = v.places.get('${id}').dock;
    o.motion.place(d.x, d.z, d.heading, 0); o.view.snap(at); return 1; })()`);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('bmo-hav')));
  const bank = () => page.evaluate(() => Number(localStorage.getItem('bmo-ostebank') ?? 0));
  const prompt = () =>
    page.evaluate(() => {
      const box = document.querySelector('#tilbud');
      return box.hidden ? '' : box.textContent;
    });
  const line = () => page.evaluate(() => document.querySelector('#maal-tekst').textContent);
  const cast = async () => {
    await page.evaluate(() => window.havet.load().then(() => 1));
    await page.evaluate(() => void window.havet.setSail());
    await page.waitForSelector('body[data-sted="hav"]', { timeout: 30000 });
  };
  return { run, sim, put, offered, pick, dock, saved, bank, prompt, line, cast };
};

export { lines, BASE, begin, check, finish, launch, open, clean, seaTools };
