import { createBird } from './bird.js';
import { body } from '../shared/loft.js';
import { birdEyes, cone } from './heads.js';
import { plate } from './limbs.js';

const BROWN = '#7a573b';
const DEEP = '#573c2b';
const PALE = '#d2b88f';

const torsoTone = (turn, z) => {
  if (z < -0.24) return '#a98660';
  return turn > 0.3 ? BROWN : DEEP;
};

const TORSO = {
  stops: [
    [-0.42, 0.05, 0.01, 0.01],
    [-0.36, 0.05, 0.13, 0.12],
    [-0.14, 0.02, 0.2, 0.17, 0.18],
    [0.14, 0.01, 0.18, 0.15, 0.16],
    [0.36, 0.02, 0.09, 0.07, 0.08],
    [0.46, 0.03, 0.05, 0.03],
  ],
  tone: torsoTone,
  more: model =>
    model.add(
      plate(
        [
          [0.07, 0],
          [0.24, 0.26],
          [0.13, 0.36],
          [0, 0.42],
          [-0.13, 0.36],
          [-0.24, 0.26],
          [-0.07, 0],
        ],
        1,
        { depth: 0.03 },
      ),
      '#fffdf6',
      { at: [0, 0.03, 0.38], line: 2 },
    ),
};

const NECK = {
  at: [0.08, -0.3],
  stops: [
    [-0.34, 0.02, 0.01, 0.01],
    [-0.32, 0.02, 0.07, 0.065, 0.06],
    [-0.22, 0.03, 0.1, 0.095, 0.085],
    [-0.1, 0.01, 0.1, 0.095],
    [0.02, 0, 0.14, 0.13],
  ],
  tone: (turn, z) => (z < -0.12 ? PALE : '#c1a175'),
  more: (model, form) => {
    model.add(
      body(
        [
          [-0.5, -0.075, 0.006, 0.01],
          [-0.488, -0.035, 0.02, 0.045, 0.045],
          [-0.44, 0.01, 0.036, 0.05, 0.05],
          [-0.3, 0.015, 0.055, 0.06, 0.055],
        ],
        { sides: 7, parts: 2 },
      ).shape,
      '#ffc23f',
      { line: 1.6 },
    );
    birdEyes(model, form, { z: -0.27, angle: 0.38, size: 0.021, tone: '#ffe27f', pupil: 0.6 });
    for (const side of [-1, 1])
      model.add(cone(0.02, 0.1, 5), '#a98660', {
        at: [side * 0.07, 0.085, -0.22],
        turn: [-0.15, 0, 0],
        line: 0,
      });
  },
  bend: {
    sid: [
      [0, 0.1],
      [0.4, 0.1],
      [0.7, 0.85],
      [1, 1.05],
    ],
    flyv: [
      [0, -0.05],
      [1, 0.2],
    ],
  },
};

const WING = {
  root: 0.15,
  wrist: 0.75,
  at: [0.1, -0.12],
  depth: 0.045,
  outline: [
    [0.1, -0.18],
    [0.75, -0.24],
    [1.3, -0.17],
    [1.66, -0.02],
    [1.5, 0.02],
    [1.7, 0.12],
    [1.5, 0.13],
    [1.64, 0.26],
    [1.42, 0.22],
    [1.46, 0.35],
    [1.2, 0.29],
    [0.75, 0.32],
    [0.1, 0.34],
  ],
  cuts: [
    [1, 0, 0.75],
    [1, 0, 1.2],
    [0, 1, 0.06],
  ],
  tone: (x, z) => (z > 0.06 || x > 1.2 ? DEEP : BROWN),
};

const FOLD = {
  out: 0.165,
  up: 0.04,
  tilt: 0.3,
  stops: [
    [-0.28, 0, 0.005, 0.005],
    [-0.14, 0, 0.055, 0.12],
    [0.14, 0, 0.055, 0.13],
    [0.4, 0, 0.03, 0.08],
    [0.6, 0.01, 0.005, 0.015],
  ],
  tone: turn => (turn > 0 ? BROWN : DEEP),
};

export const oern = () =>
  createBird({
    length: 1.45,
    poses: ['flyv', 'sid'],
    low: 0.2,
    torso: TORSO,
    neck: NECK,
    wing: WING,
    fold: FOLD,
    feet: { foot: '#ffc23f', height: 0.16, wide: 0.1, lift: 0.2, size: 1.3, claws: true },
    pitch: { sid: 1.0 },
    beat: { speed: 4.4, inner: 0.42, outer: 0.4, dihedral: 0.06, soar: 0.55 },
  });
