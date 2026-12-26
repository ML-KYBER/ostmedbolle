import { vary } from './kit.js';

export const beast = {
  kraken: (kit, out) => {
    for (const ratio of [1, 1.06])
      kit.tone(out, {
        length: 1.3,
        type: 'sawtooth',
        freq: [62 * ratio, 118 * ratio, 70 * ratio],
        gain: 0.17,
        attack: 0.25,
        hold: 0.6,
        low: 620,
        vibrato: [19, 14],
      });
    kit.noise(out, {
      length: 1.2,
      freq: [180, 500, 200],
      gain: 0.12,
      attack: 0.3,
      hold: 0.4,
      flutter: 23,
    });
    [1.55, 1.98, 2.41].forEach((at, i) => {
      const pitch = vary(330 - i * 28, 0.03);
      kit.tone(out, {
        at,
        length: i === 2 ? 0.75 : 0.32,
        type: 'triangle',
        freq: [pitch * 0.85, pitch * 1.15, pitch * 0.68],
        gain: 0.16,
        attack: 0.05,
        hold: 0.1,
        vibrato: [8, pitch * 0.05],
      });
      kit.noise(out, { at: at - 0.09, length: 0.09, freq: 1300, gain: 0.04, attack: 0.04 });
    });
    return 3.2;
  },
  breath: (kit, out) => {
    kit.noise(out, { length: 1.5, freq: [200, 1100], q: 1.6, gain: 0.3, attack: 1.1, flutter: 9 });
    kit.tone(out, { length: 1.5, freq: [70, 140], gain: 0.12, attack: 1.1 });
    return 1.5;
  },
  startle: (kit, out) => {
    kit.tone(out, { length: 0.3, type: 'triangle', freq: [230, 920], gain: 0.2, attack: 0.02 });
    kit.tone(out, {
      at: 0.3,
      length: 0.28,
      type: 'triangle',
      freq: [700, 480],
      gain: 0.14,
      vibrato: [16, 40],
    });
    kit.noise(out, { length: 0.16, freq: 1500, gain: 0.08, attack: 0.04 });
    return 0.6;
  },
  thunder: (kit, out) => {
    kit.noise(out, { length: 0.3, freq: [1400, 300], type: 'lowpass', gain: 0.22, attack: 0.012 });
    [0.05, 0.55, 1.15].forEach((at, i) =>
      kit.noise(out, {
        at,
        length: 1.1,
        freq: [vary(380 - i * 70), 90],
        type: 'lowpass',
        gain: 0.42 - i * 0.09,
        attack: 0.09,
        flutter: 11,
      }),
    );
    return 2.3;
  },
  answer: (kit, out, { near = 0 }) => {
    const close = Math.max(0, Math.min(1, near));
    const gain = 0.07 + close * 0.15;
    const bright = 420 + close * 1800;
    const call = (at, level) => {
      for (const [ratio, share] of [
        [1, 1],
        [1.5, 0.4],
        [2, 0.2],
      ])
        kit.tone(out, {
          at,
          length: 0.8,
          type: 'triangle',
          freq: [196 * ratio, 220 * ratio, 208 * ratio],
          gain: gain * share * level,
          attack: 0.2 - close * 0.14,
          hold: 0.25,
          low: bright,
          vibrato: [4.5, 3],
        });
    };
    call(0, 1);
    call(0.75 - close * 0.3, 0.4 - close * 0.15);
    return 1.55 - close * 0.3;
  },
  'the-six': (kit, out) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      for (const detune of [1, 1.004])
        kit.tone(out, {
          at: i * 0.09,
          length: 2.4 - i * 0.09,
          freq: freq * detune,
          gain: 0.055,
          attack: 0.3,
          hold: 1.1,
          vibrato: [5.2, freq * 0.004],
        });
    });
    return 2.4;
  },
  thief: (kit, out) => {
    kit.noise(out, { length: 0.18, freq: [500, 3200], gain: 0.22, attack: 0.05 });
    kit.tone(out, {
      at: 0.06,
      length: 0.34,
      type: 'sawtooth',
      freq: [760, 1500, 620],
      gain: 0.2,
      attack: 0.015,
      hold: 0.15,
      band: 2000,
      q: 2,
      vibrato: [36, 60],
    });
    [0.42, 0.57, 0.72, 0.87].forEach((at, i) =>
      kit.noise(out, {
        at,
        length: 0.1,
        freq: [700, 220],
        type: 'lowpass',
        gain: 0.24 - i * 0.045,
        attack: 0.02,
      }),
    );
    return 0.98;
  },
};
