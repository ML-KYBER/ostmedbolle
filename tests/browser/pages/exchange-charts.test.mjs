import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'natbyg');
const SHEETS = [
  '/assets/css/core/fonts.css',
  '/assets/css/core/day.css',
  '/assets/css/core/night.css',
  '/assets/css/core/reset.css',
  '/assets/css/pages/section-page.css',
  '/boersen/css/charts.css',
];
const LINKS = SHEETS.map(sheet => `<link rel="stylesheet" href="${sheet}">`).join('');
const SHELL = `<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${LINKS}</head><body><main class="vis"><h2>Kurver</h2></main></body></html>`;

const { check, finish } = createSuite();

const run = async (browserType, options, label, shot) => {
  const browser = await browserType.launch();
  const context = await browser.newContext(options);
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  await context.route(/\/indeks\/$/, async route =>
    route.fulfill({ response: await route.fetch(), body: SHELL }),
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

await run(chromium, { viewport: { width: 1440, height: 900 } }, 'chromium', 'desk');
await run(webkit, { ...devices['iPhone 14'] }, 'webkit', 'iphone');
finish();
