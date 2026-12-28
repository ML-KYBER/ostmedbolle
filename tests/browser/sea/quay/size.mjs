import { check } from '../common.mjs';
import { STOPS, landed, restsAt } from './place.mjs';
import { openStreet } from './street.mjs';

const WINDOWS = [
  [390, 844],
  [320, 568],
  [820, 1180],
  [844, 390],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1300],
];
const WALKED = [
  [390, 844],
  [320, 568],
  [844, 390],
  [1440, 900],
  [1313, 616],
];
const STREET = { body: '.bollenaut .krop use', walks: '.gade-strip' };
const QUAY = { body: '.kaj-helt .bolle-krop use', walks: '.kaj-helt' };

const widthOf = (page, selector) =>
  page.locator(selector).evaluate(async node => {
    await new Promise(resolve => setTimeout(resolve, 250));
    return node.getBoundingClientRect().width;
  });

/** The figure is as large on the quay as in the street, so both are seen from the same distance. */
export const asLarge = async (page, name) => {
  await landed(page);
  const street = await openStreet(page);
  for (const [width, height] of WINDOWS) {
    const [here, there] = await Promise.all(
      [
        [page, QUAY],
        [street.page, STREET],
      ].map(async ([place, { body }]) => {
        await place.setViewportSize({ width, height });
        return widthOf(place, body);
      }),
    );
    const fits = Math.abs(here / there - 1) < 0.05;
    check(`${name}: ${width}x${height} as in the street`, fits, `${here} and ${there}`);
  }
  await street.close();
};

/** Pixels a second, a moment after he has set off. */
const speedOf = async (page, { walks }, key) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(420);
  const speed = await page.locator(walks).evaluate(async node => {
    const spot = () => node.scrollLeft || new DOMMatrix(node.style.transform).e;
    const next = () => new Promise(requestAnimationFrame);
    const [from, since] = [await next(), spot()];
    let now = from;
    while (now - from < 300) now = await next();
    return (Math.abs(spot() - since) / (now - from)) * 1000;
  });
  await page.keyboard.up(key);
  return speed;
};

export const asFast = async (page, name) => {
  await landed(page);
  const street = await openStreet(page);
  for (const [width, height] of WALKED) {
    for (const place of [page, street.page]) await place.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    await page.keyboard.press('End');
    await restsAt(page, STOPS.boat);
    const here = await speedOf(page, QUAY, 'ArrowLeft');
    const there = await speedOf(street.page, STREET, 'ArrowRight');
    const fits = Math.abs(here / there - 1) < 0.1;
    check(`${name}: ${width}x${height} as in the street`, fits, `${here} and ${there}`);
  }
  await street.close();
};
