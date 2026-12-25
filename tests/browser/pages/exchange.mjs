import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'natbyg');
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

const open = async (browser, options, mockRatings) => {
  const context = await browser.newContext(options);
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(
        `${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber} ${e.sample}`,
      ),
    );
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  });
  await context.route(/\/boersen\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': POLICY },
    });
  });
  if (mockRatings)
    await context.route(/\/api\/bedom\.php/, route =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ fra: 5, steder: mockRatings }),
      }),
    );
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  page.on('response', r => {
    if (r.status() >= 400 && !r.url().includes('/api/')) errors.push(r.status() + ' ' + r.url());
  });
  return { context, page, errors };
};

const load = async page => {
  await page.goto(`${BASE}/boersen/`);
  await page.waitForSelector('#tavle tbody tr', { timeout: 20000 });
  await page.waitForSelector('#kurver figure', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(600);
};

const orphans = page =>
  page.evaluate(() => {
    const bad = [];
    for (const node of document.querySelectorAll('h1, h2, h3, .knap, .status-tekst')) {
      if (!node.offsetParent && node.getClientRects().length === 0) continue;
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

const rowCount = page => page.locator('#tavle tbody tr').count();

(async () => {
  for (const [label, engine, options] of [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
    ['webkit iPhone', webkit, devices['iPhone 13']],
  ]) {
    const phone = label.includes('iPhone'),
      suffix = phone ? 'iphone' : 'desk';
    const browser = await engine.launch();
    const { context, page, errors } = await open(browser, options);
    await load(page);

    const total = await rowCount(page);
    const tickerCount = await page.evaluate(async () => {
      const [{ steder }, { buildMarket }] = await Promise.all([
        import('/kort/js/places/place-data.js'),
        import('/boersen/market.js'),
      ]);
      return buildMarket(steder).tickers.length;
    });
    check(
      label + ' one row per ticker',
      total === tickerCount && total > 50,
      `${total} ${tickerCount}`,
    );
    check(
      label + ' default sort is kurs descending',
      (await page.locator('th[data-key="kurs"]').getAttribute('aria-sort')) === 'descending',
    );
    const firstBefore = await page.locator('#tavle tbody tr:first-child .c-sted').textContent();
    await page.locator('th[data-key="pris"] button').click();
    const firstAfter = await page.locator('#tavle tbody tr:first-child .c-sted').textContent();
    const prices = await page.locator('#tavle tbody .c-pris').allTextContents();
    const numbers = prices.map(text => parseFloat(text.replace(',', '.')));
    check(
      label + ' sort by pris reorders',
      firstBefore !== firstAfter,
      `${firstBefore} ${firstAfter}`,
    );
    check(
      label + ' sort by pris is descending',
      numbers.every((value, i) => i === 0 || numbers[i - 1] >= value),
    );
    check(
      label + ' aria-sort moved to pris',
      (await page.locator('th[data-key="pris"]').getAttribute('aria-sort')) === 'descending' &&
        (await page.locator('th[data-key="kurs"]').getAttribute('aria-sort')) === null,
    );
    await page.locator('th[data-key="pris"] button').click();
    check(
      label + ' second click flips to ascending',
      (await page.locator('th[data-key="pris"]').getAttribute('aria-sort')) === 'ascending',
    );

    await page.fill('.soeg', 'hart');
    const hartRows = page.locator('#tavle tbody tr');
    check(
      label + ' search hart leaves one row',
      (await hartRows.count()) === 1,
      await hartRows.count(),
    );
    const href = await hartRows.first().locator('a').getAttribute('href');
    check(label + ' row links to the map', href.endsWith('/kort/#hart'), href);
    await page.fill('.soeg', 'zzzzqq');
    check(
      label + ' empty search shows the empty state',
      (await page.locator('.tom:visible').count()) >= 1,
    );
    await page.fill('.soeg', '');
    check(label + ' clearing search restores rows', (await rowCount(page)) === total);

    await page.locator('.chip', { hasText: 'Nørrebro' }).click();
    const sectors = await page.locator('#tavle tbody .c-sektor').allTextContents();
    check(
      label + ' Nørrebro chip leaves only Nørrebro',
      sectors.length > 3 && sectors.every(s => s === 'Nørrebro'),
      sectors.length,
    );
    check(
      label + ' chip is pressed',
      (await page.locator('.chip', { hasText: 'Nørrebro' }).getAttribute('aria-pressed')) ===
        'true',
    );
    await page.locator('.chip', { hasText: 'Alle' }).click();
    check(label + ' Alle brings the rows back', (await rowCount(page)) === total);
    const chipTexts = await page.locator('.chip').allTextContents();
    check(
      label + ' chips: Alle, eight districts, two areas',
      chipTexts.length === 11,
      chipTexts.join('|'),
    );

    check(
      label + ' folket column says a dash with a title without ratings',
      (await page.locator('.c-folk[title^="Færre end"]', { hasText: '–' }).count()) === total,
    );
    check(
      label + ' empty state for the lost deals',
      (await page.locator('#handel .tom').count()) >= 1,
    );
    check(label + ' sector cards', (await page.locator('.sektor-kort').count()) >= 10);
    check(
      label + ' deal rows link to the map',
      (await page.locator('#handel .handel-link').first().getAttribute('href')).includes('/kort/#'),
    );

    const lists = page.locator('.tape-liste');
    check(label + ' tape has two copies', (await lists.count()) === 2);
    check(
      label + ' second copy is aria-hidden',
      (await lists.nth(1).getAttribute('aria-hidden')) === 'true',
    );
    check(
      label + ' tape copies match',
      (await lists.nth(0).locator('li').count()) === (await lists.nth(1).locator('li').count()) &&
        (await lists.nth(0).locator('li').count()) === total,
    );
    check(
      label + ' tape is moving',
      await page.evaluate(() =>
        document
          .getAnimations()
          .some(a => a.effect.target.classList.contains('tape-spor') && a.playState === 'running'),
      ),
    );
    await page.hover('.tape');
    check(
      label + ' tape pauses on hover',
      await page.evaluate(() =>
        document
          .getAnimations()
          .some(a => a.effect.target.classList.contains('tape-spor') && a.playState === 'paused'),
      ),
    );

    check(label + ' bell button exists', (await page.locator('#klokke').count()) === 1);
    await page.click('#klokke');
    check(label + ' bell rings without errors', true);
    const sound = page.locator('#lyd');
    await sound.click();
    check(label + ' Lyd fra shown after toggle', (await sound.textContent()) === 'Lyd fra');
    check(
      label + ' Lyd fra stores the key',
      (await page.evaluate(() => localStorage.getItem('bmo-boersen-lyd'))) === 'fra',
    );
    await page.click('#klokke');
    await sound.click();
    check(
      label + ' Lyd til stores the key',
      (await page.evaluate(() => localStorage.getItem('bmo-boersen-lyd'))) === 'til',
    );

    const pill = await page.locator('#status .status-tekst').textContent();
    check(
      label + ' status pill',
      /^Børsen er åben: \d+ (sted|steder) handler\u00a0nu$/.test(pill) ||
        pill === 'Børsen er\u00a0lukket',
      pill,
    );

    check(label + ' kurver section exists', (await page.locator('section#kurver').count()) === 1);
    check(
      label + ' four figures render',
      (await page.locator('#kurver figure.kurve').count()) === 4,
      await page.locator('#kurver figure').count(),
    );
    check(
      label + ' every figure has a table view',
      (await page.locator('#kurver figure.kurve details table').count()) >= 4,
    );

    const tabStops = await page.evaluate(
      () =>
        [
          ...document.querySelectorAll(
            'a[href], button, input, summary, [tabindex]:not([tabindex="-1"])',
          ),
        ].filter(node => node.tabIndex >= 0 && !node.closest('[hidden], [aria-hidden="true"]'))
          .length,
    );
    check(label + ' fewer than 60 tab stops', tabStops < 60, tabStops);
    check(
      label + ' skip link leads to the board',
      (await page.locator('a.hop[href="#tavle-h"]').count()) === 1 &&
        (await page.locator('#tavle-h').count()) === 1,
    );
    check(
      label + ' every chart mark is named',
      await page.evaluate(() => {
        const marks = [...document.querySelectorAll('#kurver .kurve-mark')];
        return (
          marks.length > 100 &&
          marks.every(mark => (mark.getAttribute('aria-label') || '').trim().length > 2)
        );
      }),
    );
    check(
      label + ' every chart link is named',
      await page.evaluate(() => {
        const links = [...document.querySelectorAll('#kurver a.kurve-mark')];
        return links.length > 50 && links.every(link => link.getAttribute('aria-label'));
      }),
    );
    check(
      label + ' chart panel titles are h3',
      (await page.locator('#kurver h4').count()) === 0 &&
        (await page.locator('#kurver .kurve-panel h3').count()) >= 1,
    );
    const firstLink = page.locator('#kurver a.kurve-mark').first();
    await firstLink.focus();
    check(
      label + ' tooltip shows on focus',
      (await page.locator('.kurve-tip:visible').count()) > 0,
    );
    await page.keyboard.press('Escape');
    check(
      label + ' Escape hides the tooltip',
      (await page.locator('.kurve-tip:visible').count()) === 0,
    );
    await firstLink.focus();
    await page.keyboard.press('ArrowRight');
    check(
      label + ' arrow key moves to the next mark',
      await page.evaluate(() => {
        const marks = [...document.querySelectorAll('#kurver a.kurve-mark')];
        return (
          document.activeElement === marks[1] &&
          marks[1].getAttribute('tabindex') === '0' &&
          marks[0].getAttribute('tabindex') === '-1'
        );
      }),
    );
    await page.locator('#tavle tbody .raekke-link').first().focus();
    await page.keyboard.press('ArrowDown');
    check(
      label + ' arrow down moves to the next row link',
      await page.evaluate(
        () => document.activeElement === document.querySelectorAll('#tavle .raekke-link')[1],
      ),
    );
    check(
      label + ' bell announces itself',
      (await page.locator('#klokke-besked').textContent()).startsWith('Klokken ringer'),
    );

    check(
      label + ' footer links',
      (await page.locator('.fod a[href$="/indeks/"]').count()) === 1 &&
        (await page.locator('.fod a[href$="/kort/"]').count()) === 1,
    );
    check(
      label + ' footer line',
      (await page.locator('.fod').textContent())
        .replaceAll('\u00a0', ' ')
        .includes(
          'Tallene er Bolle med Osts anmeldelser, Folkets bedømmelser og brødpriser fra Danmarks Statistik.',
        ),
    );

    check(
      label + ' 0 content policy violations',
      (await page.evaluate(() => window.__csp)).length === 0,
      (await page.evaluate(() => window.__csp)).join(' | '),
    );
    check(label + ' 0 page and console errors', errors.length === 0, errors.join(' | '));
    await page.evaluate(() => window.scrollTo(0, 0));
    if (phone) await page.setViewportSize({ width: 390, height: 2400 });
    await page.screenshot({ path: path.join(SHOTS, `boersen-${suffix}.png`), fullPage: !phone });
    check(
      label + ' no sideways scroll',
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    );
    const bad = await orphans(page);
    check(label + ' no word alone on a line', bad.length === 0, bad.join('|'));

    if (phone) {
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 2400 });
        await page.waitForTimeout(300);
        check(
          `${label} ${width} no sideways scroll`,
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        );
        const narrow = await orphans(page);
        check(`${label} ${width} no word alone on a line`, narrow.length === 0, narrow.join('|'));
        const variants = await page.evaluate(async () => {
          const { statusText } = await import('/boersen/status.js');
          const target = document.querySelector('.status-tekst');
          const found = [];
          for (const n of [0, 1, 2, 9, 17, 107]) {
            target.textContent = statusText(n);
            const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
            const tops = new Map();
            for (let t = walker.nextNode(); t; t = walker.nextNode())
              for (const m of t.data.matchAll(/\S+/g)) {
                const range = document.createRange();
                range.setStart(t, m.index);
                range.setEnd(t, m.index + m[0].length);
                const key = Math.round(range.getClientRects()[0].top / 6);
                tops.set(key, (tops.get(key) ?? 0) + 1);
              }
            const counts = [...tops.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1]);
            if (counts.length > 1 && counts.at(-1) === 1) found.push(n);
          }
          return found;
        });
        check(
          `${label} ${width} status sentence: no orphan in any variant`,
          variants.length === 0,
          variants.join(),
        );
        if (width === 320) await page.screenshot({ path: path.join(SHOTS, 'boersen-320.png') });
      }
    } else {
      for (const width of [768]) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(300);
        const mid = await orphans(page);
        check(`${label} ${width} no word alone on a line`, mid.length === 0, mid.join('|'));
      }
    }

    await page.setViewportSize(options.viewport);
    await page.click('#hjaelp-knap');
    await page.waitForSelector('dialog[open]');
    check(
      label + ' help card fades its bottom edge',
      await page.evaluate(() => {
        const style = getComputedStyle(document.querySelector('.hjaelpekort'), '::after');
        return style.position === 'sticky' && style.backgroundImage.includes('gradient');
      }),
    );
    await page.evaluate(() => (document.querySelector('.hjaelpekort').scrollTop = 99999));
    check(
      label + ' help card last line clears the fade at the end',
      await page.evaluate(() => {
        const card = document.querySelector('.hjaelpekort');
        const last = card.lastElementChild.getBoundingClientRect();
        return last.bottom <= card.getBoundingClientRect().bottom - 4;
      }),
    );

    await context.close();
    await browser.close();
  }

  {
    const browser = await chromium.launch();
    const { context, page, errors } = await open(browser, {
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    await load(page);
    check('reduced motion: two copies kept', (await page.locator('.tape-liste').count()) === 2);
    check(
      'reduced motion: no running tape animation',
      await page.evaluate(
        () => !document.getAnimations().some(a => a.effect.target.classList.contains('tape-spor')),
      ),
    );
    check(
      'reduced motion: tape wraps',
      await page.evaluate(
        () => getComputedStyle(document.querySelector('.tape-liste')).flexWrap === 'wrap',
      ),
    );
    check(
      'reduced motion: 0 errors',
      errors.length === 0 && (await page.evaluate(() => window.__csp)).length === 0,
      errors.join('|'),
    );
    await context.close();
    await browser.close();
  }

  {
    const browser = await chromium.launch();
    const { context, page, errors } = await open(
      browser,
      { viewport: { width: 1440, height: 900 } },
      { hart: [8, 4.6], rondo: [6, 3.1], berta: [2, null], galst: [5, 1.0] },
    );
    await load(page);
    await page.waitForSelector('.c-folk small');
    const hartFolk = await page
      .locator('#tavle tbody tr', { hasText: 'Hart' })
      .first()
      .locator('.c-folk')
      .textContent();
    check('folket column fills from the ratings', hartFolk.trim() === '4,6 (8)', hartFolk);
    await page.locator('th[data-key="folk"] button').click();
    const first = await page.locator('#tavle tbody tr:first-child .c-sted').textContent();
    check('sort by folket puts the highest first', first === 'Hart', first);
    const up = await page.locator('#folk-handel .handel-kolonne').nth(0).textContent();
    const down = await page.locator('#folk-handel .handel-kolonne').nth(1).textContent();
    check('Folket handler op lists Hart', up.includes('Hart') && !up.includes('Berta'), up);
    check('Folket handler ned lists Rondo', down.includes('Rondo'), down);
    check(
      'folket deals with fewer than three ratings are left out',
      !(up + down).includes('Berta'),
    );
    check(
      'mocked ratings: 0 errors',
      errors.length === 0 && (await page.evaluate(() => window.__csp)).length === 0,
      errors.join('|'),
    );
    await context.close();
    await browser.close();
  }

  {
    const browser = await chromium.launch();
    const { context, page } = await open(browser, { viewport: { width: 1440, height: 900 } });
    await context.addInitScript(() => localStorage.setItem('bmo-mode', 'dark'));
    await load(page);
    check(
      'dark mode follows the saved choice',
      await page.evaluate(() => document.documentElement.classList.contains('dark')),
    );
    await page.screenshot({ path: path.join(SHOTS, 'boersen-desk-dark.png') });
    await context.close();
    await browser.close();
  }

  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
