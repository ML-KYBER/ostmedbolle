import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from '../../support/browsers.mjs';
import { SITE } from '../../support/paths.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const GL = ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];

const launch = (name = 'chromium') =>
  name === 'webkit' ? webkit.launch() : chromium.launch({ args: GL });

const open = async (browser, options = {}) => {
  const {
    size = [1440, 900],
    night = false,
    still = false,
    store = {},
    noGl = false,
    big = false,
  } = options;
  const [width, height] = size,
    phone = width < 700 || height < 500;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    hasTouch: phone,
    isMobile: phone && browser.browserType().name() === 'chromium',
    colorScheme: night ? 'dark' : 'light',
    reducedMotion: still ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(
    ([night, store, noGl, big]) => {
      window.__csp = [];
      addEventListener('securitypolicyviolation', event =>
        window.__csp.push(`${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}`),
      );
      if (noGl) {
        const real = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
          return /webgl/.test(kind) ? null : real.call(this, kind, ...rest);
        };
      }
      if (big)
        addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = big));
      if (sessionStorage.getItem('sat')) return;
      sessionStorage.setItem('sat', '1');
      localStorage.setItem('bmo-mode', night ? 'dark' : 'light');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      for (const [key, value] of Object.entries(store))
        localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    },
    [night, store, noGl, big],
  );
  const page = await context.newPage(),
    errors = [],
    foreign = [];
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(String(error.stack ?? error).slice(0, 300)));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 300));
  });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.on('request', request => {
    const url = request.url();
    if (!url.startsWith(BASE) && !url.startsWith('data:')) foreign.push(url);
  });
  await page.goto(`${BASE}/havet/`);
  await page.waitForFunction(() => window.havet);
  return { context, page, errors, foreign };
};

const clean = async (name, { page, errors, foreign }) => {
  const csp = await page.evaluate(() => window.__csp).catch(() => []);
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
    page.evaluate(
      async ([frames, until]) => {
        const v = window.havet.voyage(),
          test = new Function('v', 'o', 'at', `return (${until})`);
        v.stop();
        for (let i = 1; i <= frames; i++) {
          v.step(1 / 60);
          if (i % 10) continue;
          await 0;
          if (test(v, v.ocean, v.at)) return true;
          if (i % 120 === 0) await new Promise(resolve => setTimeout(resolve));
        }
        return Boolean(test(v, v.ocean, v.at));
      },
      [Math.round(seconds * 60), until],
    );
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

const words = () => import(pathToFileURL(path.join(SITE, 'havet/game/lines.js')).href);

export { words, BASE, check, finish, launch, open, clean, seaTools };
