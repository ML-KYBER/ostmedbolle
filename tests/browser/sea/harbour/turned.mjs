import { comesTrue } from '../../../support/comes-true.mjs';
import { check } from '../common.mjs';
import { cardAtSea, goAboard, houseOnQuay, samePlace, watch } from './films.mjs';

/** Turns the phone in the middle of a film. Is the harbour drawn anew for the new window? */
const turnPhone = async page => {
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: height, height: width });
  return comesTrue(
    page.waitForFunction(
      () => {
        const { paper, step } = window.havet.voyage();
        step(0);
        return Math.abs(paper.frame.width * paper.frame.scale - innerWidth) < 1;
      },
      null,
      { timeout: 4000 },
    ),
  );
};

const captainSays = page =>
  page.evaluate(async () => {
    const voyage = window.havet.voyage();
    const words = document.querySelector('.film-hej');
    for (let i = 0; i < 1200 && !(words.style.opacity > 0.9); i++) {
      voyage.step(1 / 60);
      if (i % 10 === 0) await new Promise(resolve => setTimeout(resolve));
    }
    const { left, top, right, bottom } = words.getBoundingClientRect();
    return { box: [left, top, right, bottom], window: [innerWidth, innerHeight] };
  });

/** The first trip of all: the phone is turned while he looks at the chart. */
export const turnedOut = async (page, name) => {
  await page.evaluate(() => window.havet.load().then(() => 1));
  await goAboard(page);
  check(`${name}: the harbour is drawn anew`, await turnPhone(page));
  const { box, window: size } = await captainSays(page);
  const [left, top, right, bottom] = box;
  const inside = left >= 0 && top >= 0 && right <= size[0] && bottom <= size[1];
  check(`${name}: his words are in the picture`, inside, `${box} in ${size}`);
  const [from, head, to] = await cardAtSea(page, 'kaptajn');
  const over = left < to && right > from && Math.abs(bottom - head) < 60;
  check(`${name}: and over the captain`, over, `${box}, he is at ${from} to ${to}, ${head}`);
};

export const turnedHome = async (page, name, { cast, put, pick }) => {
  await cast();
  await put(-11.6, -15, Math.PI, 3);
  check(`${name}: is offered`, await pick('hjem'));
  await watch(page, 'kaj', 60);
  check(`${name}: the harbour is drawn anew`, await turnPhone(page));
  await watch(page, 'kaj');
  samePlace(name, [await houseOnQuay(page), await cardAtSea(page, 'baadhus')]);
};
