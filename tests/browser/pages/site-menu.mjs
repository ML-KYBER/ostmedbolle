import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8796').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'natbyg');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const PAGES = [
  ['boersen', '/boersen/', 'Bollebørsen', '.tavle, #tavle'],
  ['galaksen', '/galaksen/', 'Bollegalaksen', '#galakse'],
  ['taarnet', '/taarnet/', 'Bolletårnet', '#laerred'],
  ['bydel', '/bydel/', 'Bydelskampen', '#tavle'],
  ['bag', '/bag/', 'Bollesimulatoren', '#bag'],
  ['horoskop', '/horoskop/', 'Bollehoroskopet', '#horo'],
];
const EXPECTED = [
  ['Forsiden', '/'],
  ['Bollekortet', '/kort/'],
  ['Bollebørsen', '/boersen/'],
  ['Bollegalaksen', '/galaksen/'],
  ['Bolletårnet', '/taarnet/'],
  ['Bollehavet', '/havet/'],
  ...(Date.now() < Date.UTC(2026, 11, 25, 23) ? [['Bollejulekalenderen', '/jul/']] : []),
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
  if (slug === 'bag') {
    const start = '.dialogue:not(.ud) .dialogue-knap[data-valg="start"]';
    await page.waitForSelector(start, { timeout: 20000 });
    await page.click(start);
    await page.waitForSelector('.dialogue', { state: 'detached', timeout: 8000 });
  }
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
    const edge = await page
      .locator('.topbar')
      .evaluate(node => parseFloat(getComputedStyle(node).paddingRight));
    const logo = await page.locator('.hjem').boundingBox();
    const besideLogo = slug === 'bag' && page.viewportSize().width < 768;
    check(
      tag + (besideLogo ? ' button sits top left beside the logo' : ' button sits top right'),
      (besideLogo
        ? box.x >= logo.x + logo.width && box.x - (logo.x + logo.width) < 40
        : Math.abs(bar.x + bar.width - edge - (box.x + box.width)) < 40) &&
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
    check(tag + ' every entry', items.length === EXPECTED.length, JSON.stringify(items));
    check(
      tag + ' menu ends on the screen',
      await page
        .locator('#sidemenu')
        .evaluate(card => card.getBoundingClientRect().bottom <= innerHeight),
    );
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
      check(
        tag +
          (slug === 'bag'
            ? ' card is wide enough to read on phones'
            : ' card spans the width on phones'),
        card.width >= (slug === 'bag' ? 200 : vw - 40),
        JSON.stringify(card),
      );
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
      const stem = `${slug === 'boersen' ? 'sidemenu-boersen' : slug === 'taarnet' ? 'sidemenu-taarnet' : 'sidemenu-galaksen'}`;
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

const bagDialogue = async (engine, browserType) => {
  const browser = await browserType.launch();
  for (const [width, height] of [
    [390, 844],
    [320, 640],
  ]) {
    for (const mode of ['touch', 'keyboard']) {
      const tag = `${engine} bag ${width}x${height} ${mode} with the opening dialogue`;
      const options =
        engine === 'webkit'
          ? { ...devices['iPhone 14'], viewport: { width, height }, screen: { width, height } }
          : { viewport: { width, height }, isMobile: true, hasTouch: true };
      const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
      await context.addInitScript(() =>
        localStorage.setItem(
          'bmo-samtykke',
          JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }),
        ),
      );
      const page = await context.newPage();
      await page.goto(`${BASE}/bag/`);
      await page.waitForSelector('.dialogue-knap[data-valg="start"]', { timeout: 20000 });
      await page.waitForFunction(
        () => document.querySelector('.dialogue-rest')?.textContent === '',
        null,
        { timeout: 8000 },
      );
      await page.waitForTimeout(500);
      const button = page.locator('.sm-knap');
      if (mode === 'touch') await button.tap();
      else {
        await page.keyboard.press('Tab');
        await button.focus();
        await page.keyboard.press('Enter');
      }
      await page.waitForTimeout(400);
      const stack = await page.evaluate(() => {
        const card = document.querySelector('#sidemenu').getBoundingClientRect();
        const box = document.querySelector('.dialogue').getBoundingClientRect();
        const left = Math.max(card.left, box.left) + 4;
        const right = Math.min(card.right, box.right) - 4;
        const top = Math.max(card.top, box.top) + 2;
        const bottom = Math.min(card.bottom, box.bottom) - 2;
        const meet = right > left && bottom > top;
        const points = [];
        for (let i = 0; i <= 4; i++)
          for (let j = 0; j <= 4; j++)
            points.push([
              card.left + 18 + ((card.width - 36) * i) / 4,
              card.top + 18 + ((card.height - 36) * j) / 4,
            ]);
        return {
          meet,
          onTop: points.every(([x, y]) => document.elementFromPoint(x, y)?.closest('#sidemenu')),
          rows: points.filter(([x, y]) => !document.elementFromPoint(x, y)?.closest('#sidemenu')),
        };
      });
      check(
        `${tag}: the Menu card sits above the dialogue at every point`,
        stack.onTop,
        JSON.stringify(stack),
      );
      if (width === 320)
        check(
          `${tag}: the card and the dialogue do overlap here`,
          stack.meet,
          JSON.stringify(stack),
        );
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      const after = await page.evaluate(() => ({
        expanded: document.querySelector('.sm-knap').getAttribute('aria-expanded'),
        onButton: document.activeElement === document.querySelector('.sm-knap'),
        dialogue: Boolean(document.querySelector('.dialogue:not(.ud)')),
        startShown: !document.querySelector('#start').hidden,
        inDialogue: Boolean(document.activeElement?.closest('.dialogue, #fase-aaben')),
      }));
      check(`${tag}: Escape closes the Menu`, after.expanded === 'false', JSON.stringify(after));
      check(
        `${tag}: Escape returns focus to the Menu button`,
        after.onButton && !after.inDialogue,
        JSON.stringify(after),
      );
      check(
        `${tag}: Escape with the Menu open leaves the dialogue alone`,
        after.dialogue && !after.startShown,
        JSON.stringify(after),
      );
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      const closed = await page.evaluate(() => ({
        dialogue: Boolean(document.querySelector('.dialogue:not(.ud)')),
        startShown: !document.querySelector('#start').hidden,
      }));
      check(
        `${tag}: a second Escape, with the Menu shut, closes the dialogue`,
        !closed.dialogue && closed.startShown,
        JSON.stringify(closed),
      );
      await context.close();
    }
  }
  await browser.close();
};

const calendarEntry = async () => {
  const browser = await chromium.launch();
  for (const [when, listed] of [
    ['2026-12-25T23:59:59+01:00', true],
    ['2026-12-26T00:00:01+01:00', false],
  ]) {
    const page = await browser.newPage();
    await page.clock.setFixedTime(new Date(when));
    await page.goto(`${BASE}/horoskop/`);
    await page.waitForSelector('#sidemenu', { state: 'attached' });
    const names = await page.$$eval('#sidemenu a', links =>
      links.map(link => link.textContent.trim()),
    );
    check(
      `${when}: the menu ${listed ? 'still has' : 'no longer has'} the calendar`,
      names.includes('Bollejulekalenderen') === listed && names.includes('Bolletårnet'),
      names.join(),
    );
    await page.close();
  }
  await browser.close();
};

(async () => {
  await calendarEntry();
  await run('chromium', chromium, { viewport: { width: 1440, height: 900 } }, 'desk');
  await run('webkit', webkit, { ...devices['iPhone 14'] }, 'iphone');
  await run(
    'chromium',
    chromium,
    { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true },
    '320',
  );
  await bagDialogue('chromium', chromium);
  await bagDialogue('webkit', webkit);
  console.log(`site_menu: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
