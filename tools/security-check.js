import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, devices, webkit } from '../tests/support/browsers.mjs';
import { closePanel, isVisible, playGames, wait } from './security-check-games.js';

const ADDRESS = process.argv[2] || 'https://ostmedbolle.dk/';
const LOCAL = ADDRESS.startsWith('http://127');
const SITE = path.join(import.meta.dirname, '..', 'site');
const MAP_STUB_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
const BROWSERS = [
  ['chromium', chromium, { viewport: { width: 1280, height: 800 } }],
  ['webkit-iphone', webkit, devices['iPhone 14']],
];

const sha = body => `'sha256-${crypto.createHash('sha256').update(body).digest('base64')}'`;

const siteHeaders = () => {
  const htaccess = fs.readFileSync(path.join(SITE, '.htaccess'), 'utf8');
  const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
  const hashes = pattern => [...html.matchAll(pattern)].map(m => sha(m[1])).join(' ');
  const scripts = hashes(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi);
  const styles = hashes(/<style[^>]*>([\s\S]*?)<\/style>/gi);
  const headers = {};
  for (const m of htaccess.matchAll(/Header always set (\S+) "([^"]*)"/g))
    if (!headers[m[1]])
      headers[m[1]] = m[2]
        .replace('SCRIPT_HASHES', scripts)
        .replace('STYLE_HASHES', styles)
        .replace('; upgrade-insecure-requests', '');
  delete headers['Strict-Transport-Security'];
  return headers;
};

const HEADERS = siteHeaders();

const recordViolations = context =>
  context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(
        `${e.violatedDirective} ${e.blockedURI} ${e.sourceFile || ''}:${e.lineNumber || ''}`,
      ),
    );
  });

/** A local server sends no headers of its own, and the map is left out. */
const serveAsLive = async context => {
  await context.route('**/*', async route => {
    let response;
    try {
      response = await route.fetch();
    } catch {
      return route.abort();
    }
    route.fulfill({ response, headers: { ...response.headers(), ...HEADERS } });
  });
  await context.route(/\/kort\/$/, route =>
    route.fulfill({
      status: 200,
      headers: MAP_STUB_HEADERS,
      body: '<!doctype html><title>Bollekortet</title>',
    }),
  );
};

const collectErrors = (page, errors) => {
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => {
    if (
      /security policy|refused|blocked|trusted|TrustedHTML|TrustedScript/i.test(m.text()) ||
      m.type() === 'error'
    )
      errors.push('console ' + m.text().slice(0, 160));
  });
};

const visitOf = (page, id, out, errors) => ({
  page,
  id,
  local: LOCAL,
  log: line => out.push(`${id} ${line}`),
  check: (ok, label) => {
    if (!ok) errors.push('check failed: ' + label);
  },
  violations: async tag => {
    const found = await page.evaluate(() => window.__csp.splice(0));
    if (found.length) errors.push(`${tag}: ${found.join(' | ')}`);
  },
});

const arrive = async ({ page, log, check, violations }) => {
  await page.goto(ADDRESS, { referer: ADDRESS + 'pitch/' });
  await wait(1200);
  const skipped = await page.evaluate(() => document.querySelector('.space').hidden);
  const referred = await page.evaluate(() => document.referrer !== '');
  log(
    `intro skipped from deck: ${skipped}, referrer kept: ${referred}, coi=${await page.evaluate(() => self.crossOriginIsolated)}`,
  );
  check(skipped || !referred, 'intro skipped');
  await page.waitForFunction(() => document.querySelector('.space').hidden, null, {
    timeout: 45000,
  });
  await violations('intro');
  check(
    await page.evaluate(
      () =>
        document.documentElement.classList.contains('no-space') ||
        localStorage.getItem('bmo-rum') !== null,
    ),
    'no-space inline script',
  );
  const apiStatus = await page.evaluate(() =>
    fetch('api/score.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start', game: 'fang' }),
    }).then(r => r.status),
  );
  log(`api start: ${apiStatus}`);
  check(apiStatus === 200, 'api start');
};

const walkWelcome = async ({ page, log, violations }) => {
  if (!(await page.evaluate(() => document.documentElement.classList.contains('velkomst')))) return;
  await page.waitForFunction(() => !document.documentElement.classList.contains('in-space'), null, {
    timeout: 45000,
  });
  await page.click('.velkomst-vink');
  await page.click('.dialogue [data-valg="nej"]');
  await page.waitForFunction(() => !document.documentElement.classList.contains('velkomst'), null, {
    timeout: 45000,
  });
  await page.getByRole('button', { name: 'Se byen' }).click();
  await wait(2500);
  log('welcome walked: gate, question, town, herald');
  await violations('welcome');
};

