const { chromium, webkit, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const URL = process.argv[2] || 'https://ostmedbolle.dk/';
const LOCAL = URL.startsWith('http://127');
const htaccess = fs.readFileSync(path.join(__dirname, '..', 'site/.htaccess'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'site/index.html'), 'utf8');
const sha = body => `'sha256-${crypto.createHash('sha256').update(body).digest('base64')}'`;
const scriptHashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
  .map(m => sha(m[1]))
  .join(' ');
const styleHashes = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)]
  .map(m => sha(m[1]))
  .join(' ');
const HEADERS = {};
for (const m of htaccess.matchAll(/Header always set (\S+) "([^"]*)"/g))
  if (!HEADERS[m[1]])
    HEADERS[m[1]] = m[2]
      .replace('SCRIPT_HASHES', scriptHashes)
      .replace('STYLE_HASHES', styleHashes)
      .replace('; upgrade-insecure-requests', '');
delete HEADERS['Strict-Transport-Security'];
const MAP_STUB_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const isVisible = (page, selector) => page.locator(selector).first().isVisible();

async function runBrowser(id, engine, device, out, errors) {
  const browser = await engine.launch();
  const context = await browser.newContext(device);
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(
        `${e.violatedDirective} ${e.blockedURI} ${e.sourceFile || ''}:${e.lineNumber || ''}`,
      ),
    );
  });
  if (LOCAL) {
    await context.route('**/*', async route => {
      let response;
      try {
        response = await route.fetch();
      } catch (e) {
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
  }
  const page = await context.newPage();
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => {
    if (
      /security policy|refused|blocked|trusted|TrustedHTML|TrustedScript/i.test(m.text()) ||
      m.type() === 'error'
    )
      errors.push('console ' + m.text().slice(0, 160));
  });
  const log = line => out.push(`${id} ${line}`);
  const check = (ok, label) => {
    if (!ok) errors.push('check failed: ' + label);
  };
  const violations = async tag => {
    const found = await page.evaluate(() => window.__csp.splice(0));
    if (found.length) errors.push(`${tag}: ${found.join(' | ')}`);
  };
  const closePanel = async (panel, button) =>
    page.click((await isVisible(page, `${panel} .shut`)) ? `${panel} .shut` : button);
  const hold = async (key, ms) => {
    await page.keyboard.down(key);
    await wait(ms);
    await page.keyboard.up(key);
  };

  await page.goto(URL, { referer: URL + 'pitch/' });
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

  if (await page.evaluate(() => document.documentElement.classList.contains('velkomst'))) {
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('in-space'),
      null,
      { timeout: 45000 },
    );
    await page.click('.velkomst-vink');
    await page.click('.dialogue [data-valg="nej"]');
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('velkomst'),
      null,
      { timeout: 45000 },
    );
    await page.getByRole('button', { name: 'Se byen' }).click();
    await wait(2500);
    log('welcome walked: gate, question, town, herald');
    await violations('welcome');
  }
  await page.addLocatorHandler(page.locator('.samtykke-kort'), () =>
    page.click('.samtykke-valg[data-valg="nej"]'),
  );
  await page.addLocatorHandler(page.locator('.dialogue'), async () => {
    const no = page.locator('.dialogue [data-valg="nej"]');
    if (await no.count()) await no.click();
    else await page.keyboard.press('Escape');
  });
  await page.addLocatorHandler(page.locator('#nyhed'), () => page.click('#nyhed .shut'));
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
  await closePanel('#sange', 'main .song');
  await wait(800);
  await violations('front+songs');

  const inputs = {
    fang: async () => {
      await hold('ArrowLeft', 300);
      await hold('ArrowRight', 300);
    },
    slange: async () => {
      await page.keyboard.press('ArrowUp');
      await wait(300);
      await page.keyboard.press('ArrowLeft');
    },
    ost: async () => {
      for (let i = 0; i < 25 && !(await isVisible(page, '.over')); i++) {
        await page.keyboard.press(' ');
        await wait(200);
      }
    },
    vende: async () => {
      await page.click('.vk >> nth=0');
      await wait(250);
      await page.click('.vk >> nth=1');
    },
    brud: async () => {
      await page.keyboard.press(' ');
      await hold('ArrowLeft', 300);
    },
  };
  for (const game of Object.keys(inputs)) {
    if (!(await page.$('#spil[open]'))) {
      await page.click('main .play');
      await page.waitForSelector('#spil[open]');
      await wait(1000);
    }
    await page.click(`.gm[data-spil="${game}"]`);
    await page.waitForFunction(() => document.documentElement.classList.contains('playing'));
    await wait(900);
    await inputs[game]();
    await wait(500);
    await violations(game);
    const hint = await page.evaluate(() => document.querySelector('.hint').innerHTML.slice(0, 40));
    const memory = await page.evaluate(() => {
      const grid = document.querySelector('.vs');
      return grid
        ? `${getComputedStyle(grid).display} cards=${document.querySelectorAll('.vk svg, .vk img').length}`
        : '-';
    });
    log(
      `${game}: hint=${JSON.stringify(hint)} vs=${memory} score=${await page.textContent('.score')}`,
    );
    if (game === 'ost') {
      await page.waitForSelector('.over:not([hidden])', { timeout: 5000 });
      const result = await page.textContent('.res');
      if (LOCAL && (await isVisible(page, '.save'))) {
        await page.fill('.nm', id.slice(0, 6));
        await page.click('.save button');
        await page.waitForSelector('.saved:not([hidden])', { timeout: 10000 });
      }
      const saved = (await isVisible(page, '.saved')) ? await page.textContent('.saved') : '-';
      const rows = await page.$$eval('.board ol li', items => items.length);
      log(`score dialog: ${result}, saved=${JSON.stringify(saved)}, board rows=${rows}`);
      if (LOCAL) check(saved.startsWith('Gemt'), 'score saved');
      await violations('score dialog');
    }
    if (await isVisible(page, '.over')) {
      await page.click('.back');
      await page.waitForSelector('#spil[open]');
      continue;
    }
    await page.click('.hud .x');
    await page.waitForSelector('.pause:not([hidden])');
    await page.click('.quit');
    await page.waitForSelector('#spil[open]');
  }
  await closePanel('#spil', 'main .play');
  await wait(800);

  for (let i = 0; i < 3; i++) {
    await page.click('.logo');
    await wait(200);
  }
  await wait(600);
  await violations('logo');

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

  await page.click('a[href="kort/"]');
  await page.waitForSelector('.kortlag.vis', { timeout: 15000 });
  await wait(1500);
  const mapPath = await page.evaluate(() => location.pathname);
  await page.evaluate(() => history.back());
  await page.waitForFunction(
    () => !document.querySelector('.kortlag').classList.contains('vis'),
    null,
    {
      timeout: 15000,
    },
  );
  await wait(2500);
  log(`map layer opened at ${mapPath} and closed`);
  check(mapPath === '/kort/', 'map path');
  await violations('map');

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

  await browser.close();
}

(async () => {
  const out = [];
  let failed = false;
  for (const [id, engine, device] of [
    ['chromium', chromium, { viewport: { width: 1280, height: 800 } }],
    ['webkit-iphone', webkit, devices['iPhone 14']],
  ]) {
    const errors = [];
    await runBrowser(id, engine, device, out, errors);
    out.push(
      `${id}: ${errors.length ? 'FAIL\n  ' + errors.join('\n  ') : 'no CSP violations, no page errors'}`,
    );
    if (errors.length) failed = true;
  }
  console.log(out.join('\n'));
  if (failed) process.exit(1);
})().catch(e => {
  console.error('FAILED', e.message.split('\n')[0]);
  process.exit(1);
});
