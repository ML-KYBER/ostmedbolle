import { randomBetween } from '../../assets/js/core/random.js';
import { vary } from './kit.js';

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

const notes = (kit, out, freqs, { step, length, gain, type = 'triangle' }) =>
  freqs.forEach((freq, i) => {
    kit.tone(out, { at: i * step, length, type, freq, gain });
    kit.tone(out, { at: i * step, length: length * 0.6, freq: freq * 2, gain: gain * 0.2 });
  });

export const land = {
  cheese: (kit, out) => {
    kit.tone(out, { length: 0.13, freq: [vary(520), 170], gain: 0.25 });
    notes(kit, out, [vary(988, 0.02)], { step: 0, length: 0.22, gain: 0.09 });
    return 0.23;
  },
  duck: (kit, out) => {
    const pitch = vary(680);
    for (const [at, length, top] of [
      [0, 0.16, 1.7],
      [0.2, 0.13, 1.5],
    ])
      kit.tone(out, {
        at,
        length,
        freq: [pitch, pitch * top, pitch * 1.1],
        overtones: [1, 0.3, 0.1],
        gain: 0.15,
        attack: 0.025,
        hold: length * 0.5,
      });
    return 0.33;
  },
  place: (kit, out) => {
    notes(kit, out, [523, 784], { step: 0.13, length: 0.4, gain: 0.18, type: 'sine' });
    return 0.53;
  },
  'place-done': (kit, out) => {
    notes(kit, out, [523, 659, 784, 1047], { step: 0.11, length: 0.42, gain: 0.15 });
    return 0.75;
  },
  buy: (kit, out) => {
    kit.noise(out, { length: 0.04, freq: 2600, q: 3, gain: 0.16, attack: 0.004 });
    notes(kit, out, [1318, 1760], { step: 0.08, length: 0.35, gain: 0.12, type: 'sine' });
    return 0.43;
  },
  'six-won': (kit, out) => {
    notes(kit, out, [880, 1320], { step: 0.1, length: 0.55, gain: 0.16 });
    return 0.65;
  },
  chest: (kit, out) => {
    kit.tone(out, {
      length: 0.55,
      type: 'sawtooth',
      freq: [70, 135, 110],
      gain: 0.12,
      attack: 0.08,
      hold: 0.3,
      band: 900,
      q: 6,
      vibrato: [21, 22],
    });
    notes(kit, out, [784, 988, 1175], { step: 0.07, length: 0.45, gain: 0.1 });
    return 0.6;
  },
  toot: (kit, out) => {
    const root = vary(370, 0.02);
    for (const [ratio, gain] of [
      [1, 0.15],
      [1.26, 0.09],
    ])
      kit.tone(out, {
        length: 0.3,
        type: 'square',
        freq: root * ratio,
        gain,
        attack: 0.03,
        hold: 0.16,
        low: 1500,
      });
    return 0.3;
  },
  'ring-full': (kit, out) => {
    kit.tone(out, { length: 0.7, freq: [600, 920], gain: 0.14, attack: 0.12 });
    kit.tone(out, { at: 0.12, length: 0.6, freq: [900, 1380], gain: 0.05, attack: 0.1 });
    return 0.72;
  },
  step: (kit, out) => {
    kit.tone(out, { length: 0.08, freq: [randomBetween(130, 180), 70], gain: 0.2 });
    kit.noise(out, { length: 0.05, freq: vary(1300, 0.15), gain: 0.08 });
    return 0.08;
  },
  hop: (kit, out) => {
    kit.tone(out, { length: 0.13, freq: [300, 560], gain: 0.09 });
    kit.tone(out, { at: 0.05, length: 0.07, type: 'triangle', freq: [560, 760], gain: 0.04 });
    return 0.13;
  },
  land: (kit, out) => {
    kit.tone(out, { length: 0.11, freq: [vary(150), 62], gain: 0.18 });
    kit.tone(out, { length: 0.08, type: 'triangle', freq: [vary(520), 330], gain: 0.1 });
    kit.noise(out, { length: 0.06, freq: vary(1100, 0.12), gain: 0.08 });
    return 0.11;
  },
  crumb: (kit, out) => {
    const pitch = vary(1100, 0.15);
    kit.tone(out, { length: 0.07, type: 'triangle', freq: [pitch, pitch * 1.5], gain: 0.18 });
    return 0.07;
  },
  'land-good': (kit, out, { streak = 0 }) => {
    const index = Math.max(0, Math.min(SCALE.length - 1, Math.round(streak)));
    const freq = 392 * 2 ** (SCALE[index] / 12);
    notes(kit, out, [freq, freq * 1.5], { step: 0.06, length: 0.3, gain: 0.16 });
    return 0.36;
  },
  'land-bad': (kit, out) => {
    kit.tone(out, {
      length: 0.35,
      type: 'triangle',
      freq: [vary(220), 92],
      gain: 0.22,
      vibrato: [13, 12],
    });
    kit.noise(out, { length: 0.2, freq: 320, type: 'lowpass', gain: 0.16 });
    return 0.35;
  },
  fly: (kit, out) => {
    kit.noise(out, { length: 0.5, freq: [400, 1900, 900], q: 1.4, gain: 0.22, attack: 0.18 });
    kit.tone(out, { length: 0.45, freq: [vary(300), 760], gain: 0.1, attack: 0.08 });
    return 0.5;
  },
  melt: (kit, out) => {
    kit.tone(out, {
      length: 0.6,
      freq: [vary(440), 110],
      gain: 0.18,
      attack: 0.04,
      vibrato: [11, 24],
    });
    kit.noise(out, { length: 0.6, freq: [2400, 700], gain: 0.08, attack: 0.08, flutter: 17 });
    return 0.6;
  },
  six: (kit, out) => {
    notes(kit, out, [659, 880, 1319], { step: 0.1, length: 0.5, gain: 0.15 });
    return 0.7;
  },
  win: (kit, out) => {
    notes(kit, out, [523, 659, 784], { step: 0.11, length: 0.22, gain: 0.16 });
    for (const freq of [523, 784, 1047])
      kit.tone(out, { at: 0.36, length: 0.7, type: 'triangle', freq, gain: 0.11, hold: 0.2 });
    return 1.06;
  },
};
