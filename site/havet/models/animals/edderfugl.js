import { createBird } from './bird.js';
import { birdEyes } from './heads.js';
import { body } from '../shared/loft.js';

const BLACK = '#262a38';
const WHITE = '#fffdf6';

const torsoTone = (turn, z) => {
  if (z < -0.14) return '#fbe3d0';
  return z > 0.27 || turn < 0 ? BLACK : WHITE;
};

const neckTone = (turn, z) => {
  if (z < -0.28) return '#b9b98a';
  if (turn > 0.7 && z < -0.08) return BLACK;
  return z > -0.13 && z < -0.05 && turn > 0 ? '#a5d3a2' : WHITE;
};

const TORSO = {
  stops: [
    [-0.36, 0.04, 0.01, 0.01],
    [-0.32, 0.03, 0.13, 0.12],
    [-0.16, 0.02, 0.215, 0.17, 0.17],
    [0.08, 0.02, 0.23, 0.17, 0.18],
    [0.3, 0.05, 0.15, 0.11, 0.12],
    [0.42, 0.08, 0.07, 0.05, 0.05],
    [0.52, 0.12, 0.05, 0.015, 0.015],
  ],
  sides: 12,
  tone: torsoTone,
};

const NECK = {
  at: [0.08, -0.22],
  stops: [
    [-0.42, 0.005, 0.045, 0.02],
    [-0.36, 0.005, 0.055, 0.035, 0.035],
    [-0.28, 0.02, 0.062, 0.06, 0.05],
    [-0.22, 0.03, 0.088, 0.095, 0.08],
    [-0.14, 0.025, 0.105, 0.105, 0.09],
    [-0.06, 0.01, 0.1, 0.09, 0.09],
    [0.02, 0, 0.12, 0.1, 0.1],
  ],
  tone: neckTone,
  more: (model, form) => {
    birdEyes(model, form, { z: -0.225, angle: 0.62, size: 0.018 });
    for (const side of [-1, 1]) {
      const wedge = body(
        [
          [-0.29, 0.02, 0.012, 0.01],
          [-0.24, 0.045, 0.02, 0.025],
          [-0.16, 0.075, 0.004, 0.006],
        ],
        { sides: 5, parts: 1 },
      );
      model.add(wedge.shape, '#b9b98a', { at: [side * 0.068, -0.01, 0], line: 0 });
    }
  },
  bend: {
    svoem: [
      [0, -1.35],
      [0.35, -0.8],
      [0.6, -0.05],
      [1, 0.12],
    ],
    sid: [
      [0, -1.1],
      [0.35, -0.6],
      [0.6, 0.15],
      [1, 0.25],
    ],
    flyv: [
      [0, 0],
      [1, 0.05],
    ],
  },
};

const WING = {
  root: 0.14,
  wrist: 0.42,
  at: [0.1, -0.12],
  outline: [
    [0.1, -0.12],
    [0.42, -0.17],
    [0.7, -0.05],
    [0.86, 0.1],
    [0.66, 0.13],
    [0.42, 0.16],
    [0.1, 0.18],
  ],
  cuts: [
    [1, 0, 0.42],
    [0, 1, 0.04],
    [1, 0, 0.6],
  ],
  tone: (x, z) => (z > 0.04 || x > 0.6 ? BLACK : WHITE),
};

const FOLD = {
  out: 0.185,
  up: 0.08,
  tilt: 0.3,
  stops: [
    [-0.2, 0, 0.005, 0.005],
    [-0.1, 0, 0.045, 0.08],
    [0.12, 0, 0.045, 0.09],
    [0.3, 0, 0.02, 0.05],
    [0.42, 0.01, 0.004, 0.01],
  ],
  tone: turn => (turn > -0.785 ? WHITE : BLACK),
};

export const edderfugl = () =>
  createBird({
    length: 1.05,
    low: 0.1,
    torso: TORSO,
    neck: NECK,
    wing: WING,
    fold: FOLD,
    feet: { foot: '#b9a14a', height: 0.12, wide: 0.09, lift: 0.14, size: 0.9 },
    pitch: { sid: 0.15 },
    beat: { speed: 15, inner: 0.55, outer: 0.5 },
  });
