import { hangBarrel, pickBarrel } from './calendar-barrel.js';
import { COLORS, box, place, tint } from './calendar-draw.js';
import { buns, curls, flags, hangRope, mast } from './calendar-garlands.js';
import { HATS, clearOfDoors, meets } from './calendar-measures.js';

const BURSTS = [
  ['6%', '16%', COLORS[1], '0s', 'a'],
  ['24%', '30%', COLORS[3], '2.4s', 'b'],
  ['78%', '14%', COLORS[2], '4.6s', 'a'],
  ['90%', '34%', COLORS[0], '7s', 'b'],
  ['64%', '36%', COLORS[1], '9.4s', 'a'],
  ['14%', '40%', COLORS[2], '11.6s', 'b'],
];
const FLOWERS = [0.05, 0.1, 0.15, 0.2, 0.44, 0.47, 0.5];
const EGGS = [
  0.03, 0.08, 0.14, 0.2, 0.4, 0.45, 0.5, 0.54, 0.61, 0.655, 0.69, 0.78, 0.82, 0.9, 0.94,
];
const EGG_COUNT = 9;
const SPARKS = 7;

const putOnHats = ({ street, icon }, { house, furniture, bubbles }) =>
  furniture
    .filter(item => item.kind)
    .forEach((item, i) => {
      const [top, share] = HATS[item.kind];
      const size = house * share;
      const y = item.y + item.h * top - size * 1.22;
      if (meets(bubbles, item.x - size / 2, y, item.x + size / 2, y + size * 1.47)) return;
      const hat = icon(street, 'festhat', 'kal-ting kal-hat');
      place(hat, [item.x - size / 2, y, size, size * 1.47], (i % 2 ? 1 : -1) * 12);
    });

const fireworks = ({ sky, icon }) =>
  BURSTS.forEach(([x, y, color, delay, kind]) => {
    const burst = icon(sky, `fyrvaerk-${kind}`, 'kal-burst');
    burst.style.setProperty('--x', x);
    burst.style.setProperty('--y', y);
    burst.style.setProperty('--d', delay);
    tint(burst, color);
  });

const newYear = (board, measures) => {
  const points = measures.lamps.map(lamp => mast(board.street, measures, lamp));
  points.forEach(point => curls(board.street, measures, point));
  points
    .slice(0, -1)
    .forEach((from, i) =>
      flags(board.art, measures, hangRope(board.street, measures, from, points[i + 1])),
    );
  putOnHats(board, measures);
  if (!board.sky.firstChild) fireworks(board);
};

const twigs = ({ street, icon }, { castle, ground, pavement, bubbles }) => {
  const size = castle.wide * 0.18;
  const x = castle.x + castle.wide * 0.13;
  const y = ground + pavement * 0.22 - size;
  if (meets(bubbles, x, y, x + size * 0.47, y + size)) return;
  place(icon(street, 'fastelavnsris', 'kal-ting kal-ris'), [x, y, size * 0.47, size]);
};

const shrovetide = (board, measures) => {
  const points = measures.lamps.map(lamp => mast(board.street, measures, lamp));
  const { index, spot } = pickBarrel(measures, points);
  points.slice(0, -1).forEach((from, i) => {
    const to = points[i + 1];
    if (i === index) hangBarrel(board, measures, from, to, spot.x);
    else buns(board.art, measures, hangRope(board.street, measures, from, to));
  });
  twigs(board, measures);
};

const plant = ({ street, icon }, { ground, pavement, bubbles }, x, size) => {
  const left = x - size * 0.28;
  const top = ground + pavement * 0.2 - size;
  if (meets(bubbles, left, top, x + size * 0.28, top + size)) return;
  for (const [id, state] of [
    ['paaskelilje', 'aaben'],
    ['paaskelilje-lukket', 'lukket'],
  ])
    place(icon(street, id, `kal-ting kal-blomst ${state}`), [left, top, size * 0.56, size]);
};

const hideEggs = ({ street, icon }, measures) => {
  const { castle, ground, bubbles } = measures;
  const size = castle.wide * 0.026;
  const top = ground - size * 1.1;
  EGGS.map(share => castle.x + castle.wide * share)
    .filter(x => clearOfDoors(measures, x, castle.wide * 0.016))
    .filter(x => !meets(bubbles, x, top, x + size * 0.78, ground))
    .slice(0, EGG_COUNT)
    .forEach((x, i) => {
      const egg = icon(street, 'paaskeaeg', 'kal-ting kal-aeg');
      tint(egg, COLORS[(i + 3) % 4]);
      place(egg, [x, top, size * 0.78, size * 1.1], ((i % 3) - 1) * 14);
    });
};

const easter = (board, measures) => {
  const { castle, gaps, house } = measures;
  gaps.slice(1).forEach((gap, i) => {
    if (i % 2 === 0) plant(board, measures, gap + house * 0.05, house * 0.2);
  });
  FLOWERS.map(share => castle.x + castle.wide * share)
    .filter(x => clearOfDoors(measures, x, castle.wide * 0.03))
    .forEach(x => plant(board, measures, x, castle.wide * 0.1));
  hideEggs(board, measures);
};

const midsummer = ({ sky, icon }) => {
  if (sky.firstChild) return;
  const beach = box('kal-baal', sky);
  box('kal-glow', beach);
  box('kal-odde', beach);
  icon(beach, 'baal', 'kal-bunke');
  icon(beach, 'baal-ild', 'kal-ild');
  for (let i = 0; i < SPARKS; i++) icon(beach, 'gnist', 'kal-gnist').style.setProperty('--i', i);
};

export const dresses = {
  nytaar: newYear,
  fastelavn: shrovetide,
  paaske: easter,
  sankthans: midsummer,
};
