const { chromium, webkit, devices } = require('playwright');
const path = require('path');
const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/$/, '');
const SHOTS = path.join(__dirname, '..', 'previews', 'natbyg');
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

const open = async (browser, options, date, reduced) => {
  const context = await browser.newContext({
    ...options,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  });
  await context.route(/\/jul\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': POLICY },
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  page.on('response', r => {
    if (r.status() >= 400 && !r.url().includes('/api/')) errors.push(r.status() + ' ' + r.url());
  });
  await page.clock.setFixedTime(new Date(date));
  await page.goto(`${BASE}/jul/`);
  await page.waitForSelector('.dor', { timeout: 20000 });
  await page.waitForTimeout(400);
  return { context, page, errors };
};

const unlockedCount = page => page.locator('.dor:not([aria-disabled])').count();

const orphans = page =>
  page.evaluate(() => {
    const bad = [];
    for (const node of document.querySelectorAll('h1, .lead, .knap, .kort-navn, .besked')) {
      if (node.getClientRects().length === 0) continue;
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT),
        lines = new Map();
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        const re = /\S+/g;
        for (let m = re.exec(text.data); m; m = re.exec(text.data)) {
          const range = document.createRange();
          range.setStart(text, m.index);
          range.setEnd(text, m.index + m[0].length);
          const rect = range.getClientRects()[0];
          if (!rect) continue;
          const key = Math.round(rect.top / 6);
          lines.set(key, (lines.get(key) ?? 0) + 1);
        }
      }
      const counts = [...lines.entries()].sort((a, b) => a[0] - b[0]).map(entry => entry[1]);
      if (counts.length > 1 && counts.at(-1) === 1) bad.push(node.textContent.trim().slice(0, 40));
    }
    return bad;
  });

