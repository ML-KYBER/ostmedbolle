import { randomBetween } from '../../assets/js/core/random.js';
import { vary } from './kit.js';

const squawk = (kit, out, at, pitch, length, gain) => {
  kit.tone(out, {
    at,
    length,
    type: 'sawtooth',
    freq: [pitch * 0.75, pitch * 1.3, pitch * 1.1, pitch * 0.7],
    gain,
    attack: 0.02,
    hold: length * 0.5,
    band: pitch * 2,
    q: 2.2,
    vibrato: [34, pitch * 0.05],
  });
};

const VOICES = { kaptajn: 112, bager: 196, moeller: 150, keeper: 135, fyrmester: 135 };

const pitchOf = who => {
  if (VOICES[who]) return VOICES[who];
  let sum = 0;
  for (const letter of String(who)) sum += letter.charCodeAt(0);
  return 130 + (sum % 9) * 14;
};

const BELOW = 0.8;
const ABOVE = 0.55;
const CHEST = 0.3;
const HIGHEST = 2600;

/** A round vowel: strongest around `middle`, and falling gently to both sides of it. */
const mouthOf = (pitch, middle) =>
  Array.from({ length: Math.floor(HIGHEST / pitch) }, (_, i) => {
    const octaves = Math.log2((pitch * (i + 1)) / middle);
    const away = octaves / (octaves < 0 ? BELOW : ABOVE);
    return Math.max(i ? 0 : CHEST, Math.exp(-0.5 * away * away));
  });

export const animals = {
  gull: (kit, out) => {
    const pitch = vary(880, 0.08);
    squawk(kit, out, 0, pitch, 0.24, 0.25);
    squawk(kit, out, 0.29, pitch * 0.92, 0.3, 0.2);
    return 0.6;
  },
  'gull-cry': (kit, out, { heat = 0 }) => {
    const hot = Math.max(0, Math.min(1, heat));
    const count = 1 + Math.round(hot * 4);
    const length = 0.3 - hot * 0.16;
    const step = length + 0.09 - hot * 0.06;
    for (let i = 0; i < count; i++)
      squawk(kit, out, i * step, vary(800 + hot * 550, 0.06), length, 0.13 + hot * 0.13);
    return (count - 1) * step + length;
  },
  animal: (kit, out) => {
    const pitch = vary(620, 0.12);
    kit.tone(out, {
      length: 0.11,
      type: 'triangle',
      freq: [pitch, pitch * 1.45],
      gain: 0.2,
      attack: 0.02,
    });
    kit.tone(out, {
      at: 0.15,
      length: 0.14,
      type: 'triangle',
      freq: [pitch * 1.2, pitch * 1.6],
      gain: 0.16,
    });
    return 0.3;
  },
  puff: (kit, out) => {
    kit.noise(out, {
      length: 0.55,
      freq: [vary(1500), 700],
      q: 1.1,
      gain: 0.3,
      attack: 0.05,
      hold: 0.1,
    });
    kit.tone(out, { length: 0.12, freq: [240, 130], gain: 0.07 });
    return 0.55;
  },
  seal: (kit, out) => {
    [0, 0.28].forEach((at, i) => {
      const pitch = vary(i ? 230 : 265, 0.07);
      kit.tone(out, {
        at,
        length: 0.22,
        type: 'sawtooth',
        freq: [pitch, pitch * 1.25, pitch * 0.75],
        gain: 0.2,
        attack: 0.03,
        hold: 0.08,
        band: 620,
        q: 3,
      });
    });
    return 0.5;
  },
  talk: (kit, out, { who = 'kaptajn' }) => {
    const base = pitchOf(who);
    const count = Math.random() < 0.5 ? 3 : 4;
    let at = 0;
    for (let i = 0; i < count; i++) {
      const last = i === count - 1;
      const length = randomBetween(0.13, 0.18) * (last ? 1.5 : 1);
      const pitch = base * (1.1 - 0.06 * i) * randomBetween(0.95, 1.05);
      kit.tone(out, {
        at,
        length,
        overtones: mouthOf(pitch, randomBetween(400, 540)),
        freq: [pitch * 0.97, pitch * 1.04, pitch * (last ? 0.74 : 0.92)],
        gain: 0.2,
        attack: 0.045,
        hold: length * 0.3,
        vibrato: [5.5, pitch * 0.012],
      });
      at += length * 0.88;
    }
    return at + 0.1;
  },
};
