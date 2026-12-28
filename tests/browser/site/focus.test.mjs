import { setTimeout as sleep } from 'node:timers/promises';
import { filmOver } from '../../support/town/house-film.mjs';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite, wanted } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';
import { press, walkToDoor } from '../../support/town/walk.mjs';

const BASE = await siteAddress();

const { check, finish } = createSuite();

const fresh = async (browser, options, tag) => {
  const { context, page, troubles } = await openVisitor(browser, BASE, {
    device: { ...options, serviceWorkers: 'block' },
    store: { 'bmo-herold': '1' },
  });
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await sleep(1800);
  page.tag = tag;
  page.errors = troubles;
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

const holger = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options, tag);
  await walkToDoor(page, '.park-ven');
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
  const { context, page } = await openVisitor(browser, BASE, {
    device: { ...options, serviceWorkers: 'block' },
  });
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

const games = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options, tag);
  await walkToDoor(page, '.h-kasino');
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

const tabInPause = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options, tag);
  await walkToDoor(page, '.h-kasino');
  await sleep(2400);
  await press(page, phone, 'button[data-gade="#spil"]');
  await filmOver(page);
  await sleep(1600);
  await press(page, phone, '.gm[data-spil="slange"]');
  await sleep(2500);
  await press(page, phone, '.x');
  await sleep(300);
  const seen = [];
  for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    seen.push(
      await page.evaluate(() =>
        document.activeElement.closest('.pause') ? document.activeElement.textContent : 'outside',
      ),
    );
  }
  check(
    `${tag} pause: Tab goes round inside the card`,
    seen.join() === 'Afslut,Fortsæt,Afslut,Fortsæt,Afslut,Fortsæt',
    seen.join(),
  );
  await context.close();
};

const chosen = runs => runs.filter(run => wanted(run.name));

const phone = { ...devices['iPhone 13'] };
const desktop = { viewport: { width: 1440, height: 900 } };
const chrome = await chromium.launch();
for (const run of chosen([
  holger,
  placesChip,
  newsletter,
  pirate,
  games,
  tabInPause,
  walking,
  sideMenu,
]))
  await run(chrome, desktop, 'chromium 1440', false);
await chrome.close();
const safari = await webkit.launch();
for (const run of chosen([holger, placesChip, newsletter, pirate, games, tabInPause, sideMenu])) {
  await run(safari, desktop, 'webkit 1440', false);
  await run(safari, phone, 'webkit iphone', true);
}
await safari.close();
finish();
