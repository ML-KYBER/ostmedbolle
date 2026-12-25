import { lerp } from './kit.js';

export const cuesFlow = {
  step: sound => {
    sound.tone('triangle', 523, 528, 0.14, 0.11);
    sound.tone('sine', 784, 790, 0.12, 0.05, 0.07);
  },
  line: sound => sound.tone('sine', 740, 700, 0.06, 0.04),
  chip: (sound, amount) => sound.tone('sine', lerp(360, 520, amount), 200, 0.1, 0.18),
  slide: (sound, amount) =>
    sound.tone('square', lerp(520, 980, amount), lerp(480, 900, amount), 0.025, 0.04),
  tile: (sound, amount) => {
    sound.tone('triangle', lerp(520, 880, amount), lerp(540, 900, amount), 0.12, 0.13);
    sound.hiss(0.03, 3000, 1, 0.05);
  },
  bell: sound => {
    sound.tone('sine', 1568, 1560, 0.9, 0.14);
    sound.tone('sine', 2349, 2340, 0.5, 0.05, 0.01);
  },
  top: sound => {
    sound.fanfare();
    sound.tone('sine', 1568, 1568, 0.5, 0.05, 0.4);
  },
  burnt: sound => {
    sound.tone('sine', 130, 104, 1, 0.28);
    sound.tone('triangle', 65, 60, 0.9, 0.1);
  },
  fine: sound => {
    sound.tone('triangle', 523, 526, 0.2, 0.12);
    sound.tone('triangle', 659, 662, 0.3, 0.12, 0.1);
  },
};