const dismissPopups = async page => {
  await page.addLocatorHandler(page.locator('.samtykke-kort'), () =>
    page.click('.samtykke-valg[data-valg="nej"]'),
  );
  await page.addLocatorHandler(page.locator('.dialogue'), async () => {
    const no = page.locator('.dialogue [data-valg="nej"]');
    if (await no.count()) await no.click();
    else await page.keyboard.press('Escape');
  });
  await page.addLocatorHandler(page.locator('#nyhed'), () => page.click('#nyhed .shut'));
};

const playSong = async ({ page, log, check, violations }) => {
  await page.click('main .song');
  await page.waitForSelector('#sange[open]');
  await wait(1000);
  await page.click('.track >> nth=0');
  await wait(1800);
  const playing = await page.$eval('.track >> nth=0', e => e.getAttribute('aria-pressed'));
  log(`song playing: ${playing}`);
  check(playing === 'true', 'song playing');
  if (await page.$eval('#sange', panel => panel.classList.contains('paa-sang'))) {
    await page.click('#sang .naeste');
    await wait(800);
    await page.click('#sang .pp');
    await page.click('#sange .tilbage');
    await page.waitForFunction(
      () => !document.querySelector('#sange').classList.contains('paa-sang'),
    );
    log('song view: next, pause, back to the list');
  } else await page.click('.track >> nth=0');
  await closePanel(page, '#sange', 'main .song');
  await wait(800);
  await violations('front+songs');
};

const clickLogo = async ({ page, violations }) => {
  for (let i = 0; i < 3; i++) {
    await page.click('.logo');
    await wait(200);
  }
  await wait(600);
  await violations('logo');
};

const openPrivacy = async ({ page, log, violations }) => {
  await page.click('.pol');
  await page.waitForSelector('#privat:not([hidden])');
  await wait(1800);
  await page.click('.pirat-ind');
  await wait(1500);
  const pirate = await isVisible(page, '.pirat');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pirat', { state: 'hidden', timeout: 8000 });
  if (await isVisible(page, '#privat')) await page.click('.retur');
  await page.waitForSelector('#privat', { state: 'hidden' });
  await wait(1800);
  log(`privacy and pirate video: opened=${pirate}`);
  await violations('privacy');
};

const leaveTheTab = async ({ page, log, check }) => {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const awayTitle = await page.title();
  const sadIcon = await page.$eval('link[rel="icon"]', e => e.href.slice(0, 15));
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  log(`tab title away: ${JSON.stringify(awayTitle)} icon=${sadIcon}`);
  check(awayTitle.startsWith('Kom tilbage') && sadIcon.startsWith('data:image/png'), 'tab title');
};

const openMap = async ({ page, log, check, violations }) => {
  await page.click('a[href="kort/"]');
  await page.waitForSelector('.kortlag.vis', { timeout: 15000 });
  await wait(1500);
  const mapPath = await page.evaluate(() => location.pathname);
  await page.evaluate(() => history.back());
  await page.waitForFunction(
    () => !document.querySelector('.kortlag').classList.contains('vis'),
    null,
    { timeout: 15000 },
  );
  await wait(2500);
  log(`map layer opened at ${mapPath} and closed`);
  check(mapPath === '/kort/', 'map path');
  await violations('map');
};

const switchMood = async ({ page, log, check, violations }) => {
  await page.click('.mode:not(.pol)');
  await wait(4000);
  const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  log(`dark mode on: ${dark}`);
  check(dark, 'dark mode');
  await violations('dark mode');

  await page.keyboard.type('bmo');
  await wait(1500);
  const disco = await page.evaluate(() => document.documentElement.classList.contains('disco'));
  log(`disco on: ${disco}`);
  check(disco, 'disco');
  await violations('disco');
};

const runBrowser = async (id, engine, device, out, errors) => {
  const browser = await engine.launch();
  const context = await browser.newContext(device);
  await recordViolations(context);
  if (LOCAL) await serveAsLive(context);
  const page = await context.newPage();
  collectErrors(page, errors);
  const visit = visitOf(page, id, out, errors);

  await arrive(visit);
  await walkWelcome(visit);
  await dismissPopups(page);
  await playSong(visit);
  await playGames(visit);
  await clickLogo(visit);
  await openPrivacy(visit);
  await leaveTheTab(visit);
  await openMap(visit);
  await switchMood(visit);

  await browser.close();
};

const main = async () => {
  const out = [];
  let failed = false;
  for (const [id, engine, device] of BROWSERS) {
    const errors = [];
    await runBrowser(id, engine, device, out, errors);
    out.push(
      `${id}: ${errors.length ? 'FAIL\n  ' + errors.join('\n  ') : 'no CSP violations, no page errors'}`,
    );
    if (errors.length) failed = true;
  }
  console.log(out.join('\n'));
  if (failed) process.exit(1);
};

try {
  await main();
} catch (error) {
  console.error('FAILED', error.message.split('\n')[0]);
  process.exit(1);
}
