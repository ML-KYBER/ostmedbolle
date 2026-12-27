/** Enter belongs to the house where he stands, not to the one he left with the wheel or a finger. */
import { walkTo } from '../../../support/town/walk.mjs';
import { check, load, open, settled, state, toStreet } from './common.mjs';

const SONGS = 4;

const wheel = async page => {
  await page.mouse.move(720, 500);
  for (let i = 0; i < 2; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(700);
  }
};

/** WebKit takes no real finger from a test, so these are plain events with the same parts. */
const finger = page =>
  page.evaluate(async () => {
    const strip = document.querySelector('.gade-strip');
    const fire = (type, clientX) => {
      const touch = { identifier: 1, clientX, clientY: innerHeight * 0.4 };
      const touches = type === 'touchend' ? [] : [touch];
      const event = new Event(type, { bubbles: true, cancelable: true });
      strip.dispatchEvent(Object.assign(event, { touches, changedTouches: [touch] }));
    };
    fire('touchstart', innerWidth);
    for (let i = 1; i <= 12; i++) {
      await new Promise(requestAnimationFrame);
      fire('touchmove', innerWidth - i * 30);
    }
    await new Promise(resolve => setTimeout(resolve, 120));
    fire('touchend', innerWidth - 360);
  });

const songsOpen = page => page.evaluate(() => document.querySelector('#sange').open);

export const walksOn = async ({ label, phone, browser, options }) => {
  const how = `${label} ${phone ? 'finger' : 'wheel'}:`;
  const { context, page } = await open(browser, options, new Date('2026-12-12T10:00:00+01:00'));
  await load(page);
  await toStreet(page);
  await walkTo(page, SONGS);
  await settled(page, 1500);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  check(`${how} Enter opens the songs`, await songsOpen(page));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  const focused = () => page.evaluate(() => document.activeElement.closest('.uk')?.className);
  check(`${how} closed, the focus is on Bolleteket`, /h-tek/.test(await focused()));
  await (phone ? finger : wheel)(page);
  await settled(page, 1200);
  const { cur } = await state(page);
  check(`${how} he walks on from Bolleteket`, cur > SONGS, cur);
  check(`${how} and the focus stays with nobody`, !(await focused()), await focused());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  check(`${how} Enter does not take him back to the songs`, !(await songsOpen(page)));
  await context.close();
};
