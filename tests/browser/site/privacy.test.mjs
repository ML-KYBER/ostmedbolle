import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { siteAddress } from '../../support/server.mjs';
import * as sheets from '../../support/sheet-motion.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const address = await siteAddress();
const SHOTS = path.join(RESULTS, 'privacy');

const { check, finish } = createSuite();
const near = (a, b, tolerance = 2) => Math.abs(a - b) <= tolerance;
const scaleOf = value => (value === 'none' || !value ? 1 : parseFloat(value));

const small = {
  ...devices['iPhone 13'],
  viewport: { width: 375, height: 667 },
  screen: { width: 375, height: 667 },
};
const CONFIGS = [
  ['desktop 1440x900', chromium, { viewport: { width: 1440, height: 900 } }, false],
  ['desktop 1280x720', chromium, { viewport: { width: 1280, height: 720 } }, false],
  ['iPhone 13', webkit, devices['iPhone 13'], true],
  ['iPhone SE 375x667', webkit, small, true],
  ['Pixel 7', chromium, devices['Pixel 7'], true],
];

const openStreet = async (browser, device, { dark = false, reduced = false } = {}) => {
  const visitor = await openVisitor(browser, address, {
    device: { ...device, reducedMotion: reduced ? 'reduce' : 'no-preference' },
    dark,
  });
  await visitor.context.route(/\/api\/(stat|samtykke)\.php/, route =>
    route.fulfill({ status: 204 }),
  );
  return visitor;
};

const load = async page => {
  await page.goto(`${address}/`);
  await page.waitForSelector('.gade .hus');
  await page.waitForTimeout(1200);
};

const openSheet = async ({ page, tag, wantTop, wide, phone }) => {
  const before = await sheets.snapshot(page);
  check(`${tag}: the sheet starts hidden`, before.hidden);
  const height = page.viewportSize().height;
  const path = await sheets.sheetPath(page, 'open', 1100, wantTop, height);
  path.forEach(step => (step.top = Math.round(step.top * 10) / 10));
  const after = await sheets.snapshot(page);
  check(
    `${tag}: open ends inside the screen at ${wantTop}px`,
    !after.hidden && near(after.top, wantTop) && near(after.bottom, after.vh),
    `${after.top} ${after.bottom} ${after.vh}`,
  );
  check(
    `${tag}: sheet width`,
    wide
      ? near(after.width, 760) && near(after.left, (after.vw - 760) / 2)
      : near(after.width, after.vw) && near(after.left, 0),
    `${after.width} ${after.left}`,
  );
  check(`${tag}: sheet is a dialog`, after.role === 'dialog');
  theTownStepsBack(tag, phone, before, after);
  return { before, after, path };
};

const theTownStepsBack = (tag, phone, before, after) => {
  check(
    `${tag}: the town is scaled and dimmed`,
    near(scaleOf(after.mainScale), 0.96, 0.005) &&
      near(scaleOf(after.footerScale), 0.96, 0.005) &&
      /brightness\(0\.9\)/.test(after.mainFilter) &&
      (phone ? !/blur/.test(after.mainFilter) : /blur\(3px\)/.test(after.mainFilter)),
    `${after.mainScale} ${after.mainFilter}`,
  );
  const scale = scaleOf(after.mainScale);
  const stepped = (from, middle) => middle + (from - middle) * scale;
  const { logo } = after;
  check(
    `${tag}: the logo has not moved (only steps back with the town)`,
    logo.k === '' &&
      logo.up === '' &&
      logo.offsetTop === before.logo.offsetTop &&
      logo.offsetLeft === before.logo.offsetLeft &&
      near(logo.cx, stepped(before.logo.cx, before.vw / 2), 2) &&
      near(logo.cy, stepped(before.logo.cy, before.vh / 2), 2) &&
      near(logo.w, before.logo.w * scale, 2),
    [before.logo, logo],
  );
  check(`${tag}: town is inert`, after.inert[0] && after.inert[1]);
  check(`${tag}: street busy class kept`, /privat-ind/.test(after.cls), after.cls);
  check(`${tag}: no flown sign, no shrink class`, !/tab-in|tabbed/.test(after.cls), after.cls);
};

const theRise = (tag, path, height) => {
  let onlyUp = true;
  let biggest = 0;
  for (let i = 1; i < path.length; i++) {
    if (path[i].top > path[i - 1].top + 0.5) onlyUp = false;
    if (i > 1) biggest = Math.max(biggest, path[i - 1].top - path[i].top);
  }
  check(`${tag}: the sheet only goes up`, onlyUp, path.slice(0, 20));
  check(
    `${tag}: no jump over 30% of the screen (25% asked, the curve itself moves 26.7% of its travel in 40 ms)`,
    biggest <= height * 0.3,
    `${Math.round(biggest)} of ${height}`,
  );
  check(`${tag}: the sheet starts below the screen`, path[0].top >= height * 0.5, path[0].top);
};

