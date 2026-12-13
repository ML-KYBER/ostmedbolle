const { chromium, webkit, devices } = require('playwright');
const path = require('path');
const BASE = (process.argv[2] || 'http://127.0.0.1:8796').replace(/\/$/, '');
const SHOTS = path.join(__dirname, '..', 'previews', 'natbyg');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const PAGES = [
  ['boersen', '/boersen/', 'Bollebørsen', '.tavle, #tavle'],
  ['galaksen', '/galaksen/', 'Bollegalaksen', '#galakse'],
  ['jul', '/jul/', 'Bollejulekalenderen', '.kalender'],
  ['bydel', '/bydel/', 'Bydelskampen', '#tavle'],
  ['bag', '/bag/', 'Bollesimulatoren', '#bag'],
  ['horoskop', '/horoskop/', 'Bollehoroskopet', '#horo'],
];
const EXPECTED = [
  ['Forsiden', '/'],
  ['Bollekortet', '/kort/'],
  ['Bollebørsen', '/boersen/'],
  ['Bollegalaksen', '/galaksen/'],
  ['Bollejulekalenderen', '/jul/'],
  ['Bolleindekset', '/indeks/'],
  ['Bolleregnskabet', '/regnskab/'],
  ['Bydelskampen', '/bydel/'],
  ['Bollesimulatoren', '/bag/'],
  ['Bollehoroskopet', '/horoskop/'],
];
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const shot = process.env.SHOTS === '1';

