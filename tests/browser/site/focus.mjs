import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/$/, '');
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const TEARDOWN =
  /Importing a module script failed|ViewTransition|Transition was skipped|Loading was canceled/;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const fresh = async (browser, options, tag) => {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(() => {
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-herold', '1');
    localStorage.setItem('bmo-holger-hej', '1');
    localStorage.setItem('bmo-lulu', '1');
    localStorage.setItem('bmo-vogter', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    sessionStorage.setItem('bmo-nyhed-vist', '1');
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => !TEARDOWN.test(e.message) && errors.push(e.message.slice(0, 200)));
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await sleep(1800);
  page.tag = tag;
  page.errors = errors;
  return { context, page };
};

const ringOn = page =>
  page.evaluate(() => {
    const seen = [];
    for (const element of document.querySelectorAll(':focus-visible')) {
      const style = getComputedStyle(element);
      if (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0)
        seen.push(element.className || element.tagName);
    }
    const tip = document.querySelector('.mini .mode:focus-visible');
    return seen.join(',') + (tip ? ' tooltip:' + tip.className : '');
  });

const focusedClass = page =>
  page.evaluate(() => {
    const element = document.activeElement;
    return element === document.body ? 'body' : element.className || element.tagName;
  });

const stand = (page, selector) =>
  page.evaluate(selector => {
    const stops = [...document.querySelectorAll('.univers-kort .uk')];
    const index = stops.indexOf(document.querySelector(selector));
    return import('/assets/js/street/street.js').then(module => module.walkTo(index));
  }, selector);

const press = (page, phone, selector) =>
  phone ? page.locator(selector).tap() : page.locator(selector).click();

const holger = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options, tag);
  await stand(page, '.park-ven');
  await sleep(2400);
  await press(page, phone, '.park-ven');
  await page.waitForSelector('.dialogue');
  await sleep(900);
  await page.keyboard.press('Escape');
  await sleep(500);
  check(
    `${tag} Holger: Escape after a click leaves no ring`,
    (await ringOn(page)) === '',
    await ringOn(page),
  );
  check(`${tag} Holger: no errors`, page.errors.length === 0, page.errors.join('|'));
  await context.close();
};

const placesChip = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options, tag);
  await press(page, phone, '.by-chip');
  await sleep(500);
  await page.keyboard.press('Escape');
  await sleep(400);
  check(
    `${tag} chip list: Escape after a click leaves no ring`,
    (await ringOn(page)) === '',
    await ringOn(page),
  );
  if (browser.browserType().name() !== 'chromium') return context.close();
  await press(page, phone, '.by-chip');
  await sleep(400);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await sleep(400);
  check(
    `${tag} chip list: after Tab, Escape gives focus back to the chip`,
    (await focusedClass(page)).includes('by-chip'),
    await focusedClass(page),
  );
  await context.close();
};

const newsletter = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options, tag);
  await press(page, phone, '.brev');
  await page.waitForSelector('#nyhed:not([hidden])');
  await sleep(900);
  await page.keyboard.press('Escape');
  await sleep(700);
  check(
    `${tag} newsletter: Escape after a click leaves no ring`,
    (await ringOn(page)) === '',
    await ringOn(page),
  );
  check(
    `${tag} newsletter: focus is not parked on the envelope`,
    !(await focusedClass(page)).includes('brev'),
    await focusedClass(page),
  );
  if (!phone) {
    await page.locator('.brev').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('#nyhed:not([hidden])');
    await sleep(900);
    await page.keyboard.press('Escape');
    await sleep(700);
    check(
      `${tag} newsletter: opened by keyboard, Escape gives focus back to the envelope`,
      (await focusedClass(page)).includes('brev'),
      await focusedClass(page),
    );
  }
  await context.close();
};

const pirate = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options, tag);
  await press(page, phone, '.pol');
  await sleep(1500);
  await page.locator('.pirat-ind').scrollIntoViewIfNeeded();
  await press(page, phone, '.pirat-ind');
  await sleep(900);
  await page.keyboard.press('Escape');
  await sleep(300);
  const during = await page.evaluate(() => {
    const element = document.activeElement;
    return {
      ring: Boolean(document.querySelector('.pirat-lyd:focus-visible')),
      onMute: element.classList.contains('pirat-lyd'),
    };
  });
  check(
    `${tag} pirate video: no ring on the mute button during the fade`,
    !during.ring && !during.onMute,
    JSON.stringify(during),
  );
  await context.close();
};

const walking = async (browser, options, tag) => {
  const { context, page } = await fresh(browser, options, tag);
  await page.locator('.univers-kort .uk').nth(1).focus();
  await page.keyboard.press('ArrowRight');
  await sleep(900);
  await page.keyboard.press('ArrowRight');
  await sleep(900);
  const state = await page.evaluate(() => ({
    inStrip: Boolean(document.activeElement.closest('.univers-kort')),
    ring: Boolean(document.querySelector('.univers-kort :focus-visible')),
  }));
  check(
    `${tag} walking: arrows leave no focus on the house left behind`,
    !state.inStrip && !state.ring,
    JSON.stringify(state),
  );
  await context.close();
};

const sideMenu = async (browser, options, tag, phone) => {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(() => {
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    sessionStorage.setItem('bmo-nyhed-vist', '1');
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/indeks/`);
  await page.waitForSelector('.sm-knap');
  await sleep(1200);
  await press(page, phone, '.sm-knap');
  await sleep(400);
  await page.keyboard.press('Escape');
  await sleep(300);
  const left = await page.evaluate(() => {
    const element = document.querySelector('.sm-knap');
    const style = getComputedStyle(element);
    return {
      open: element.getAttribute('aria-expanded'),
      ring: element.matches(':focus-visible') && style.outlineStyle !== 'none',
    };
  });
  check(
    `${tag} side menu: Escape after a click closes it with no ring`,
    left.open === 'false' && !left.ring,
    JSON.stringify(left),
  );
  await context.close();
};

const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));
const games = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options, tag);
  await stand(page, '.h-kasino');
  await sleep(2400);
  await press(page, phone, 'button[data-gade="#spil"]');
  await filmOver(page);
  await sleep(1600);
  await press(page, phone, '.gm[data-spil="slange"]');
  await sleep(3500);
  await press(page, phone, '.x');
  await sleep(500);
  await press(page, phone, '.quit');
  await sleep(2600);
  check(
    `${tag} games: back to the list leaves no ring`,
    (await ringOn(page)) === '',
    `${await ringOn(page)} ${await focusedClass(page)}`,
  );
  await context.close();
};

const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const wanted = runs => runs.filter(run => !only || only.includes(run.name));

(async () => {
  const phone = { ...devices['iPhone 13'] };
  const desktop = { viewport: { width: 1440, height: 900 } };
  const chrome = await chromium.launch();
  for (const run of wanted([holger, placesChip, newsletter, pirate, games, walking, sideMenu]))
    await run(chrome, desktop, 'chromium 1440', false);
  await chrome.close();
  const safari = await webkit.launch();
  for (const run of wanted([holger, placesChip, newsletter, pirate, games, sideMenu])) {
    await run(safari, desktop, 'webkit 1440', false);
    await run(safari, phone, 'webkit iphone', true);
  }
  await safari.close();
  console.log(`fokus_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
