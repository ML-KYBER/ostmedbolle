import { chromium, webkit } from '../../support/browsers.mjs';
import { overlaps } from '../../support/geometry.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { until } from '../../support/comes-true.mjs';
import * as sun from '../../support/map/sun-page.mjs';

const address = await siteAddress();
const AFTERNOON = new Date('2026-12-20T13:30:00+01:00');
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const Chromium = () => chromium.launch();
const WebKit = () => webkit.launch();

const { check, finish } = createSuite();
const { newPage, open, faultless } = sun.sunVisits(address, check);

const layout = async (label, launch) => {
  const browser = await launch();
  for (const [width, height, touch] of [
    [320, 568, true],
    [360, 740, true],
    [390, 844, true],
    [430, 932, true],
    [641, 900, true],
    [700, 900, true],
    [768, 1024, true],
    [844, 390, true],
    [1024, 768, false],
    [1280, 620, false],
    [1920, 1080, false],
  ]) {
    const page = await newPage(
      browser,
      { viewport: { width, height }, hasTouch: touch },
      AFTERNOON,
    );
    const size = `${label} ${width}×${height}`;
    await open(page);
    const before = await page.locator('.dok button:visible').evaluateAll(all =>
      all.map(button => ({
        id: button.id,
        width: button.getBoundingClientRect().width,
        cut: button.scrollWidth > button.clientWidth + 1,
      })),
    );
    if (width <= 640) {
      check(
        `${size}: seven buttons, none cut`,
        before.length === 7 && !before.some(button => button.cut),
        before,
      );
      check(
        `${size}: each wide enough for a thumb`,
        before.every(button => button.width >= (width < 352 ? 38 : 44)),
        before,
      );
    }
    await sun.turnOn(page);
    const boxes = await page.evaluate(() => {
      const box = selector => {
        const element = [...document.querySelectorAll(selector)].find(
          one => one.getClientRects().length && getComputedStyle(one).visibility !== 'hidden',
        );
        if (!element) return null;
        const { left, right, top, bottom, width } = element.getBoundingClientRect();
        return { left, right, top, bottom, width };
      };
      const bar = document.querySelector('.solbar');
      return {
        bar: box('.solbar'),
        docks: [...document.querySelectorAll('.dok')]
          .map(dock => dock.getBoundingClientRect())
          .map(({ left, right, top, bottom, width }) => ({ left, right, top, bottom, width })),
        credits: box('.kredit'),
        top: box('.top .hjem'),
        wide: document.documentElement.scrollWidth > innerWidth,
        cut: [...bar.querySelectorAll('button, b, span')]
          .filter(one => {
            if (!one.getClientRects().length) return false;
            const text = document.createRange();
            text.selectNodeContents(one);
            const inner = text.getBoundingClientRect();
            const outer = one.getBoundingClientRect();
            return inner.left < outer.left - 1 || inner.right > outer.right + 1;
          })
          .map(one => one.className || one.tagName),
      };
    });
    check(
      `${size}: the bar is whole and inside the screen`,
      boxes.bar &&
        boxes.bar.left >= 0 &&
        boxes.bar.right <= width + 0.5 &&
        boxes.bar.top >= 0 &&
        !boxes.wide &&
        !boxes.cut.length,
      boxes,
    );
    check(
      `${size}: it covers neither dock, credits nor title`,
      !boxes.docks.some(dock => dock.width && overlaps(boxes.bar, dock)) &&
        !overlaps(boxes.bar, boxes.credits) &&
        !overlaps(boxes.bar, boxes.top),
      boxes,
    );
    await page
      .waitForFunction(
        () => {
          const sources = document.querySelector('#kilder');
          return (
            !sources.inert &&
            sources.scrollWidth <= sources.clientWidth &&
            getComputedStyle(sources).opacity === '1'
          );
        },
        null,
        { timeout: 3000 },
      )
      .catch(() => {});
    const sources = await page.evaluate(() => {
      const text = document.querySelector('#kilder');
      const box = text.getBoundingClientRect();
      return {
        open: !text.inert,
        cut: text.scrollWidth - text.clientWidth,
        inside: box.left >= 0 && box.right <= innerWidth,
        covers: [...document.querySelectorAll('.dok, .solbar, .top .hjem')]
          .map(one => one.getBoundingClientRect())
          .some(
            one =>
              one.width &&
              one.left < box.right &&
              one.right > box.left &&
              one.top < box.bottom &&
              one.bottom > box.top,
          ),
      };
    });
    check(
      `${size}: the sources are readable in full and cover nothing`,
      sources.open && sources.cut <= 0 && sources.inside && !sources.covers,
      sources,
    );
    await page.click('.solbar-dag');
    await page.waitForSelector('.solbar-dage.ind');
    await page.waitForTimeout(260);
    const menu = await page.locator('.solbar-dage').boundingBox();
    check(
      `${size}: the days are whole on the screen`,
      menu.x >= 0 && menu.y >= 0 && menu.x + menu.width <= width && menu.y + menu.height <= height,
      menu,
    );
    await page.keyboard.press('Escape');
    if ([320, 844, 768].includes(width)) await sun.shot(page, `${width}x${height}`);
    check(`${size}: Esc closes the days, not the sun`, await sun.isOn(page));
    await faultless(page, `${size}: no errors`);
    await page.context().close();
  }
  await browser.close();
};