const openPage = async (browser, options, slug, route) => {
  const context = await browser.newContext(options);
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  });
  await context.route(new RegExp(`/${slug}/(index\\.html)?(\\?.*)?(#.*)?$`), async r => {
    const response = await r.fetch();
    await r.fulfill({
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
  await page.goto(`${BASE}${route}`);
  await page.waitForSelector('.sm-knap', { timeout: 20000 });
  await page.waitForTimeout(1200);
  return { context, page, errors };
};

const focusedIsButton = page =>
  page.evaluate(() => document.activeElement?.classList.contains('sm-knap'));

const run = async (engine, browserType, options, label) => {
  const browser = await browserType.launch();
  for (const [slug, route, name] of PAGES) {
    const tag = `${engine} ${label} ${slug}`;
    const { context, page, errors } = await openPage(browser, options, slug, route);
    const button = page.locator('.sm-knap');
    check(tag + ' button reads Menu', (await button.textContent()).trim() === 'Menu');
    check(tag + ' button has a bun icon', (await button.locator('img').count()) === 1);
    check(
      tag + ' closed by default',
      (await button.getAttribute('aria-expanded')) === 'false' &&
        (await page.locator('#sidemenu').isHidden()),
    );
    check(
      tag + ' aria-controls points at the card',
      (await button.getAttribute('aria-controls')) === 'sidemenu' &&
        (await page.locator('#sidemenu').count()) === 1,
    );
    const box = await button.boundingBox();
    check(tag + ' button is a 44px target', box.height >= 44, JSON.stringify(box));
    const bar = await page.locator('.topbar').boundingBox();
    check(
      tag + ' button sits top right',
      Math.abs(bar.x + bar.width - (box.x + box.width)) < 40 &&
        box.y < 60 &&
        box.x + box.width <= page.viewportSize().width,
      JSON.stringify([bar, box]),
    );
    await button.click();
    await page.waitForTimeout(300);
    check(
      tag + ' opens',
      (await button.getAttribute('aria-expanded')) === 'true' &&
        (await page.locator('#sidemenu').isVisible()),
    );
    const items = await page
      .locator('#sidemenu li')
      .evaluateAll(list =>
        list.map(li => [
          li.textContent.replace(/Her$/, ''),
          li.querySelector('a')?.getAttribute('href') ?? null,
          li.querySelector('[aria-current]') ? 'current' : null,
        ]),
      );
    check(tag + ' ten entries', items.length === 10, JSON.stringify(items));
    check(
      tag + ' entries and hrefs',
      EXPECTED.every(([label2, href]) => {
        const found = items.find(item => item[0] === label2);
        return found && (href === route ? found[1] === null : found[1] === href);
      }),
      JSON.stringify(items),
    );
    check(
      tag + ' current page is marked and not a link',
      items.filter(i => i[2]).length === 1 &&
        items.find(i => i[2])[0] === name &&
        items.find(i => i[0] === name)[1] === null,
    );
    check(
      tag + ' mouse open leaves focus out of the list',
      await page.evaluate(
        () => !document.querySelector('#sidemenu').contains(document.activeElement),
      ),
    );
    const card = await page.locator('#sidemenu').boundingBox();
    const vw = page.viewportSize().width;
    check(
      tag + ' card fits the screen',
      card.x >= 0 && card.x + card.width <= vw,
      JSON.stringify(card),
    );
    if (vw <= 640)
      check(tag + ' card spans the width on phones', card.width >= vw - 40, JSON.stringify(card));
    const under = await page.evaluate(() => {
      const c = document.querySelector('#sidemenu').getBoundingClientRect();
      const pts = [
        [c.x + c.width / 2, c.y + 6],
        [c.x + c.width / 2, c.y + c.height - 6],
      ];
      return pts.every(([x, y]) => document.elementFromPoint(x, y)?.closest('#sidemenu'));
    });
    check(tag + ' card is on top of the page', under);
    if (shot) {
      const stem = `${slug === 'boersen' ? 'sidemenu-boersen' : slug === 'jul' ? 'sidemenu-jul' : 'sidemenu-galaksen'}`;
      const suffix = label === 'desk' ? 'desk' : label;
      await page.screenshot({ path: path.join(SHOTS, `${stem}-${suffix}.png`) });
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    check(
      tag + ' Escape closes',
      (await button.getAttribute('aria-expanded')) === 'false' &&
        (await page.locator('#sidemenu').isHidden()),
    );
    check(tag + ' Escape returns focus to the button', await focusedIsButton(page));
    await button.click();
    await page.waitForTimeout(200);
    await page.mouse.click(8, Math.round(page.viewportSize().height - 8));
    await page.waitForTimeout(200);
    check(
      tag + ' click outside closes',
      (await button.getAttribute('aria-expanded')) === 'false' &&
        (await page.locator('#sidemenu').isHidden()),
    );
    await button.click();
    await page.waitForTimeout(200);
    await button.click();
    await page.waitForTimeout(200);
    check(tag + ' button toggles closed', await page.locator('#sidemenu').isHidden());
    await page.keyboard.press('Tab');
    await button.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    check(tag + ' keyboard opens', await page.locator('#sidemenu').isVisible());
    check(
      tag + ' keyboard open focuses the first link',
      await page.evaluate(() => document.activeElement === document.querySelector('#sidemenu a')),
    );
    check(
      tag + ' 0 policy violations',
      ((await page.evaluate(() => window.__csp)) ?? []).length === 0,
    );
    const realErrors = errors.filter(text => !text.startsWith('Transition was aborted'));
    check(tag + ' 0 page errors', realErrors.length === 0, realErrors.join(' | '));
    await page.locator('#sidemenu a').first().click({ noWaitAfter: true });
    await page.waitForURL(url => url.pathname === '/', { timeout: 8000 }).catch(() => {});
    check(
      tag + ' first link navigates to the front page',
      new URL(page.url()).pathname === '/',
      page.url(),
    );
    await context.close();
  }
  await browser.close();
};

(async () => {
  await run('chromium', chromium, { viewport: { width: 1440, height: 900 } }, 'desk');
  await run('webkit', webkit, { ...devices['iPhone 14'] }, 'iphone');
  await run(
    'chromium',
    chromium,
    { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true },
    '320',
  );
  console.log(`site_menu: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
