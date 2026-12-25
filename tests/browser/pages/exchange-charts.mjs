import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8795').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'natbyg');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const SHELL = `<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/indeks/indeks.css"><link rel="stylesheet" href="/boersen/charts.css"></head><body><main style="max-width:60rem;margin:0 auto"><h2>Kurver</h2></main></body></html>`;
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};

const run = async (browserType, options, label, shot) => {
  const browser = await browserType.launch();
  const context = await browser.newContext(options);
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  await context.route(/\/indeks\/(index\.html)?$/, route =>
    route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      headers: { 'content-security-policy': POLICY },
      body: SHELL.replace('<main style="max-width:60rem;margin:0 auto">', '<main class="vis">'),
    }),
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  await page.goto(`${BASE}/indeks/`);
  const info = await page.evaluate(async () => {
    const [{ renderCharts }, { buildMarket }, { cpi }, { steder }] = await Promise.all([
      import('/boersen/charts.js'),
      import('/boersen/market.js'),
      import('/boersen/cpi.js'),
      import('/kort/js/places/place-data.js'),
    ]);
    const market = buildMarket(steder);
    const section = document.createElement('section');
    section.id = 'kurver';
    section.style.maxWidth = '60rem';
    section.style.margin = '0 auto';
    document.body.append(section);
    renderCharts(section, market, cpi);
    return {
      tickers: market.tickers.length,
      periods: market.index.filter(r => r.medianPris != null).length,
      hentet: Boolean(cpi.hentet),
      panels: market.tickers.filter(t => t.series.length >= 2).length,
    };
  });
  const figs = page.locator('#kurver figure');
  check(`${label} four figures`, (await figs.count()) === 4);
  for (let i = 0; i < 4; i++) {
    const fig = figs.nth(i);
    check(`${label} fig ${i} caption`, (await fig.locator('figcaption').count()) === 1);
    check(`${label} fig ${i} table`, (await fig.locator('details table').count()) === 1);
  }
  const first = figs.nth(0);
  check(
    `${label} inflation paths`,
    (await first
      .locator('svg.kurve-flade svg path.kurve-linje, .kurve-flade path.kurve-linje')
      .count()) === (info.hentet ? 2 : 1),
  );
  check(
    `${label} inflation rows`,
    (await first.locator('details tbody tr').count()) === info.periods,
  );
  check(
    `${label} scatter circles`,
    (await figs.nth(1).locator('circle.bolle').count()) === info.tickers,
  );
  check(
    `${label} panels`,
    (await figs.nth(3).locator('.kurve-panel').count()) === Math.min(16, info.panels),
  );
  const circle = figs.nth(1).locator('circle.bolle').nth(3);
  await circle.scrollIntoViewIfNeeded();
  const name = await page.evaluate(
    () =>
      document.querySelectorAll('#kurver figure')[1].querySelectorAll('tbody tr')[3]?.cells[0]
        .textContent,
  );
  const hoverable = options.hasTouch ? false : true;
  if (hoverable) await circle.hover({ force: true });
  else await circle.dispatchEvent('pointerenter');
  const tip = page.locator('#kurver [role=tooltip]');
  check(`${label} tooltip visible`, await tip.isVisible());
  const tipText = (await tip.textContent()) || '';
  const hovered = await page.evaluate(
    () => document.querySelector('#kurver [role=tooltip] strong')?.textContent,
  );
  check(
    `${label} tooltip has a name`,
    tipText.length > 3 && info.tickers > 0 && Boolean(hovered),
    tipText,
  );
  const matches = await page.evaluate(
    names => names.includes(document.querySelector('#kurver [role=tooltip] strong')?.textContent),
    await page.evaluate(() =>
      [...document.querySelectorAll('#kurver figure')[1].querySelectorAll('tbody tr')].map(
        r => r.cells[0].textContent,
      ),
    ),
  );
  check(`${label} tooltip name is a place`, matches, name);
  const order = () =>
    page.locator('#kurver figure').nth(2).locator('.kurve-navn').allTextContents();
  const before = (await order()).join('|');
  await page.locator('#kurver figure').nth(2).locator('.kurve-knap').nth(1).click();
  const after = (await order()).join('|');
  check(`${label} race order changes`, before !== after, `${before} / ${after}`);
  check(
    `${label} content policy`,
    (await page.evaluate(() => window.__csp.length)) === 0,
    JSON.stringify(await page.evaluate(() => window.__csp)),
  );
  check(`${label} page errors`, errors.length === 0, errors.join(' | '));
  await page.locator('#kurver figure').nth(2).locator('.kurve-knap').nth(0).click();
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.querySelector('[role=tooltip]').hidden = true));
  await page.screenshot({ path: path.join(SHOTS, `kurver-${shot}.png`), fullPage: true });
  if (shot === 'iphone') {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, 'kurver-320.png'), fullPage: true });
  }
  await browser.close();
};

(async () => {
  await run(chromium, { viewport: { width: 1440, height: 900 } }, 'chromium', 'desk');
  await run(webkit, { ...devices['iPhone 14'] }, 'webkit', 'iphone');
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
