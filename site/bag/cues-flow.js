import { lerp } from './sound-kit.js';

export const cuesFlow = {
  step: e => {
    e.tone('triangle', 523, 528, 0.14, 0.11);
    e.tone('sine', 784, 790, 0.12, 0.05, 0.07);
  },
  line: e => e.tone('sine', 740, 700, 0.06, 0.04),
  chip: (e, a) => e.tone('sine', lerp(360, 520, a), 200, 0.1, 0.18),
  slide: (e, a) => e.tone('square', lerp(520, 980, a), lerp(480, 900, a), 0.025, 0.04),
  tile: (e, a) => {
    e.tone('triangle', lerp(520, 880, a), lerp(540, 900, a), 0.12, 0.13);
    e.hiss(0.03, 3000, 1, 0.05);
  },
  bell: e => {
    e.tone('sine', 1568, 1560, 0.9, 0.14);
    e.tone('sine', 2349, 2340, 0.5, 0.05, 0.01);
  },
  top: e => {
    e.fanfare();
    e.tone('sine', 1568, 1568, 0.5, 0.05, 0.4);
  },
  burnt: e => {
    e.tone('sine', 130, 104, 1, 0.28);
    e.tone('triangle', 65, 60, 0.9, 0.1);
  },
  fine: e => {
    e.tone('triangle', 523, 526, 0.2, 0.12);
    e.tone('triangle', 659, 662, 0.3, 0.12, 0.1);
  },
};