const keyboard = async (label, launch) => {
  const browser = await launch();
  let page = await newPage(browser, DESKTOP, AFTERNOON);
  await open(page);
  await page.focus('#solside');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.solbar.ind');
  await page.waitForTimeout(1500);
  check(
    `${label}: from the keyboard the sun has focus`,
    await page.evaluate(() => document.activeElement.matches('.solbar-bane input')),
  );
  const before = await sun.facts(page);
  await page.keyboard.press('ArrowRight');
  let now = await sun.facts(page);
  check(`${label}: an arrow is five minutes`, now.minutes - before.minutes === 5, [
    before.minutes,
    now.minutes,
  ]);
  check(
    `${label}: and is read as a time`,
    (await page.locator('.solbar-bane input').getAttribute('aria-valuetext')) === 'kl. 13.35',
  );
  await page.keyboard.press('Home');
  now = await sun.facts(page);
  check(`${label}: Home is sunrise`, now.minutes < 530, now.minutes);
  await page.focus('.solbar-dag');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.solbar-dage.ind');
  check(
    `${label}: the days open on the chosen one`,
    await page.evaluate(() => document.activeElement.matches('.solbar-dage [aria-pressed="true"]')),
  );
  await page.keyboard.press('Escape');
  check(
    `${label}: and give focus back`,
    await page.evaluate(() => document.activeElement.matches('.solbar-dag')),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  check(
    `${label}: Esc leaves and focus goes to the button`,
    !(await sun.isOn(page)) && (await page.evaluate(() => document.activeElement.id === 'solside')),
  );
  await page.context().close();

  page = await newPage(browser, { ...DESKTOP, reducedMotion: 'reduce' }, AFTERNOON);
  await open(page);
  await page.click('#solside');
  await page.waitForSelector('.solbar.ind');
  now = await sun.facts(page);
  check(`${label}: calm people get the hour at once`, now.minutes === 810, now.minutes);
  check(`${label}: and no play button`, await page.locator('.solbar-spil').isHidden());
  await page.click('#solside');
  await page.waitForTimeout(60);
  check(`${label}: and it is off at once`, await page.locator('.solbar').isHidden());
  await faultless(page, `${label}: no errors by keyboard`);
  await browser.close();
};

const labels = async (label, launch) => {
  const browser = await launch();
  const page = await newPage(browser, DESKTOP, AFTERNOON);
  const shows = (selector, opacity) =>
    until(
      page,
      ([selector, opacity]) =>
        getComputedStyle(document.querySelector(selector), '::after').opacity === opacity,
      [selector, opacity],
    );
  await open(page);
  await page.hover('#solside');
  check(`${label}: the sun button has its label`, await shows('#solside', '1'));
  await sun.turnOn(page);
  check(`${label}: pressed, the label is gone`, await shows('#solside', '0'));
  const [buttons, bar, card] = await page.evaluate(() =>
    ['.knapper', '.solbar', '#sted'].map(s => +getComputedStyle(document.querySelector(s)).zIndex),
  );
  check(
    `${label}: the other labels lie in front of the bar, behind a card`,
    buttons > bar && buttons <= card,
    [buttons, bar, card],
  );
  await page.hover('#tema');
  check(`${label}: and they still show`, await shows('#tema', '1'));
  await sun.shot(page, 'navne-paa-knapper');
  await faultless(page, `${label}: no errors with the labels`);
  await browser.close();
};

await sun.inLanes(
  [
    ['layout Chromium', () => layout('Chromium', Chromium)],
    ['keyboard Chromium', () => keyboard('Chromium', Chromium)],
    ['labels Chromium', () => labels('Chromium', Chromium)],
    ['labels WebKit', () => labels('WebKit', WebKit)],
  ],
  check,
);
finish();
