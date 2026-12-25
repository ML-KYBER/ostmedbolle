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

const open = async (browser, options) => {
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
  await context.route(/\/bydel\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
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
  return { context, page, errors };
};

const load = async page => {
  await page.goto(`${BASE}/bydel/`);
  await page.waitForSelector('#tavle tbody tr', { timeout: 20000 });
  await page.waitForSelector('.maaling', { timeout: 20000 });
  await page.waitForTimeout(500);
};

const shoot = async (page, errors, bag, target, file) => {
  bag.violations.push(...(await page.evaluate(() => window.__csp.splice(0))));
  bag.errors.push(...errors.splice(0));
  await target.screenshot({ path: path.join(SHOTS, file) });
  await page.evaluate(() => window.__csp.splice(0));
  errors.splice(0);
};

const orphans = page =>
  page.evaluate(() => {
    const bad = [];
    for (const node of document.querySelectorAll(
      'h1, h2, h3, .knap, .lead, .bydel-navn, .sort, .stedlink, .sted small, .chip',
    )) {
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

const firstNames = page =>
  page.$$eval('#tavle tbody tr', trs => trs.slice(0, 4).map(tr => tr.dataset.bydel));

const overflow = page =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

(async () => {
  for (const [label, engine, options] of [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
    ['webkit iPhone', webkit, devices['iPhone 13']],
  ]) {
    const phone = label.includes('iPhone'),
      suffix = phone ? 'iphone' : 'desk';
    const browser = await engine.launch();
    const { context, page, errors } = await open(browser, options);
    if (!phone) await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await load(page);
    const bag = { violations: [], errors: [] };

    const expected = await page.evaluate(async () => {
      const [{ steder }, { collectDistricts }] = await Promise.all([
        import('/kort/js/places/place-data.js'),
        import('/bydel/districts.js'),
      ]);
      return {
        districts: collectDistricts(steder).length,
        slugs: steder.map(place => place.slug),
      };
    });
    const rowTotal = await page.locator('#tavle tbody tr').count();
    check(
      label + ' one row per district',
      rowTotal === expected.districts && rowTotal >= 9,
      `${rowTotal}`,
    );
    const emptyHeads = await page.$$eval(
      '#tavle th',
      nodes => nodes.filter(n => !n.textContent.trim() && !n.getAttribute('aria-label')).length,
    );
    check(label + ' no empty table header cells', emptyHeads === 0, String(emptyHeads));
    check(
      label + ' hero names a leader',
      /fører bydelskampen lige nu/.test(await page.textContent('#lead')),
    );
    check(
      label + ' one flag per row',
      (await page.locator('#tavle tbody tr svg.flag').count()) === rowTotal,
    );
    const flags = await page.$$eval('#tavle tbody tr svg.flag', nodes =>
      nodes.map(n => n.innerHTML),
    );
    check(label + ' flags are all different', new Set(flags).size === flags.length);
    check(
      label + ' default sort is the medal total',
      (await page.locator('th:has(button[data-key="total"])').getAttribute('aria-sort')) ===
        'descending',
    );
    const bodyText = await page.textContent('body');
    check(label + ' no em dash and no coming soon', !/—|coming soon/i.test(bodyText));

    const before = await firstNames(page);
    if (phone) await page.click('#sortering .chip[data-key="price"]');
    else await page.click('button.sort[data-key="price"]');
    await page.waitForTimeout(150);
    const after = await firstNames(page);
    check(
      label + ' sorting changes the order',
      JSON.stringify(before) !== JSON.stringify(after),
      `${before} | ${after}`,
    );
    const prices = await page.$$eval('#tavle tbody tr td.c-pris', tds =>
      tds.map(td => parseFloat(td.textContent.replace(',', '.'))).filter(n => !Number.isNaN(n)),
    );
    check(
      label + ' price sort is ascending',
      prices.every((value, i) => i === 0 || prices[i - 1] <= value),
      prices.join(),
    );
    if (!phone) {
      await page.click('button.sort[data-key="price"]');
      await page.waitForTimeout(100);
      const reversed = await page.$$eval('#tavle tbody tr td.c-pris', tds =>
        tds.map(td => parseFloat(td.textContent.replace(',', '.'))).filter(n => !Number.isNaN(n)),
      );
      check(
        label + ' a second click reverses',
        reversed.every((v, i) => i === 0 || reversed[i - 1] >= v),
        reversed.join(),
      );
      await page.click('button.sort[data-key="name"]');
      const names = await page.$$eval('#tavle tbody tr .bydel-navn', n =>
        n.map(x => x.textContent),
      );
      check(
        label + ' name sort is alphabetical',
        JSON.stringify(names) ===
          JSON.stringify([...names].sort((a, b) => a.localeCompare(b, 'da'))),
        names.join(),
      );
    }
    if (phone) {
      check(
        label + ' the sort chip shows the direction',
        (await page
          .locator('#sortering .chip[aria-pressed="true"]')
          .getAttribute('data-direction')) === 'ascending',
      );
      await page.click('#sortering .chip[data-key="total"]');
    } else await page.click('button.sort[data-key="total"]');

    check(
      label + ' rows are ' + (phone ? 'cards' : 'table rows'),
      (await page
        .locator('#tavle tbody tr')
        .first()
        .evaluate(tr => getComputedStyle(tr).display)) === (phone ? 'grid' : 'table-row'),
    );
    check(
      label + ' sort chips are ' + (phone ? 'visible' : 'hidden'),
      (await page.locator('#sortering').isVisible()) === phone,
    );
    check(
      label + ' page not wider than the screen',
      (await overflow(page)) <= 0,
      String(await overflow(page)),
    );
    check(
      label + ' no orphan words',
      (await orphans(page)).length === 0,
      (await orphans(page)).join(' | '),
    );

    await shoot(page, errors, bag, page, `bydel-${suffix}.png`);

    await page.locator('#tavle tbody tr').first().locator('.bydel-knap').click();
    await page.waitForSelector('dialog[open]');
    const name = await page.textContent('dialog h3');
    check(label + ' the card opens', (await page.locator('dialog[open]').count()) === 1);
    check(
      label + ' the card has a large flag',
      (await page.locator('dialog svg.flag').count()) === 1,
    );
    const hrefs = await page.$$eval('dialog a[href^="/kort/#"]', a =>
      a.map(x => x.getAttribute('href')),
    );
    check(label + ' the card has three place links', hrefs.length === 3, hrefs.join());
    check(
      label + ' the place links open real places',
      hrefs.every(h => expected.slugs.includes(h.slice('/kort/#'.length))),
    );
    check(
      label + ' the card has a verdict',
      (await page.textContent('dialog .kort-dom')).length > 10,
    );
    check(
      label + ' the card is not cut off',
      await page.evaluate(() => {
        const r = document.querySelector('dialog').getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.top >= 0;
      }),
    );
    check(
      label + ' card focus is inside',
      await page.evaluate(() => document.querySelector('dialog').contains(document.activeElement)),
    );
    check(
      label + ' the card fades its bottom edge',
      await page.evaluate(() => {
        const style = getComputedStyle(document.querySelector('dialog'), '::after');
        return style.position === 'sticky' && style.backgroundImage.includes('gradient');
      }),
    );
    await shoot(page, errors, bag, page, `bydel-card-${suffix}.png`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    check(label + ' Escape closes the card', (await page.locator('dialog[open]').count()) === 0);
    check(
      label + ' a card opened by click leaves no focus on the row after Escape',
      await page.evaluate(
        () =>
          !document.activeElement?.closest('tr') &&
          !document.activeElement?.matches(':focus-visible'),
      ),
    );
    await page.locator('#tavle tbody tr').first().locator('.bydel-knap').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('dialog[open]');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    check(
      label + ' a card opened by keyboard returns focus to the row after Escape',
      await page.evaluate(
        n => document.activeElement?.closest('tr')?.dataset.bydel === n,
        await page.locator('#tavle tbody tr').first().getAttribute('data-bydel'),
      ),
    );
    await page.locator('#tavle tbody tr').nth(1).locator('.c-steder').click({ force: true });
    await page.waitForSelector('dialog[open]');
    check(label + ' clicking a row opens its card', (await page.textContent('dialog h3')) !== name);
    await page.locator('dialog .kort-luk').click();
    await page.waitForTimeout(100);

    await page.locator('#mod').scrollIntoViewIfNeeded();
    const metricCount = await page.locator('.maaling').count();
    check(
      label + ' head to head renders its bars',
      metricCount === 6 && (await page.locator('.maaling .fyld').count()) === 12,
    );
    check(
      label + ' head to head has a table view',
      (await page.locator('.mod-tabel table').count()) === 1,
    );
    const pressed = () =>
      page.$$eval('#mod .chip[aria-pressed="true"]', c => c.map(x => x.dataset.bydel));
    const start = await pressed();
    check(
      label + ' head to head starts with two different districts',
      start.length === 2 && start[0] !== start[1],
    );
    const chipCount = await page.locator('#mod .chip').count();
    check(label + ' one chip per district', chipCount === rowTotal, String(chipCount));
    const textBefore = await page.textContent('.mod-udfald');
    const third = await page.$$eval('#mod .chip[aria-pressed="false"]', c => c[0].dataset.bydel);
    await page.click(`#mod .chip[data-bydel="${third}"]`);
    const next = await pressed();
    check(
      label + ' picking a third replaces the oldest',
      next.length === 2 && next.includes(third) && !next.includes(start[0]),
      next.join(),
    );
    check(
      label + ' changing the pick changes the comparison',
      (await page.textContent('.mod-udfald')) !== textBefore,
    );
    check(label + ' share button present', (await page.locator('#del').count()) === 1);
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }),
    );
    await page.click('#del');
    await page.waitForTimeout(300);
    const note = await page.textContent('#del-tekst');
    check(
      label + ' without Web Share it copies or shows the text',
      /Kopieret/.test(note) || /Markér teksten[^]*Bydelskampen/.test(note),
      note.slice(0, 80),
    );
    if (!phone) {
      const clip = await page.evaluate(() => navigator.clipboard.readText());
      check(
        label + ' the copied text names both districts',
        /Bydelskampen/.test(clip) && /mod/.test(clip),
        clip.slice(0, 80),
      );
    }
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async data => {
          window.__shared = data;
        },
      }),
    );
    await page.click('#del');
    await page.waitForTimeout(150);
    check(
      label + ' Web Share is used when present',
      await page.evaluate(() => /Bydelskampen/.test(window.__shared?.text ?? '')),
    );
    await shoot(page, errors, bag, page.locator('#mod'), `bydel-h2h-${suffix}.png`);

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.click('.sm-knap');
    check(
      label + ' the page menu opens',
      (await page.locator('#sidemenu:not([hidden]) a').count()) > 3,
    );
    await page.keyboard.press('Escape');

    const violations = [...bag.violations, ...(await page.evaluate(() => window.__csp))];
    const allErrors = [...bag.errors, ...errors];
    check(label + ' 0 CSP violations', violations.length === 0, violations.join(' | '));
    check(label + ' 0 page errors', allErrors.length === 0, allErrors.join(' | '));
    await context.close();

    for (const width of phone ? [320, 390] : [768, 1024]) {
      const small = await open(browser, {
        viewport: { width, height: 800 },
        deviceScaleFactor: 1,
        ...(phone ? { hasTouch: true, isMobile: true } : {}),
      });
      await load(small.page);
      check(
        label + ` ${width}px: no sideways scroll`,
        (await overflow(small.page)) <= 0,
        String(await overflow(small.page)),
      );
      check(
        label + ` ${width}px: no orphan words`,
        (await orphans(small.page)).length === 0,
        (await orphans(small.page)).join(' | '),
      );
      check(
        label + ` ${width}px: every row keeps its flag and medals`,
        await small.page.$$eval('#tavle tbody tr', trs =>
          trs.every(tr => tr.querySelector('svg.flag') && tr.querySelector('.c-total .medalje')),
        ),
      );
      const smallErrors = [...small.errors];
      const smallViolations = await small.page.evaluate(() => window.__csp);
      check(
        label + ` ${width}px: no errors`,
        smallErrors.length === 0 && smallViolations.length === 0,
        smallErrors.join(' | '),
      );
      if (width === 320 || width === 768)
        await small.page.screenshot({ path: path.join(SHOTS, `bydel-${width}.png`) });
      await small.context.close();
    }
    await browser.close();
  }
  console.log(`bydel_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
