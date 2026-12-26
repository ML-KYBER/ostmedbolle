import { randomBetween } from '../../assets/js/core/random.js';
import { vary } from './kit.js';

const blast = (kit, out, root, at, length, gain) => {
  for (const [ratio, level, type] of [
    [1, 1, 'sawtooth'],
    [1.006, 0.6, 'square'],
    [1.5, 0.35, 'triangle'],
  ])
    kit.tone(out, {
      at,
      length,
      type,
      freq: [root * ratio * 0.96, root * ratio, root * ratio, root * ratio * 0.99],
      gain: gain * level,
      attack: 0.07,
      hold: length * 0.65,
      low: root * 5,
      vibrato: [5, root * 0.006],
    });
};

export const boats = {
  horn: (kit, out) => {
    blast(kit, out, vary(233, 0.01), 0, 0.85, 0.15);
    return 0.85;
  },
  'horn-deep': (kit, out) => {
    blast(kit, out, vary(98, 0.01), 0, 1.6, 0.18);
    return 1.6;
  },
  ship: (kit, out) => {
    blast(kit, out, 155, 0, 0.45, 0.1);
    blast(kit, out, 155, 0.55, 0.9, 0.1);
    return 1.45;
  },
  splash: (kit, out, { size = 0.5 }) => {
    const length = 0.3 + size * 0.5;
    const base = vary(2400 - size * 1500, 0.12);
    kit.noise(out, { length, freq: [base, base * 0.3], type: 'lowpass', gain: 0.3, attack: 0.015 });
    for (let i = 0; i < 2 + Math.round(size * 4); i++) {
      const freq = randomBetween(350, 800) * (1.3 - size * 0.6);
      kit.tone(out, {
        at: randomBetween(0.08, length),
        length: 0.07,
        freq: [freq, freq * 1.8],
        gain: 0.05,
      });
    }
    return length + 0.08;
  },
  bump: (kit, out) => {
    kit.tone(out, { length: 0.28, freq: [vary(150), 52], gain: 0.3 });
    kit.tone(out, { length: 0.09, type: 'triangle', freq: [vary(420), 260], gain: 0.14 });
    kit.noise(out, { length: 0.14, freq: vary(380), gain: 0.25 });
    return 0.28;
  },
  wheel: (kit, out) => {
    for (let i = 0; i < 4; i++)
      kit.noise(out, {
        at: i * vary(0.07, 0.15),
        length: 0.04,
        freq: vary(1100, 0.1),
        q: 6,
        gain: 0.3,
      });
    return 0.27;
  },
  sail: (kit, out) => {
    [0, 0.14, 0.3].forEach((at, i) =>
      kit.noise(out, {
        at,
        length: 0.18 + i * 0.07,
        freq: [vary(1100), 320],
        q: 0.9,
        gain: 0.4,
        attack: 0.03,
      }),
    );
    return 0.62;
  },
  rope: (kit, out) => {
    const root = vary(95, 0.1);
    kit.tone(out, {
      length: 0.5,
      type: 'sawtooth',
      freq: [root, root * 1.5, root * 1.2],
      gain: 0.16,
      attack: 0.05,
      hold: 0.25,
      band: 700,
      q: 5,
      vibrato: [27, root * 0.25],
    });
    return 0.5;
  },
  haul: (kit, out) => {
    for (let i = 0; i < 3; i++) {
      const root = vary(110 + i * 28, 0.04);
      kit.tone(out, {
        at: i * 0.24,
        length: 0.18,
        type: 'sawtooth',
        freq: [root, root * 1.35],
        gain: 0.14,
        attack: 0.03,
        band: 650,
        q: 3,
      });
      kit.noise(out, { at: i * 0.24 + 0.15, length: 0.05, freq: 1400, q: 5, gain: 0.2 });
    }
    return 0.72;
  },
  bell: (kit, out) => {
    const root = vary(587, 0.01);
    [
      [1, 0.17, 1.4],
      [2.02, 0.07, 1],
      [2.76, 0.05, 0.7],
      [5.4, 0.02, 0.3],
    ].forEach(([ratio, gain, length]) => kit.tone(out, { freq: root * ratio, gain, length }));
    return 1.4;
  },
  bottle: (kit, out) => {
    kit.tone(out, { length: 0.09, freq: [vary(260), 620], gain: 0.2 });
    kit.tone(out, { at: 0.13, length: 0.35, freq: vary(1850), gain: 0.09 });
    kit.tone(out, { at: 0.19, length: 0.3, freq: vary(2350), gain: 0.06 });
    return 0.5;
  },
  paper: (kit, out) => {
    for (let i = 0; i < 6; i++)
      kit.noise(out, {
        at: i * 0.055,
        length: randomBetween(0.04, 0.09),
        freq: randomBetween(2500, 5200),
        q: 1.2,
        gain: randomBetween(0.08, 0.18),
        attack: 0.012,
      });
    return 0.4;
  },
  radio: (kit, out) => {
    kit.noise(out, { length: 0.035, freq: 1900, q: 4, gain: 0.3, attack: 0.004 });
    kit.tone(out, {
      at: 0.04,
      length: 0.07,
      type: 'square',
      freq: vary(1250),
      gain: 0.07,
      band: 1500,
      q: 3,
    });
    kit.noise(out, { at: 0.1, length: 0.16, freq: 2100, q: 2.5, gain: 0.08, flutter: 43 });
    return 0.27;
  },
  photo: (kit, out) => {
    kit.noise(out, { length: 0.035, freq: 3200, q: 3, gain: 0.25, attack: 0.004 });
    kit.noise(out, { at: 0.09, length: 0.06, freq: 1700, q: 3, gain: 0.25, attack: 0.004 });
    return 0.16;
  },
};
