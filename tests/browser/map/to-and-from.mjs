import crypto from 'node:crypto';
import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/$/, '');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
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
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const CARDS = [
  ['kort/#sol', '#solside[aria-pressed="true"]'],
  ['kort/#gaet-bollen', '#sted .gaet'],
  ['kort/#smagsprofil', '#sted .smag'],
];

const open = async (browser, options, { dark = false, reduced = false } = {}) => {
  const context = await browser.newContext({
    ...options,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(dark => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    if (dark) localStorage.setItem('bmo-mode', 'dark');
  }, dark);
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
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  return { context, page, errors };
};

const frameOf = page => page.frameLocator('.kortlag iframe');

const cards = async (browser, label, options, phone) => {
  for (const [href, selector] of CARDS) {
    const { context, page, errors } = await open(browser, options);
    await page.goto(`${BASE}/`);
    await page.waitForSelector('.gade .uk');
    await page.waitForTimeout(1500);
    await page.waitForTimeout(1500);
    const card = page.locator(`.univers-kort a[href="${href}"]`);
    await card.click();
    await page.waitForTimeout(500);
    const during = await page.evaluate(() => ({
      plane: !!document.querySelector('.dyk .fly'),
      address: location.pathname + location.hash,
    }));
    check(`${label} ${href}: the plane flies`, during.plane, JSON.stringify(during));
    check(`${label} ${href}: address`, during.address === '/' + href, during.address);
    await page.waitForSelector('.kortlag.vis', { timeout: 15000 });
    let opened = true;
    await frameOf(page)
      .locator(selector)
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => (opened = false));
    check(`${label} ${href}: the feature opens in the layer`, opened);
    check(
      `${label} ${href}: the universe is inert under the map`,
      await page.evaluate(() => document.querySelector('main').inert),
    );
    await page.waitForTimeout(2600);
    check(
      `${label} ${href}: film cleaned up after the dive`,
      (await page.locator('.dyk').count()) === 0,
    );
    await page.goBack();
    await page.waitForTimeout(600);
    check(
      `${label} ${href}: the plane flies back`,
      (await page.locator('.dyk .fly').count()) === 1,
    );
    await page.waitForFunction(
      () => !document.querySelector('.kortlag').classList.contains('vis'),
      null,
      { timeout: 15000 },
    );
    await page.waitForTimeout(2600);
    const after = await page.evaluate(() => ({
      address: location.pathname + location.hash,
      film: document.querySelectorAll('.dyk').length,
      inert: document.querySelector('main').inert,
      csp: window.__csp,
    }));
    check(
      `${label} ${href}: back on the front page`,
      after.address === '/' && after.film === 0 && !after.inert,
      JSON.stringify(after),
    );
    check(`${label} ${href}: no CSP violations`, after.csp.length === 0, after.csp.join(' | '));
    check(`${label} ${href}: no errors`, errors.length === 0, errors.join(' | '));
    await context.close();
  }
};

const home = async (browser, label, options, mode) => {
  const { context, page, errors } = await open(browser, options, mode);
  await page.goto(`${BASE}/kort/`);
  await page.waitForSelector('html.klar', { timeout: 20000 });
  await page.waitForTimeout(800);
  const navigated = page.waitForURL(`${BASE}/`, { timeout: 15000 });
  await page.locator('.hjem').click();
  if (!mode.reduced) {
    await page.waitForTimeout(250);
    const sky = await page.evaluate(() => {
      const el = document.querySelector('.portal');
      return (
        el && { colour: getComputedStyle(el).backgroundColor, dark: el.classList.contains('mork') }
      );
    });
    const want = mode.dark ? 'rgb(20, 27, 47)' : 'rgb(249, 243, 232)';
    check(
      `${label} ${mode.name}: the map lifts into the sky colour`,
      sky && sky.colour === want && sky.dark === !!mode.dark,
      JSON.stringify(sky),
    );
  }
  await navigated;
  const landing = await page.evaluate(
    () =>
      new Promise(resolve => {
        const seen = {
          fraKort: document.documentElement.classList.contains('fra-kort'),
          plane: false,
          clouds: 0,
          orange: false,
        };
        const portal = document.querySelector('.portal');
        const look = () => {
          if (document.querySelector('.dyk .fly')) seen.plane = true;
          seen.clouds = Math.max(
            seen.clouds,
            document.querySelectorAll('.dyk svg:not(.fly)').length,
          );
          const bg = getComputedStyle(portal).backgroundImage;
          if (document.documentElement.classList.contains('fra-kort') && bg && bg !== 'none')
            seen.orange = true;
        };
        const timer = setInterval(look, 50);
        setTimeout(() => {
          clearInterval(timer);
          look();
          seen.after = {
            fraKort: document.documentElement.classList.contains('fra-kort'),
            film: document.querySelectorAll('.dyk').length,
            portal: getComputedStyle(portal).display,
            mainOpacity: getComputedStyle(document.querySelector('main')).opacity,
          };
          seen.csp = window.__csp;
          resolve(seen);
        }, 4000);
      }),
  );
  if (mode.reduced) {
    check(
      `${label} ${mode.name}: no plane under reduced motion`,
      !landing.plane,
      JSON.stringify(landing),
    );
  } else {
    check(
      `${label} ${mode.name}: the landing starts covered`,
      landing.fraKort,
      JSON.stringify(landing),
    );
    check(
      `${label} ${mode.name}: the plane flies in on the front page`,
      landing.plane,
      JSON.stringify(landing),
    );
    check(
      `${label} ${mode.name}: the clouds close in on the button`,
      landing.clouds > 0,
      landing.clouds,
    );
    check(`${label} ${mode.name}: no orange portal`, !landing.orange, JSON.stringify(landing));
  }
  check(
    `${label} ${mode.name}: the front page is back and clean`,
    !landing.after.fraKort &&
      landing.after.film === 0 &&
      landing.after.portal === 'none' &&
      landing.after.mainOpacity === '1',
    JSON.stringify(landing.after),
  );
  check(
    `${label} ${mode.name}: no CSP violations`,
    landing.csp.length === 0,
    landing.csp.join(' | '),
  );
  check(`${label} ${mode.name}: no errors`, errors.length === 0, errors.join(' | '));
  await context.close();
};

(async () => {
  for (const [label, launcher, options, phone] of [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }, false],
    ['webkit iPhone', webkit, devices['iPhone 13'], true],
  ]) {
    const browser = await launcher.launch();
    await cards(browser, label, options, phone);
    for (const mode of [
      { name: 'light' },
      { name: 'dark', dark: true },
      { name: 'reduced motion', reduced: true },
    ])
      await home(browser, label, options, mode);
    await browser.close();
  }
  console.log(`kort_overgang: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
