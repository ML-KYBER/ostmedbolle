import { INK, ball } from '../kit.js';
import { createBird } from './bird.js';
import { birdEyes, cone } from './heads.js';

const WHITE = '#fffdf6';
const SOFT = '#efe9dc';

const neckTone = (turn, z) => {
  if (z < -1.15) return '#3a3140';
  return z < -1.02 ? '#f0812f' : WHITE;
};

const TORSO = {
  stops: [
    [-0.56, 0.1, 0.01, 0.01],
    [-0.5, 0.09, 0.17, 0.17],
    [-0.25, 0.05, 0.31, 0.25, 0.27],
    [0.1, 0.04, 0.34, 0.27, 0.28],
    [0.42, 0.1, 0.23, 0.19, 0.2],
    [0.62, 0.18, 0.1, 0.08, 0.1],
    [0.78, 0.26, 0.05, 0.02, 0.02],
  ],
  sides: 10,
  tone: turn => (turn < 0 ? SOFT : WHITE),
};

const NECK = {
  at: [0.16, -0.42],
  parts: 2,
  stops: [
    [-1.2, 0, 0.03, 0.02],
    [-1.15, 0, 0.045, 0.03, 0.03],
    [-1.05, 0.005, 0.05, 0.05, 0.045],
    [-0.98, 0.01, 0.075, 0.085, 0.07],
    [-0.88, 0, 0.082, 0.085, 0.08],
    [-0.76, 0, 0.065, 0.062],
    [-0.5, 0, 0.066, 0.066],
    [-0.22, 0, 0.085, 0.085],
    [0.02, 0, 0.14, 0.13],
  ],
  tone: neckTone,
  more: (model, form) => {
    birdEyes(model, form, { z: -0.965, angle: 0.35, size: 0.018 });
    model.add(ball(0.034, 7, 5), INK, { at: [0, 0.075, -1.03], line: 0 });
    for (const side of [-1, 1])
      model.add(cone(0.02, 0.07, 5), INK, { at: [side * 0.05, 0.02, -0.98], line: 0 });
  },
  bend: {
    svoem: [
      [0, -1.0],
      [0.12, -2.0],
      [0.35, -1.75],
      [0.55, -1.2],
      [0.72, -0.3],
      [0.82, 0.32],
      [1, 0.36],
    ],
    sid: [
      [0, -1.1],
      [0.14, -1.95],
      [0.4, -1.5],
      [0.62, -1],
      [0.75, -0.1],
      [0.84, 0.4],
      [1, 0.4],
    ],
    flyv: [
      [0, -0.1],
      [0.6, 0],
      [1, 0.06],
    ],
  },
};

const WING = {
  root: 0.2,
  wrist: 0.72,
  at: [0.16, -0.18],
  outline: [
    [0.15, -0.2],
    [0.72, -0.3],
    [1.15, -0.14],
    [1.5, 0.12],
    [1.42, 0.2],
    [1.1, 0.22],
    [0.72, 0.28],
    [0.15, 0.36],
  ],
  cuts: [
    [1, 0, 0.72],
    [0, 1, 0.06],
  ],
  tone: (x, z) => (z > 0.06 ? SOFT : WHITE),
  depth: 0.045,
};

const FOLD = {
  out: 0.24,
  up: 0.16,
  tilt: 0.42,
  turn: -0.06,
  stops: [
    [-0.34, 0, 0.005, 0.005],
    [-0.2, 0.01, 0.07, 0.15],
    [0.15, 0.03, 0.08, 0.19],
    [0.46, 0.06, 0.045, 0.12],
    [0.74, 0.08, 0.008, 0.02],
  ],
  tone: turn => (turn > -0.785 ? WHITE : SOFT),
};

export const svane = () =>
  createBird({
    length: 1.9,
    low: 0.14,
    torso: TORSO,
    neck: NECK,
    wing: WING,
    fold: FOLD,
    feet: { foot: '#3a3140', height: 0.22, wide: 0.13, lift: 0.22, size: 1.2 },
    pitch: { sid: 0.1 },
    beat: { speed: 6.5, inner: 0.5, outer: 0.45 },
  });
