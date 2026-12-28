import { check } from '../common.mjs';
import { landed, place } from './place.mjs';

const topOfPlanks = async page => (await page.locator('.t-dok').first().boundingBox()).y;

const steady = async page => {
  for (let i = 0; i < 40; i++) {
    const before = await topOfPlanks(page);
    await page.waitForTimeout(150);
    if (Math.abs((await topOfPlanks(page)) - before) < 0.3) return;
  }
};

/** Where the light in the sky is, and whether the sea or the captain's words are over it. */
const lightInSky = async (page, name, light) => {
  await page.waitForTimeout(400);
  await steady(page);
  const { HORIZON, GROUND } = await page.evaluate(() => import('/havet/quay/set.js'));
  const { scale } = await place(page);
  const horizon = (await topOfPlanks(page)) - (GROUND - HORIZON) * scale;
  const { x, y, width, height } = await page.locator(light).boundingBox();
  const words = await page.locator('.dialogue:not(.ud)').boundingBox();
  check(`${name} is over the sea`, y + height < horizon, `${y + height} and ${horizon}`);
  check(`${name} is clear of his words`, y + height < words.y, `${y + height} and ${words.y}`);
  return [x + width / 2, y + height / 2];
};

/** He asks for a tap on the sun, so it stands clear of the sea while he does, and can be hit. */
export const tapTheSun = async (page, name) => {
  await landed(page);
  await page.locator('.stop-kaptajn').dispatchEvent('click');
  await page.locator('.kaj-himmellys.kald').waitFor();
  await page.mouse.click(...(await lightInSky(page, `${name}: the sun`, '.t-sol')));
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
  await lightInSky(page, `${name}: and at night the moon`, '.t-maane');
};
