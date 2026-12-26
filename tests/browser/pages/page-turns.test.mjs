import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';
import { comesTrue } from '../../support/comes-true.mjs';

const BASE = await siteAddress();

const { check, finish } = createSuite();

const watchTurns = () => {
  window.__vt = undefined;
  addEventListener('pagereveal', e => {
    window.__vt = e.viewTransition ? [...e.viewTransition.types] : null;
  });
  addEventListener('pagehide', () => {
    window.__vt = undefined;
  });
  addEventListener('DOMContentLoaded', () => {
    window.__dor = document.documentElement.classList.contains('fra-dor');
  });
};

const open = async (browser, device) => {
  const visitor = await openVisitor(browser, BASE, { device });
  await visitor.context.addInitScript(watchTurns);
  return visitor;
};

const vt = page => page.evaluate(() => window.__vt);

const nav = async (page, action, type) => {
  await Promise.all([page.waitForEvent('load'), action()]);
  let seen = false;
  for (let i = 0; i < 16; i++) {
    if (
      type &&
      (await page
        .evaluate(t => document.documentElement.matches(`:active-view-transition-type(${t})`), type)
        .catch(() => false))
    )
      seen = true;
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(400);
  return seen;
};

const runningNames = (page, selector) =>
  page.evaluate(sel => {
    const el = sel ? document.querySelector(sel) : document;
    return el
      .getAnimations()
      .filter(a => a.playState === 'running')
      .map(a => a.animationName || a.transitionProperty || '');
  }, selector);

const scrollToStreet = async page => {
  await page.evaluate(() => {
    document.documentElement.classList.add('glider');
    scrollTo(0, document.querySelector('.gade').getBoundingClientRect().top + scrollY);
  });
  await page.waitForTimeout(600);
};

const historyAndMap = async (page, label) => {
  await nav(page, () => page.click('a[href="horoskop/"]'));
  await page.click('.sm-knap');
  await page.waitForTimeout(400);
  await nav(page, () => page.click('#sidemenu a[href="/taarnet/"]'));
  const back = await nav(page, () => page.goBack(), 'tilbage');
  const types = await vt(page);
  check(
    `${label} browser tilbage fra taarnet til horoskop: tilbage`,
    back,
    JSON.stringify(types) + ' ' + back,
  );
};

const mapToStory = async (page, label, options) => {
  await page.goto(`${BASE}/kort/`);
  await page.waitForSelector('html.klar', { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.click(options.isMobile ? '#merek-mobil' : '#merek');
  await page.waitForTimeout(1000);
  let ark = await nav(
    page,
    () => page.locator('#sted :is(button, a)').filter({ hasText: 'Bolleindekset' }).first().click(),
    'ark',
  );
  let types = await vt(page);
  check(
    `${label} kort til indekset: historien stiger`,
    Array.isArray(types) && !ark,
    JSON.stringify(types) + ' ' + ark,
  );
  ark = await nav(page, () => page.goBack(), 'ark');
  types = await vt(page);
  check(`${label} indekset tilbage til kortet: ark`, ark, JSON.stringify(types) + ' ' + ark);
  await page.goto(`${BASE}/bag/`, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  await page.click('.sm-knap');
  await page.waitForTimeout(400);
  ark = await nav(page, () => page.click('#sidemenu a[href="/kort/"]'), 'ark');
  types = await vt(page);
  check(
    `${label} bag til kortet: skubbes ind`,
    Array.isArray(types) && !ark,
    JSON.stringify(types) + ' ' + ark,
  );
};

const pages = async (browser, label, options, full) => {
  const { context, page, troubles } = await open(browser, options);
  await page.goto(`${BASE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  await scrollToStreet(page);
  let back = await nav(page, () => page.click('a[href="bag/"]'), 'tilbage');
  const cleared = await comesTrue(
    page.waitForFunction(() => !document.documentElement.classList.contains('fra-dor'), null, {
      timeout: 4000,
    }),
  );
  const door = await page.evaluate(cleared => [window.__dor, !cleared], cleared);
  check(
    `${label} forside til bag gennem doeren: siden toner frem`,
    door[0] === true && door[1] === false && !back,
    JSON.stringify(door) + ' ' + back,
  );
  const logoName = await page.evaluate(
    () => getComputedStyle(document.querySelector('.topbar .hjem')).viewTransitionName,
  );
  check(`${label} bag: logoet hedder bmo-logo`, logoName === 'bmo-logo', logoName);
  await page.click('.sm-knap');
  await page.waitForTimeout(400);
  back = await nav(page, () => page.click('#sidemenu a[href="/boersen/"]'), 'tilbage');
  let types = await vt(page);
  check(
    `${label} bag til boersen via menuen: skubbes ind`,
    Array.isArray(types) && !back,
    JSON.stringify(types) + ' ' + back,
  );
  await page.evaluate(() => localStorage.setItem('bmo-rum', '4'));
  await nav(page, () => page.click('.hjem'));
  types = await vt(page);
  check(`${label} boersen til forsiden: sideovergang`, Array.isArray(types), JSON.stringify(types));
  const home = await page.evaluate(() => ({
    welcome: document.documentElement.classList.contains('velkomst'),
  }));
  check(`${label} forsiden fra en side: ingen velkomst`, !home.welcome, JSON.stringify(home));
  if (full) {
    await scrollToStreet(page);
    await historyAndMap(page, label);
    await mapToStory(page, label, options);
  }
  check(`${label} sider: ingen fejl`, troubles.length === 0, troubles.join(' | '));
  await context.close();
};

const calm = async (browser, label, options) => {
  const { context, page } = await open(browser, { ...options, reducedMotion: 'reduce' });
  await page.goto(`${BASE}/bag/`, { waitUntil: 'load' });
  await page.waitForTimeout(500);
  await Promise.all([page.waitForEvent('load'), page.click('.hjem')]);
  const names = await runningNames(page, '');
  check(
    `${label} reduceret bevaegelse: ingen sideovergang`,
    !names.some(n => /side-|historie|vt-/.test(n)),
    names.join(','),
  );
  await context.close();
};

const game = async (browser, label, options) => {
  const { context, page, troubles } = await open(browser, options);
  await page.goto(`${BASE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  await page.click('.play');
  await page.waitForTimeout(1300);
  await page.click('.gm[data-spil="fang"]');
  await page.waitForTimeout(120);
  const framed = await page.evaluate(() =>
    document.documentElement.classList.contains('spilscene'),
  );
  const mainNames = await runningNames(page, framed ? '.kasino-gardin' : 'main');
  check(
    `${label} spil start: ${framed ? 'gardinerne glider ind' : 'siden traekker sig tilbage'}`,
    framed
      ? mainNames.includes('width')
      : mainNames.includes('scale') && mainNames.includes('opacity'),
    mainNames.join(','),
  );
  await page.waitForTimeout(1500);
  await page.click('.x');
  await page.waitForTimeout(120);
  const pauseNames = await runningNames(page, '.pause');
  const cardNames = await runningNames(page, '.pause .card');
  check(
    `${label} pause: dugen og kortet animerer ind`,
    pauseNames.includes('dug-ind') &&
      cardNames.includes('kort-op') &&
      cardNames.includes('pl-land'),
    pauseNames.join(',') + ' / ' + cardNames.join(','),
  );
  await page.waitForTimeout(900);
  await page.click('.quit');
  await page.waitForTimeout(1400);
  const back = await page.evaluate(() => ({
    playing: document.documentElement.classList.contains('playing'),
    scale: getComputedStyle(document.querySelector('main')).scale,
    opacity: getComputedStyle(document.querySelector('main')).opacity,
  }));
  check(
    `${label} afslut: siden er tilbage`,
    !back.playing && back.scale === 'none' && back.opacity === '1',
    JSON.stringify(back),
  );
  check(`${label} spil: ingen fejl`, troubles.length === 0, troubles.join(' | '));
  await context.close();
};

const chrome = await chromium.launch();
const desktop = { viewport: { width: 1440, height: 900 } };
await pages(chrome, 'chromium', desktop, true);
await calm(chrome, 'chromium', desktop);
await game(chrome, 'chromium', desktop);
await chrome.close();
const safari = await webkit.launch();
const phone = { ...devices['iPhone 13'] };
await pages(safari, 'webkit iPhone', phone, true);
await calm(safari, 'webkit iPhone', phone);
await game(safari, 'webkit iPhone', phone);
await safari.close();
finish();