(async () => {
  for (const [label, engine, options] of [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
    ['webkit iPhone', webkit, devices['iPhone 13']],
  ]) {
    const phone = label.includes('iPhone'),
      suffix = phone ? 'iphone' : 'desk';
    const browser = await engine.launch();

    let { context, page, errors } = await open(browser, options, '2026-12-11T12:00:00+01:00');
    check(label + ' 24 doors', (await page.locator('.dor').count()) === 24);
    check(label + ' 11 open on 11 Dec', (await unlockedCount(page)) === 11);
    const expected = await page.evaluate(async () => {
      const { steder } = await import('/kort/js/place-data.js');
      const rows = steder
        .filter(p => p.besog[0].bmo != null)
        .sort(
          (a, b) =>
            b.besog[0].bmo - a.besog[0].bmo || (a.besog[0].pris ?? 1e9) - (b.besog[0].pris ?? 1e9),
        );
      return { best: rows[0].navn, bestSlug: rows[0].slug, d1: rows[23].navn, d11: rows[13].navn };
    });
    const door12 = page.locator('.dor[data-dor="12"]');
    check(label + ' door 12 locked', (await door12.getAttribute('aria-disabled')) === 'true');
    await door12.click({ force: true });
    check(
      label + ' wait text for door 12',
      (await page.locator('#besked').textContent()) === 'Vent til den 12. december',
      await page.locator('#besked').textContent(),
    );
    await page.waitForTimeout(600);
    const door11 = page.locator('.dor[data-dor="11"]');
    await door11.click();
    await page.waitForTimeout(600);
    const cardName = await page.locator('.kort-navn').textContent();
    check(label + ' door 11 shows place', cardName === expected.d11, `${cardName} ${expected.d11}`);
    const href = await page.locator('.kort-link').first().getAttribute('href');
    check(label + ' door 11 links to map', href.startsWith('/kort/#'), href);
    const text = await page.locator('.kort').innerText();
    check(
      label + ' card labels',
      /BMO-score \d,\d/.test(text) &&
        /\d+ kr\./.test(text) &&
        /Besøgt \d+\. \w+ \d{4}/.test(text) &&
        text.includes('Se på kortet') &&
        text.includes('Anmeldelsen'),
      text,
    );
    check(
      label + ' review link is Instagram',
      (await page.locator('.kort-link').nth(1).getAttribute('href')).includes('instagram.com'),
    );
    check(
      label + ' focus moves into the card',
      await page.evaluate(() => document.activeElement === document.querySelector('.kort')),
    );
    check(
      label + ' door points at its card',
      (await door11.getAttribute('aria-controls')) ===
        (await page.locator('.kortfelt').getAttribute('id')),
    );
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    check(label + ' Escape closes the card', (await page.locator('.kort').count()) === 0);
    check(
      label + ' Escape returns focus to the door',
      await page.evaluate(
        () => document.activeElement === document.querySelector('.dor[data-dor="11"]'),
      ),
    );
    check(
      label + ' closed door has no aria-controls',
      (await door11.getAttribute('aria-controls')) === null,
    );
    await door11.click();
    await page.waitForTimeout(600);
    await page.locator('.dor[data-dor="10"]').click();
    await page.waitForTimeout(300);
    check(label + ' one card at a time', (await page.locator('.kort').count()) === 1);
    check(label + ' one door flipped', (await page.locator('.aaben').count()) === 1);
    await page.locator('.dor[data-dor="10"]').click();
    await page.waitForTimeout(300);
    check(label + ' tap again closes', (await page.locator('.kort').count()) === 0);

    await page.locator('#dagens').click();
    await page.waitForTimeout(800);
    check(
      label + ' Dagens låge opens door 11',
      (await page.locator('.dor[data-dor="11"]').getAttribute('aria-expanded')) === 'true' &&
        (await page.locator('.kort').count()) === 1,
    );
    await page.locator('.kort-luk').click();

    await page
      .locator('.dor[data-dor="24"]')
      .scrollIntoViewIfNeeded()
      .catch(() => {});
    check(label + ' door 24 gold', (await page.locator('.guld .dor[data-dor="24"]').count()) === 1);
    check(label + ' snow falls', (await page.locator('.flage').count()) > 5);

    const sizes = await page.evaluate(() =>
      [...document.querySelectorAll('.dor-felt')].map(el => Math.round(el.offsetWidth)),
    );
    check(label + ' every door same size', new Set(sizes).size === 1, sizes.join(','));
    const cols = await page.evaluate(
      () =>
        getComputedStyle(document.getElementById('kalender')).gridTemplateColumns.split(' ').length,
    );
    check(label + ' columns', cols === (phone ? 3 : 6), cols);

    check(
      label + ' 0 content policy violations',
      (await page.evaluate(() => window.__csp)).length === 0,
      (await page.evaluate(() => window.__csp)).join(' | '),
    );
    check(label + ' 0 page and console errors', errors.length === 0, errors.join(' | '));
    await page.evaluate(() => window.scrollTo(0, 0));
    if (phone) await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SHOTS, `jul-${suffix}.png`), fullPage: !phone });
    check(
      label + ' no sideways scroll',
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    );
    const bad = await orphans(page);
    check(label + ' no word alone on a line', bad.length === 0, bad.join('|'));
    if (phone) {
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await page.waitForTimeout(300);
        check(
          `${label} ${width} no sideways scroll`,
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        );
        const narrow = await orphans(page);
        check(`${label} ${width} no word alone on a line`, narrow.length === 0, narrow.join('|'));
        if (width === 320) {
          await page.locator('.dor[data-dor="11"]').click();
          await page.waitForTimeout(700);
          check(
            `${label} 320 card word check`,
            (await orphans(page)).length === 0,
            (await orphans(page)).join('|'),
          );
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: path.join(SHOTS, 'jul-320.png'), fullPage: true });
        }
      }
    } else {
      await page
        .locator('.dor[data-dor="24"]')
        .click({ force: true })
        .catch(() => {});
      const locked24 = await page.locator('.dor[data-dor="24"]').getAttribute('aria-disabled');
      check(label + ' door 24 locked on 11 Dec', locked24 === 'true');
      await page.setViewportSize({ width: 768, height: 900 });
      await page.waitForTimeout(300);
      check(label + ' 768 no word alone', (await orphans(page)).length === 0);
    }
    await context.close();

    ({ context, page, errors } = await open(browser, options, '2026-12-24T09:00:00+01:00'));
    check(label + ' all open on 24 Dec', (await unlockedCount(page)) === 24);
    await page.locator('.dor[data-dor="24"]').click();
    await page.waitForTimeout(600);
    check(
      label + ' door 24 is the best place',
      (await page.locator('.kort-navn').textContent()) === expected.best,
    );
    await context.close();

    ({ context, page, errors } = await open(browser, options, '2027-01-03T09:00:00+01:00'));
    check(label + ' all open after December', (await unlockedCount(page)) === 24);
    await context.close();

    ({ context, page, errors } = await open(browser, options, '2026-11-20T09:00:00+01:00'));
    check(label + ' none open on 20 Nov', (await unlockedCount(page)) === 0);
    await page.locator('.dor[data-dor="1"]').click({ force: true });
    check(
      label + ' wait text for door 1',
      (await page.locator('#besked').textContent()) === 'Vent til den 1. december',
    );
    await context.close();

    ({ context, page, errors } = await open(browser, options, '2026-12-24T23:30:00+00:00'));
    check(
      label + ' Copenhagen date at 00:30 on 25 Dec still 24 open',
      (await unlockedCount(page)) === 24,
    );
    await context.close();
    ({ context, page, errors } = await open(browser, options, '2026-12-05T23:30:00+00:00'));
    check(label + ' Copenhagen date at 00:30 on 6 Dec opens 6', (await unlockedCount(page)) === 6);
    await context.close();

    ({ context, page, errors } = await open(browser, options, '2026-12-11T12:00:00+01:00', true));
    check(label + ' reduced motion: no falling buns', (await page.locator('.flage').count()) === 0);
    check(label + ' reduced motion: 0 errors', errors.length === 0, errors.join('|'));
    await context.close();
    await browser.close();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
