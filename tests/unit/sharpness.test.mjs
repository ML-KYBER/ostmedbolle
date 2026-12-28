import { createSharpness, RATIOS } from '../../site/havet/sea/sharpness.js';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();
const [SHARPEST, ...REST] = RATIOS;
const SOFTEST = RATIOS.at(-1);

/** The ratios a device goes through when each sample takes as long as `timeOf` says. */
const play = (timeOf, samples, sharpness = createSharpness()) => {
  const seen = [];
  let ratio = SHARPEST;
  for (let i = 0; i < samples; i++) seen.push((ratio = sharpness(timeOf(ratio))));
  return seen;
};

const fine = play(() => 16.7, 100);
check(
  'sixty frames a second: always sharp',
  fine.every(ratio => ratio === SHARPEST),
);

const held = play(() => 33.3, 100);
check('held at thirty by the browser: tried once, then sharp for good', held.at(-1) === SHARPEST);
check(
  'held at thirty: no more than one round of steps',
  held.filter(ratio => ratio !== SHARPEST).length === REST.length,
  held.slice(0, 12),
);

const weak = play(ratio => (ratio > 1.4 ? 30 : 16.7), 400);
check('a device that is too slow: down to where it keeps up', weak[1] === 1.4, weak.slice(0, 5));
const slowSamples = weak.filter(ratio => ratio > 1.4).length;
check('and it is not tried again all the time', slowSamples < 12, slowSamples);
check('nor given up', slowSamples > 2, slowSamples);

const tooSlow = play(ratio => 20 + ratio * 15, 50);
check(
  'slow in every size: the softest stays',
  tooSlow.slice(5).every(ratio => ratio === SOFTEST),
);

const sharpness = createSharpness();
play(ratio => (ratio > 1.4 ? 30 : 16.7), 5, sharpness);
const recovered = play(() => 16.7, 100, sharpness);
check('a short slow spell: sharp again', recovered.at(-1) === SHARPEST, recovered.at(-1));

const saver = createSharpness();
play(() => 33.3, 20, saver);
play(() => 16.7, 5, saver);
const loaded = play(ratio => (ratio > 1.4 ? 30 : 16.7), 5, saver);
check('after the browser lets go, a slow sea is noticed', loaded.at(-1) === 1.4, loaded);

finish();