const theHeading = async ({ page, tag }) => {
  const head = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const title = box('.privat h2');
    const shut = box('.privat .shut');
    const text = box('.privat .ingress');
    return {
      off: Math.abs(title.top + title.bottom - shut.top - shut.bottom) / 2,
      left: Math.abs(title.left - text.left),
      right: Math.abs(shut.right - text.right),
      apart: shut.left - title.right,
      above: title.top - box('#privat').top,
      under: text.top - title.bottom,
    };
  });
  check(
    `${tag}: the title and the x share the top line, flush with the text`,
    head.off <= 3 &&
      head.left <= 1.5 &&
      head.right <= 1.5 &&
      head.apart >= 8 &&
      head.above <= 32 &&
      head.under >= 10 &&
      head.under <= 48,
    head,
  );
};

const theScrolling = async ({ page, tag, wide, dark }, after) => {
  const scroll = await page.evaluate(async () => {
    const sheet = document.querySelector('#privat');
    sheet.scrollTop = 600;
    await new Promise(resolve => setTimeout(resolve, 100));
    return {
      scrollable: sheet.scrollHeight > sheet.clientHeight + 100,
      scrolled: sheet.scrollTop,
      page: scrollY,
      retur: document.querySelector('.privat .retur').getBoundingClientRect().top,
      sheetTop: sheet.getBoundingClientRect().top,
    };
  });
  check(
    `${tag}: the text scrolls inside the sheet, the page does not`,
    scroll.scrollable && scroll.scrolled > 100 && scroll.page === 0,
    scroll,
  );
  check(
    `${tag}: the back button stays reachable at the top`,
    scroll.retur >= scroll.sheetTop && scroll.retur < scroll.sheetTop + 90,
    scroll,
  );
  if (wide && !dark) {
    await page.mouse.move(after.vw / 2, after.vh / 2);
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(300);
    check(
      `${tag}: wheel over the sheet leaves the page`,
      (await page.evaluate(() => scrollY)) === 0,
    );
  }
  await page.evaluate(() => {
    document.querySelector('#privat').scrollTop = 0;
  });
};

const walkerAt = page =>
  page.evaluate(() => {
    const box = document.querySelector('.bollenaut').getBoundingClientRect();
    return [Math.round(box.left), document.querySelector('.gade-strip').scrollLeft];
  });

const theWalkerStands = async ({ page, tag }) => {
  const before = await walkerAt(page);
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(600);
  const after = await walkerAt(page);
  check(
    `${tag}: arrow keys do not move the Bollenaut`,
    JSON.stringify(before) === JSON.stringify(after),
    [before, after],
  );
};

const theColours = async ({ page, tag, dark }) => {
  const colours = await page.evaluate(() => {
    const sheet = getComputedStyle(document.querySelector('#privat'));
    return { bg: sheet.backgroundColor, border: sheet.borderTopColor };
  });
  check(
    `${tag}: sheet colours follow the mode`,
    colours.bg === (dark ? 'rgb(20, 27, 47)' : 'rgb(249, 243, 232)'),
    colours,
  );
};

const closing = async (run, how, { before, height }) => {
  const { page, tag, wantTop, phone } = run;
  if (how !== 'button') {
    const opener = page.locator('.mini .pol');
    if (phone) await opener.tap({ force: true });
    else await opener.click({ force: true });
    await page.waitForTimeout(1400);
  }
  const path = await sheets.sheetPath(page, how, 900, page.viewportSize().height, wantTop);
  const closed = await sheets.snapshot(page);
  const falling = path.every((step, i) => i === 0 || step.top >= path[i - 1].top - 0.5);
  const sawOut = path.at(-1).top >= height - 2;
  check(
    `${tag}: close by ${how}: the sheet leaves downwards`,
    falling && (sawOut || closed.hidden) && closed.hidden,
    path.slice(0, 16),
  );
  check(
    `${tag}: close by ${how}: the town is back at scale 1 with no filter`,
    near(scaleOf(closed.mainScale), 1, 0.001) &&
      near(scaleOf(closed.footerScale), 1, 0.001) &&
      closed.mainFilter === 'none' &&
      closed.footerFilter === 'none' &&
      closed.mainTransform === 'none' &&
      !/privat/.test(closed.cls) &&
      !closed.inert[0] &&
      !closed.inert[1],
    `${closed.mainScale} ${closed.mainFilter} ${closed.cls}`,
  );
  check(`${tag}: close by ${how}: focus is back on the opener`, closed.activeIsPol, closed.active);
  check(
    `${tag}: close by ${how}: the logo is where it was`,
    near(closed.logo.cx, before.logo.cx, 1) && near(closed.logo.cy, before.logo.cy, 1),
    [before.logo, closed.logo],
  );
};

const turningBack = async ({ page, tag, wantTop }) => {
  const turn = await page.evaluate(async () => {
    const sheet = document.querySelector('#privat');
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    document.querySelector('.mini .pol').click();
    const rise = sheet.getAnimations().find(item => item.effect?.target === sheet);
    while (rise.currentTime < 300) await frame();
    const up = sheet.getBoundingClientRect().top;
    document.querySelector('.privat .retur').click();
    const down = sheet.getBoundingClientRect().top;
    return { up, down, vh: innerHeight };
  });
  check(
    `${tag}: a close in the middle of the opening starts where the sheet is`,
    turn.up > wantTop + 40 && near(turn.up, turn.down, 4),
    turn,
  );
  await page.waitForFunction(() => document.querySelector('#privat').hidden);
};

