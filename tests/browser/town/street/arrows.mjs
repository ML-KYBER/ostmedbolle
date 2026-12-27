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

export const roundArrows = async view => {
  await focusStaysBehind(view);
};
