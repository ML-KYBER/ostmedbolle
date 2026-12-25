import { createBird } from './bird.js';
import { body } from '../shared/loft.js';
import { birdEyes } from './heads.js';
import { plate } from './limbs.js';

const BLACK = '#252b3a';
const SHEEN = '#3d5260';
const BRONZE = '#4c4a45';

const neckTone = (turn, z) => {
  if (z < -0.5 && turn < 0.1) return '#f0c65a';
  if (z < -0.44 && turn < 0.1) return '#fff9ee';
  return turn > 0.6 ? SHEEN : BLACK;
};

const TORSO = {
  stops: [
    [-0.38, 0.05, 0.01, 0.01],
    [-0.33, 0.04, 0.095, 0.09],
    [-0.12, 0.01, 0.165, 0.135, 0.15],
    [0.12, 0, 0.15, 0.12, 0.13],
    [0.32, 0.02, 0.07, 0.06, 0.06],
    [0.4, 0.03, 0.035, 0.025],
  ],
  tone: turn => (turn > 0.5 ? SHEEN : BLACK),
  more: model =>
    model.add(
      plate(
        [
          [0.03, 0],
          [0.08, 0.26],
          [0.04, 0.32],
          [-0.04, 0.32],
          [-0.08, 0.26],
          [-0.03, 0],
        ],
        1,
        { depth: 0.025 },
      ),
      BLACK,
      { at: [0, 0.035, 0.34], line: 1.8 },
    ),
};

const NECK = {
  at: [0.06, -0.28],
  stops: [
    [-0.62, 0.01, 0.02, 0.02],
    [-0.58, 0.01, 0.046, 0.045, 0.04],
    [-0.5, 0.012, 0.056, 0.055, 0.05],
    [-0.42, 0, 0.046, 0.048],
    [-0.2, 0, 0.055, 0.056],
    [0.02, 0, 0.1, 0.095],
  ],
  tone: neckTone,
  more: (model, form) => {
    model.add(
      body(
        [
          [-0.8, -0.028, 0.004, 0.006],
          [-0.79, -0.004, 0.012, 0.018, 0.02],
          [-0.75, 0.008, 0.014, 0.014],
          [-0.58, 0.01, 0.028, 0.028],
        ],
        { sides: 6, parts: 1 },
      ).shape,
      '#c3b98f',
      { line: 1.4 },
    );
    birdEyes(model, form, { z: -0.55, angle: 0.45, size: 0.014, tone: '#3fc79a', pupil: 0.5 });
  },
  bend: {
    svoem: [
      [0, -1.0],
      [0.2, -1.75],
      [0.5, -1.35],
      [0.68, -0.55],
      [0.8, -0.32],
      [1, -0.32],
    ],
    sid: [
      [0, -0.2],
      [0.25, -0.9],
      [0.55, -0.4],
      [0.7, 0.6],
      [0.8, 0.95],
      [1, 0.95],
    ],
    toer: [
      [0, -0.1],
      [0.3, -0.75],
      [0.55, -0.3],
      [0.7, 0.5],
      [0.8, 0.78],
      [1, 0.78],
    ],
    flyv: [
      [0, -0.35],
      [0.4, 0.05],
      [1, 0.02],
    ],
  },
};

const WING = {
  root: 0.12,
  wrist: 0.42,
  at: [0.06, -0.16],
  outline: [
    [0.08, -0.12],
    [0.42, -0.2],
    [0.66, -0.09],
    [0.94, 0.08],
    [0.9, 0.15],
    [0.78, 0.13],
    [0.74, 0.2],
    [0.6, 0.17],
    [0.54, 0.24],
    [0.42, 0.2],
    [0.34, 0.26],
    [0.22, 0.21],
    [0.08, 0.26],
  ],
  cuts: [
    [1, 0, 0.42],
    [0, 1, 0.03],
  ],
  tone: (x, z) => (z > 0.03 ? BLACK : BRONZE),
};

const FOLD = {
  out: 0.13,
  up: 0.05,
  tilt: 0.35,
  stops: [
    [-0.24, 0, 0.005, 0.005],
    [-0.12, 0, 0.04, 0.09],
    [0.12, 0, 0.04, 0.1],
    [0.3, 0.01, 0.02, 0.05],
    [0.44, 0.02, 0.004, 0.01],
  ],
  tone: turn => (turn > 0 ? BRONZE : BLACK),
};

export const skarv = () =>
  createBird({
    length: 1.2,
    poses: ['svoem', 'flyv', 'sid', 'toer'],
    low: 0.0,
    torso: TORSO,
    neck: NECK,
    wing: WING,
    fold: FOLD,
    feet: { foot: '#3a3140', height: 0.12, wide: 0.08, lift: 0.17, size: 1 },
    pitch: { svoem: 0.06, sid: 0.95, toer: 0.8 },
    beat: { speed: 11, inner: 0.5, outer: 0.45 },
  });
