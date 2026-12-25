import crypto from 'node:crypto';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'natbyg3');
const policyFor = html => {
  const hashes = tag =>
    [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))]
      .map(match => `'sha256-${crypto.createHash('sha256').update(match[1]).digest('base64')}'`)
      .join(' ');
  return POLICY.replace("script-src 'self'", `script-src 'self' ${hashes('script')}`).replace(
    "style-src 'self'",
    `style-src 'self' ${hashes('style')}`,
  );
};
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const IGNORE =
  /status of 404|Refused to apply a stylesheet|Loading was canceled|ViewTransition opt-in disabled|Transition was skipped/;

const open = async (browser, options, now) => {
  const context = await browser.newContext(options);
  await context.addInitScript(
    tid => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
      );
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem(
        'bmo-samtykke',
        JSON.stringify({ v: 1, valg: 'nej', tid: tid || Date.now() }),
      );
      sessionStorage.setItem('bmo-nyhed-vist', '1');
    },
    now ? now.getTime() : 0,
  );
  await context.route(/\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    if (new URL(route.request().url()).pathname.replace(/index\.html$/, '') !== '/')
      return route.fallback();
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        'content-security-policy': policyFor(await response.text()),
      },
    });
  });
  const page = await context.newPage();
  if (now) await page.clock.setFixedTime(now);
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  return { context, page, errors };
};

const load = async page => {
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await page.waitForTimeout(1200);
};
const clean = async (label, page, errors) => {
  const csp = await page.evaluate(() => window.__csp);
  check(label + ': no violations', csp.length === 0, csp.join(' | '));
  check(label + ': no errors', errors.length === 0, errors.join(' | '));
};

(async () => {
  for (const [label, engine, options] of [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
    ['webkit iPhone', webkit, devices['iPhone 13']],
  ]) {
    const browser = await engine.launch();
    const day = await open(browser, options, new Date('2026-12-12T10:00:00+01:00'));
    const { page } = day;
    await load(page);
    const shape = await page.evaluate(() => ({
      town: document.querySelectorAll('section.gade#univers').length,
      oldHint: document.querySelectorAll('a.ned').length,
      inMain: !!document.querySelector('main > section.gade'),
      snapTop: document.querySelectorAll('.snap-top').length,
      snap: document.documentElement.classList.contains('snap'),
    }));
    check(
      label + ' one town inside the stage',
      shape.town === 1 && shape.inMain,
      JSON.stringify(shape),
    );
    check(
      label + ' the old hint and the page glide are gone',
      !shape.oldHint && !shape.snapTop && !shape.snap,
      JSON.stringify(shape),
    );
    for (const key of ['PageDown', 'ArrowDown', 'End', ' ']) {
      await page.keyboard.press(key === ' ' ? 'Space' : key);
      await page.waitForTimeout(300);
    }
    if (!label.includes('iPhone')) {
      await page.mouse.move(700, 400);
      await page.mouse.wheel(0, 600);
    }
    await page.waitForTimeout(600);
    check(label + ' the page never scrolls down', (await page.evaluate(() => scrollY)) === 0);
    check(
      label + ' no door sticker 12 Dec',
      (await page.locator('.laage').count()) === 0,
      (await page.locator('.laage').allTextContents()).join(),
    );
    await clean(label + ' day', page, day.errors);
    await day.context.close();

    const late = await open(browser, options, new Date('2026-12-30T10:00:00+01:00'));
    await load(late.page);
    check(label + ' no door sticker 30 Dec', (await late.page.locator('.laage').count()) === 0);
    await late.context.close();

    const early = await open(browser, options, new Date('2026-11-05T10:00:00+01:00'));
    await load(early.page);
    check(label + ' no door sticker 5 Nov', (await early.page.locator('.laage').count()) === 0);
    await early.context.close();

    const policy = await open(browser, options, new Date('2026-12-12T10:00:00+01:00'));
    await load(policy.page);
    await policy.page.evaluate(() => document.querySelector('.mini .pol').click());
    await policy.page.waitForSelector('#privat:not([hidden])');
    await policy.page.waitForTimeout(2200);
    await policy.page.evaluate(() => {
      document.querySelector('#privat').scrollTop = 1500;
    });
    await policy.page.waitForTimeout(400);
    const readable = await policy.page.evaluate(() => ({
      privat: +getComputedStyle(document.querySelector('#privat')).opacity,
      town: getComputedStyle(document.querySelector('.gade')).visibility,
      scrolled: document.querySelector('#privat').scrollTop,
      page: scrollY,
      stepped: getComputedStyle(document.querySelector('main')).scale,
    }));
    check(
      label + ' policy: the town steps back and the text scrolls in the sheet',
      readable.privat === 1 &&
        readable.town === 'visible' &&
        readable.scrolled > 100 &&
        readable.page === 0 &&
        Math.abs(parseFloat(readable.stepped) - 0.96) < 0.01,
      JSON.stringify(readable),
    );
    await policy.page.locator('.privat .retur').click();
    await policy.page.waitForTimeout(2500);
    const back = await policy.page.evaluate(() => ({
      y: scrollY,
      town: getComputedStyle(document.querySelector('.gade')).visibility,
      height: document.documentElement.scrollHeight,
      vh: innerHeight,
    }));
    check(
      label + ' policy closed: back in the town, one screen',
      back.y === 0 && back.town === 'visible' && back.height <= back.vh + 1,
      JSON.stringify(back),
    );
    await clean(label + ' policy', policy.page, policy.errors);
    await policy.context.close();

    const layer = await open(browser, options, new Date('2026-12-12T10:00:00+01:00'));
    await load(layer.page);
    await layer.page.locator('.kortknap').click();
    await layer.page
      .waitForFunction(() => document.documentElement.classList.contains('kort'), null, {
        timeout: 10000,
      })
      .catch(() => {});
    await layer.page.waitForTimeout(2500);
    const reached = [];
    for (let i = 0; i < 14; i++) {
      await layer.page.keyboard.press('Tab');
      reached.push(await layer.page.evaluate(() => !!document.activeElement?.closest('.gade')));
    }
    check(
      label + ' map layer: the town is inert, Tab never lands in it',
      (await layer.page.evaluate(() => document.querySelector('main').inert)) &&
        !reached.some(Boolean),
      reached.join(),
    );
    await layer.context.close();

    const calm = await open(
      browser,
      { ...options, reducedMotion: 'reduce' },
      new Date('2026-12-12T10:00:00+01:00'),
    );
    await load(calm.page);
    check(
      label + ' reduced motion: the town stands',
      (await calm.page.locator('.gade .taendt').count()) === 1,
    );
    await clean(label + ' reduced', calm.page, calm.errors);
    await calm.context.close();
    await browser.close();
  }
  console.log(`univers_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
