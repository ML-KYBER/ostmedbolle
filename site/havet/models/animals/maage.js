import { createBird } from './bird.js';
import { birdEyes, cone } from './heads.js';
import { plate } from './limbs.js';

const WHITE = '#fffdf6';
const GREY = '#a9b2c4';
const BLACK = '#2b2f3e';

const torsoTone = (turn, z) => {
  if (turn > 0.55 && z > -0.12 && z < 0.24) return GREY;
  return turn < -0.55 ? '#e8e6e0' : WHITE;
};

const wingTone = (x, z, ny) => {
  if (x > 0.92) return WHITE;
  if (x > 0.76) return BLACK;
  return z > 0.05 || ny < -0.5 ? WHITE : GREY;
};

const foldTone = (turn, z) => {
  if (z > 0.3) return BLACK;
  return turn > -0.785 ? GREY : WHITE;
};

const TORSO = {
  stops: [
    [-0.3, 0.05, 0.01, 0.01],
    [-0.26, 0.05, 0.085, 0.085],
    [-0.1, 0.02, 0.14, 0.12, 0.125],
    [0.1, 0.02, 0.13, 0.11, 0.115],
    [0.28, 0.04, 0.07, 0.06, 0.06],
    [0.36, 0.05, 0.04, 0.02],
  ],
  tone: torsoTone,
  more: model =>
    model.add(
      plate(
        [
          [0.035, 0],
          [0.1, 0.19],
          [-0.1, 0.19],
          [-0.035, 0],
        ],
        1,
        { depth: 0.02 },
      ),
      WHITE,
      { at: [0, 0.05, 0.31], line: 1.8 },
    ),
};

const NECK = {
  at: [0.08, -0.2],
  stops: [
    [-0.3, 0.012, 0.01, 0.01],
    [-0.28, 0.012, 0.05, 0.048, 0.045],
    [-0.2, 0.02, 0.078, 0.078, 0.07],
    [-0.1, 0.008, 0.075, 0.07],
    [0.02, 0, 0.095, 0.085],
  ],
  tone: () => WHITE,
  more: (model, form) => {
    model
      .add(cone(0.032, 0.15, 6), '#ffc23f', { at: [0, 0.006, -0.28], line: 1.4 })
      .add(cone(0.017, 0.035, 5), '#d14e32', { at: [0, -0.015, -0.35], line: 0 });
    birdEyes(model, form, { z: -0.23, angle: 0.35, size: 0.017, tone: '#ffd27a', pupil: 0.6 });
  },
  bend: {
    svoem: [
      [0, -1.2],
      [0.4, -0.7],
      [0.7, 0],
      [1, 0.05],
    ],
    sid: [
      [0, -1.0],
      [0.4, -0.5],
      [0.7, 0.2],
      [1, 0.25],
    ],
    flyv: [
      [0, -0.1],
      [1, 0.12],
    ],
  },
};

const WING = {
  root: 0.1,
  wrist: 0.4,
  at: [0.08, -0.08],
  depth: 0.025,
  outline: [
    [0.06, -0.08],
    [0.4, -0.17],
    [0.68, -0.06],
    [1.0, 0.13],
    [0.72, 0.09],
    [0.4, 0.08],
    [0.06, 0.15],
  ],
  cuts: [
    [1, 0, 0.4],
    [1, 0, 0.76],
    [1, 0, 0.92],
    [0, 1, 0.05],
  ],
  tone: wingTone,
};

const FOLD = {
  out: 0.115,
  up: 0.065,
  tilt: 0.35,
  stops: [
    [-0.18, 0, 0.005, 0.005],
    [-0.08, 0, 0.032, 0.07],
    [0.12, 0, 0.032, 0.075],
    [0.3, 0.01, 0.018, 0.04],
    [0.48, 0.02, 0.004, 0.008],
  ],
  tone: foldTone,
};

export const maage = () =>
  createBird({
    length: 0.95,
    low: 0.07,
    torso: TORSO,
    neck: NECK,
    wing: WING,
    fold: FOLD,
    feet: { foot: '#f0a08c', height: 0.15, wide: 0.055, lift: 0.1, size: 0.75 },
    pitch: { sid: 0.2 },
    beat: { speed: 6.2, inner: 0.42, outer: 0.5, dihedral: 0.12, soar: 0.7 },
  });
