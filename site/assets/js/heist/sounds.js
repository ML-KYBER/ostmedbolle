import { sound } from '../core/sound.js';

const SOUNDS = {
  crown() {
    sound.tone('triangle', 880, 660, 0.16, 0.12);
    sound.tone('sine', 1320, 1180, 0.22, 0.07, 0.05);
  },
  siren() {
    for (const at of [0, 0.62]) {
      sound.tone('triangle', 560, 760, 0.3, 0.05, at);
      sound.tone('triangle', 760, 560, 0.3, 0.05, at + 0.3);
    }
  },
  rotor() {
    for (let n = 0; n < 9; n++)
      sound.hiss(0.07, 240, 0.8, 0.16 - Math.abs(n - 4) * 0.025, n * 0.12, 'lowpass');
  },
  serious() {
    sound.tone('sine', 123, 82, 0.9, 0.24);
    sound.tone('triangle', 185, 123, 0.7, 0.07);
  },
  thud() {
    sound.hiss(0.35, 260, 0.6, 0.5, 0, 'lowpass');
    sound.tone('sine', 130, 42, 0.45, 0.4);
  },
};

export const hear = name => sound.live && SOUNDS[name]();