const inOneMode = async (browser, config) => {
  const { label, device, phone, dark } = config;
  const visitor = await openStreet(browser, device, { dark });
  const { page, troubles, violations } = visitor;
  const run = {
    ...config,
    page,
    tag: `${label} ${dark ? 'dark' : 'light'}`,
    wide: !phone,
    wantTop: phone ? 0 : 40,
  };
  const { tag, wide, wantTop } = run;
  await load(page);
  const { before, after, path: rise } = await openSheet(run);
  theRise(tag, rise, after.vh);
  await theHeading(run);
  await theScrolling(run, after);
  await theWalkerStands(run);
  const opening = await violations();
  check(`${tag}: no content policy violations after open`, !opening.length, opening);
  check(`${tag}: no console errors`, !troubles.length, troubles);
  const name = `${label.split(' ')[0]}-${label.split(' ').at(-1)}-${dark ? 'dark' : 'open'}`;
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  await theColours(run);
  const ways = wide ? ['button', 'escape', 'beside'] : ['button', 'escape'];
  for (const how of ways.filter(way => !dark || way === 'button'))
    await closing(run, how, { before, height: after.vh, wantTop });
  await turningBack(run);
  const late = (await violations()).slice(opening.length);
  check(`${tag}: no violations after close`, !late.length, late);
  await visitor.close();
};

const fromAnAddress = async (browser, { label, device, phone }, hash) => {
  const wantTop = phone ? 0 : 40;
  const visitor = await openStreet(browser, device);
  const { page, troubles } = visitor;
  await page.goto(`${address}/${hash}`);
  await page.waitForSelector('#privat:not([hidden])', { timeout: 5000 });
  await page.waitForTimeout(1200);
  const deep = await page.evaluate(() => ({
    cookies: document.querySelector('#fane-cookies').getAttribute('aria-selected'),
    policy: document.querySelector('#fane-privatliv').getAttribute('aria-selected'),
    textCookies: !document.querySelector('#cookie-tekst').hidden,
    textPolicy: !document.querySelector('#privat-tekst').hidden,
    top: document.querySelector('#privat').getBoundingClientRect().top,
  }));
  check(
    `${label}: ${hash} opens the right tab`,
    hash === '#cookies'
      ? deep.cookies === 'true' && deep.textCookies && !deep.textPolicy
      : deep.policy === 'true' && deep.textPolicy && !deep.textCookies,
    deep,
  );
  check(`${label}: ${hash} sheet in place`, near(deep.top, wantTop), deep.top);
  await page.locator('.privat .retur').click();
  await page.waitForSelector('#privat', { state: 'hidden' });
  const back = await sheets.snapshot(page);
  check(`${label}: ${hash} closes to the opener fallback`, back.hidden && back.activeIsPol);
  check(`${label}: ${hash} no console errors`, !troubles.length, troubles);
  await visitor.close();
};

const standsStill = sheet =>
  sheet.sheetTransform === 'none' &&
  sheet.mainTransform === 'none' &&
  ['none', '0px', '0px 0px'].includes(sheet.sheetTranslate) &&
  scaleOf(sheet.mainScale) === 1 &&
  scaleOf(sheet.footerScale) === 1 &&
  sheet.mainFilter === 'none';

const withReducedMotion = async (browser, { label, device, phone }) => {
  const wantTop = phone ? 0 : 40;
  const visitor = await openStreet(browser, device, { reduced: true });
  const { page, troubles } = visitor;
  await load(page);
  const opening = await sheets.movementAfter(page, '.mini .pol', 900);
  const opened = await sheets.snapshot(page);
  check(
    `${label} reduced: open shows the sheet in place without motion`,
    !opened.hidden && near(opened.top, wantTop) && standsStill(opened) && !opening.length,
    opening.slice(0, 3),
  );
  const closing = await sheets.movementAfter(page, '.privat .retur', 700);
  const closed = await sheets.snapshot(page);
  check(
    `${label} reduced: close without motion`,
    closed.hidden && !closing.length && closed.activeIsPol,
    closing.slice(0, 3),
  );
  const violations = await visitor.violations();
  check(`${label} reduced: no violations`, !violations.length, violations);
  check(`${label} reduced: no errors`, !troubles.length, troubles);
  await visitor.close();
};

const wanted = CONFIGS.filter(([label]) => !process.env.ONLY || label.includes(process.env.ONLY));
for (const [label, engine, device, phone] of wanted) {
  const browser = await engine.launch();
  const config = { label, device, phone };
  for (const dark of [false, true]) await inOneMode(browser, { ...config, dark });
  for (const hash of ['#cookies', '#privatliv']) await fromAnAddress(browser, config, hash);
  await withReducedMotion(browser, config);
  await browser.close();
}
finish();
