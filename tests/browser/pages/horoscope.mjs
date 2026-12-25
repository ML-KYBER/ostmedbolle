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

const open = async (browser, options, date, storage = {}, shareMode = 'none') => {
  const context = await browser.newContext({ ...options, reducedMotion: 'no-preference' });
  await context.addInitScript(
    ({ storage, shareMode, tid }) => {
      window.__csp = [];
      window.__shared = null;
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
      );
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid }));
      for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value);
      if (shareMode === 'share') {
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async data => {
            window.__shared = data;
          },
        });
      } else {
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async text => {
              window.__shared = { text };
            },
          },
        });
      }
    },
    { storage, shareMode, tid: new Date(date).getTime() },
  );
  await context.route(/\/horoskop\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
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
  await page.goto(`${BASE}/horoskop/`);
  await page.waitForSelector('.tegn-knap', { timeout: 20000 });
  await page.waitForTimeout(300);
  return { context, page, errors };
};

const orphans = page =>
  page.evaluate(() => {
    const bad = [];
    for (const node of document.querySelectorAll(
      'h1, h2, .lead, .knap, .horo-humoer, .horo-motto, .horo-linje, .fakta span, .saadan p',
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

const active = page => page.locator('.tegn-knap[aria-pressed="true"]').getAttribute('data-tegn');
const cardText = page => page.locator('#horo').innerText();

const run = async (label, browser, options, phone, suffix) => {
  const day1 = '2026-12-12T09:00:00+01:00';
  const day2 = '2026-12-13T09:00:00+01:00';
  let { context, page, errors } = await open(browser, options, day1);
  check(label + ' twelve badges', (await page.locator('.tegn-knap').count()) === 12);
  check(label + ' no select element', (await page.locator('select').count()) === 0);
  check(label + ' badges are drawn', (await page.locator('.tegn-knap svg').count()) === 12);
  check(label + ' default sign', (await active(page)) === 'rundstykket');
  const rowScrolls = await page.evaluate(() => {
    const row = document.getElementById('tegn');
    const style = getComputedStyle(row);
    return innerWidth >= 1024
      ? style.display === 'grid' && row.scrollWidth <= row.clientWidth
      : style.overflowX === 'auto' && row.scrollWidth >= row.clientWidth;
  });
  const wide = await page.evaluate(() => innerWidth >= 1024);
  check(label + (wide ? ' picker is a grid' : ' picker scrolls sideways'), rowScrolls);
  await page.locator('.tegn-knap[data-tegn="briochen"]').click();
  check(label + ' click chooses', (await active(page)) === 'briochen');
  check(label + ' card names the sign', (await cardText(page)).includes('Briochen'));
  const text1 = await cardText(page);
  const href = await page.locator('.horo-sted').getAttribute('href');
  check(label + ' place link', /^\/kort\/#[a-z0-9-]+$/.test(href), href);
  check(
    label + ' card parts',
    /Pris/.test(text1) &&
      /Ost/.test(text1) &&
      /Heldig bydel/.test(text1) &&
      /Heldigt tal/.test(text1) &&
      /under \d+ kr|\d+ kr\./.test(text1),
    text1,
  );
  const die = await page.locator('.terning').getAttribute('aria-label');
  check(label + ' die 1 to 6', /Terning: [1-6]$/.test(die), die);
  check(
    label + ' sign kept on the device',
    (await page.evaluate(() => localStorage.getItem('bmo-horoskop-tegn'))) === '"briochen"',
  );
  await page.reload();
  await page.waitForSelector('.tegn-knap');
  check(label + ' reload keeps sign', (await active(page)) === 'briochen');
  check(label + ' same day same text', (await cardText(page)) === text1);

  await page.locator('#alle-knap').click();
  check(label + ' Alle tegn shows 12 cards', (await page.locator('.alle-kort').count()) === 12);
  check(
    label + ' Alle tegn expanded',
    (await page.locator('#alle-knap').getAttribute('aria-expanded')) === 'true',
  );
  await page.waitForTimeout(300);
  check(
    label + ' 0 content policy violations',
    (await page.evaluate(() => window.__csp)).length === 0,
    (await page.evaluate(() => window.__csp)).join(' | '),
  );
  check(label + ' 0 page and console errors', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: path.join(SHOTS, `horoskop-alle-${suffix}.png`), fullPage: true });
  await page.locator('.alle-kort[data-tegn="hveden"]').click();
  await page.waitForTimeout(400);
  check(label + ' card click selects sign', (await active(page)) === 'hveden');
  check(label + ' Alle tegn closes', await page.locator('#alle').isHidden());

  await page.locator('#del').click();
  await page.waitForTimeout(200);
  const copied = await page.evaluate(() => window.__shared);
  check(
    label + ' copy fallback',
    copied?.text?.includes('Hveden') && copied.text.includes('https://ostmedbolle.dk/horoskop/'),
    JSON.stringify(copied),
  );
  check(
    label + ' copy message',
    (await page.locator('#besked').innerText()).startsWith('Kopieret'),
  );

  await page.waitForTimeout(2800);
  check(label + ' copy message disappears', (await page.locator('#besked').innerText()) === '');
  const hvedenDay1 = await cardText(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(SHOTS, `horoskop-${suffix}.png`), fullPage: !phone });
  check(
    label + ' no sideways scroll',
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
  );
  const bad = await orphans(page);
  check(label + ' no word alone on a line', bad.length === 0, bad.join('|'));
  const allSigns = async tag => {
    const ids = await page.locator('.tegn-knap').evaluateAll(list => list.map(b => b.dataset.tegn));
    const found = [];
    for (const id of ids) {
      await page.locator(`.tegn-knap[data-tegn="${id}"]`).click();
      await page.waitForTimeout(60);
      for (const line of await orphans(page)) found.push(`${id}: ${line}`);
    }
    check(
      `${label} ${tag} all twelve signs: no word alone on a line`,
      found.length === 0,
      found.join('|'),
    );
  };
  await allSigns('default width');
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
      await allSigns(String(width));
      if (width === 320) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(SHOTS, 'horoskop-320.png'), fullPage: true });
      }
    }
  }
  await context.close();

  ({ context, page, errors } = await open(browser, options, day2, {
    'bmo-horoskop-tegn': JSON.stringify('hveden'),
  }));
  check(label + ' stored sign preselects', (await active(page)) === 'hveden');
  const hvedenDay2 = await cardText(page);
  check(label + ' next day changes the text', hvedenDay2 !== hvedenDay1);
  check(label + ' next day same sign', hvedenDay2.includes('Hveden'));
  await context.close();

  ({ context, page, errors } = await open(browser, options, day1, {
    'bmo-horoskop-tegn': 'hveden',
  }));
  check(label + ' old raw stored sign still recognised', (await active(page)) === 'hveden');
  await context.close();

  ({ context, page, errors } = await open(browser, options, day1, {
    'bmo-bolletype': JSON.stringify({ type: 'kit', typeNavn: 'Kittets mester' }),
  }));
  check(label + ' quiz result preselects', (await active(page)) === 'kardemommebollen');
  await context.close();

  ({ context, page, errors } = await open(
    browser,
    options,
    day1,
    {
      'bmo-bolletype': JSON.stringify({ type: 'kit' }),
      'bmo-horoskop-tegn': JSON.stringify('fiberbollen'),
    },
    'share',
  ));
  check(label + ' own choice beats quiz', (await active(page)) === 'fiberbollen');
  await page.locator('#del').click();
  await page.waitForTimeout(200);
  const shared = await page.evaluate(() => window.__shared);
  check(
    label + ' Web Share data',
    shared?.text?.includes('Fiberbollen') && shared.url === 'https://ostmedbolle.dk/horoskop/',
    JSON.stringify(shared),
  );
  check(label + ' share leaves no message', (await page.locator('#besked').innerText()) === '');
  await context.close();
};

(async () => {
  let browser = await chromium.launch();
  await run('desktop', browser, { viewport: { width: 1440, height: 900 } }, false, 'desk');
  await browser.close();
  browser = await webkit.launch();
  await run('iphone', browser, { ...devices['iPhone 14'] }, true, 'iphone');
  await browser.close();
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
  await context.addInitScript(() => {
    const fail = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    Storage.prototype.getItem = fail;
    Storage.prototype.setItem = fail;
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  await page.goto(`${BASE}/horoskop/`);
  await page.waitForSelector('.tegn-knap', { timeout: 20000 });
  check('blocked storage: default sign', (await active(page)) === 'rundstykket');
  await page.locator('.tegn-knap[data-tegn="hveden"]').click();
  check(
    'blocked storage: choosing works',
    (await active(page)) === 'hveden' && (await cardText(page)).includes('Hveden'),
  );
  check('blocked storage: no page errors', errors.length === 0, errors.join(' | '));
  await context.close();
  await browser.close();
  console.log(`horoskop_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
