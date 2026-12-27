/** What the two round arrows leave alone: the house with the focus, and a second finger. */
import { check, load, open, pressOn, settled, state, toStreet } from './common.mjs';

const DAY = new Date('2026-12-12T10:00:00+01:00');
const EXCHANGE = 6;

const focusStaysBehind = async ({ label, phone, browser, options }) => {
  const { context, page } = await open(browser, options, DAY);
  await load(page);
  await toStreet(page);
  await page.locator('.univers-kort .uk').nth(EXCHANGE).focus();
  await settled(page, 1500);
  await pressOn(page, phone)('.gade-pil.hoejre');
  await settled(page, 900);
  const { cur } = await state(page);
  check(`${label} arrow: he walks from the house with the focus to the next`, cur === 7, cur);
  const focused = await page.evaluate(() => document.activeElement.closest('.uk')?.className);
  check(`${label} arrow: the house he left has no focus`, !focused, focused);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/(boersen|galaksen)\//, { timeout: 9000 }).catch(() => {});
  check(`${label} arrow: Enter goes in where he stands`, /galaksen/.test(page.url()), page.url());
  await context.close();
};

/** Thumb on the arrow, another finger on the street. Only Chromium takes real fingers from a test. */
const secondFinger = async ({ label, browser }) => {
  const device = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const { context, page } = await open(browser, device, DAY);
  await load(page);
  await toStreet(page);
  const at = () => page.evaluate(() => document.querySelector('.gade-strip').scrollLeft);
  const box = await page.locator('.gade-pil.hoejre').boundingBox();
  const thumb = { id: 1, x: box.x + 20, y: box.y + 20 };
  const other = { id: 2, x: 200, y: 300 };
  const client = await context.newCDPSession(page);
  const touch = (type, ...touchPoints) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', thumb);
  await page.waitForTimeout(250);
  await touch('touchStart', thumb, other);
  for (let i = 1; i <= 8; i++) {
    await touch('touchMove', thumb, { ...other, x: other.x - i * 6, y: other.y - i * 6 });
    await page.waitForTimeout(16);
  }
  const before = await at();
  await page.waitForTimeout(500);
  const after = await at();
  await touch('touchEnd');
  check(`${label} arrow: a second finger leaves the held arrow alone`, after > before + 150, [
    before,
    after,
  ]);
  await context.close();
};

/**
 * The town fetches the map in the middle of a tap. Only WebKit lets a test press on meanwhile, and
 * only with the clock running: a set clock gives every event the time it was heard.
 */
const busyTap = async ({ label, browser, options }) => {
  const { context, page } = await open(browser, options);
  await load(page);
  await toStreet(page);
  await page.evaluate(() => {
    const work = () => {
      const from = performance.now();
      while (performance.now() - from < 400);
    };
    for (const kind of ['keydown', 'pointerdown']) addEventListener(kind, () => setTimeout(work));
  });
  await page.keyboard.press('ArrowRight', { delay: 60 });
  await settled(page, 1500);
  const byKey = (await state(page)).cur;
  check(`${label} arrow: a tap on the key while the page is busy is a tap`, byKey === 1, byKey);
  await page.locator('.gade-pil.hoejre').click({ delay: 60, force: true });
  await settled(page, 1500);
  const byArrow = (await state(page)).cur;
  check(`${label} arrow: and so is one on the round arrow`, byArrow === 2, byArrow);
  await context.close();
};

export const roundArrows = async view => {
  await focusStaysBehind(view);
  await (view.phone ? busyTap : secondFinger)(view);
};
