import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8793').replace(/\/$/, '');
let ok = 0,
  fail = 0;
const check = (name, pass, info = '') => {
  if (pass) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const init = `
  window.__vt = undefined;
  addEventListener('pagereveal', e => { window.__vt = e.viewTransition ? [...e.viewTransition.types] : null; });
  addEventListener('pagehide', () => { window.__vt = undefined; });
  addEventListener('DOMContentLoaded', () => { window.__dor = document.documentElement.classList.contains('fra-dor'); });
  try { if (!localStorage.getItem('bmo-rum')) localStorage.setItem('bmo-rum', '1'); localStorage.setItem('bmo-by', '1'); localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() })); } catch (e) {}
`;
const open = async (browser, options) => {
  const context = await browser.newContext(options);
  await context.addInitScript(init);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 120)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 120)));
  return { context, page, errors };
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

const pages = async (browser, label, options, full) => {
  const { context, page, errors } = await open(browser, options);
  await page.goto(`${BASE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    document.documentElement.classList.add('glider');
    scrollTo(0, document.querySelector('.gade').getBoundingClientRect().top + scrollY);
  });
  await page.waitForTimeout(600);
  let back = await nav(page, () => page.click('a[href="bag/"]'), 'tilbage');
  let types = await vt(page);
  const cleared = await page
    .waitForFunction(() => !document.documentElement.classList.contains('fra-dor'), null, {
      timeout: 4000,
    })
    .then(
      () => true,
      () => false,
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
  types = await vt(page);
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
    await page.evaluate(() => {
      document.documentElement.classList.add('glider');
      scrollTo(0, document.querySelector('.gade').getBoundingClientRect().top + scrollY);
    });
    await page.waitForTimeout(600);
    await nav(page, () => page.click('a[href="horoskop/"]'));
    await page.click('.sm-knap');
    await page.waitForTimeout(400);
    await nav(page, () => page.click('#sidemenu a[href="/taarnet/"]'));
    back = await nav(page, () => page.goBack(), 'tilbage');
    types = await vt(page);
    check(
      `${label} browser tilbage fra taarnet til horoskop: tilbage`,
      back,
      JSON.stringify(types) + ' ' + back,
    );
    await page.goto(`${BASE}/kort/`);
    await page.waitForSelector('html.klar', { timeout: 20000 });
    await page.waitForTimeout(800);
    await page.click(options.isMobile ? '#merek-mobil' : '#merek');
    await page.waitForTimeout(1000);
    let ark = await nav(
      page,
      () =>
        page.locator('#sted :is(button, a)').filter({ hasText: 'Bolleindekset' }).first().click(),
      'ark',
    );
    types = await vt(page);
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
  }
  check(`${label} sider: ingen fejl`, errors.length === 0, errors.join(' | '));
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
  const { context, page, errors } = await open(browser, options);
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
  check(`${label} spil: ingen fejl`, errors.length === 0, errors.join(' | '));
  await context.close();
};

(async () => {
  const chrome = await chromium.launch({
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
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
  console.log(`side_overgang: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
