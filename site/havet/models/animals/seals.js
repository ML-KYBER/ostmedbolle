import { THREE, INK, ball } from '../kit.js';
import { body, patch, stick } from '../shared/loft.js';
import { eyes, plate } from './limbs.js';
import { smoothstep } from '../../sea/easing.js';
import { createSwimmer } from './swimmer.js';

const kinds = {
  spaettet: {
    size: 1,
    back: '#a9a190',
    side: '#c9c1ae',
    belly: '#e9e2d0',
    spot: '#6b6457',
    spots: 25,
    spotSize: 0.034,
    head: [
      [-0.98, 0.02, 0.001, 0.001],
      [-0.965, 0.02, 0.05, 0.045, 0.045],
      [-0.92, 0.02, 0.085, 0.07, 0.075],
      [-0.875, 0.025, 0.105, 0.105, 0.09],
      [-0.82, 0.035, 0.155, 0.16, 0.115],
      [-0.72, 0.035, 0.175, 0.175, 0.135],
      [-0.58, 0.02, 0.17, 0.165, 0.155],
    ],
    cheek: { x: 0.05, y: -0.012, z: -0.945, size: 0.045 },
    nose: { y: 0.05, z: -0.985, size: 0.026 },
    eye: { z: -0.838, angle: 0.52, size: 0.036 },
  },
  graasael: {
    size: 1.22,
    back: '#6f7785',
    side: '#949ca9',
    belly: '#c6cbd3',
    spot: '#4c5361',
    spots: 16,
    spotSize: 0.06,
    head: [
      [-1.08, 0.03, 0.001, 0.001],
      [-1.06, 0.03, 0.055, 0.065, 0.055],
      [-1.0, 0.03, 0.08, 0.095, 0.08],
      [-0.9, 0.035, 0.1, 0.125, 0.09],
      [-0.8, 0.035, 0.14, 0.145, 0.11],
      [-0.7, 0.035, 0.16, 0.15, 0.13],
      [-0.56, 0.02, 0.18, 0.165, 0.165],
    ],
    cheek: { x: 0.055, y: -0.008, z: -1.03, size: 0.05 },
    nose: { y: 0.075, z: -1.085, size: 0.03 },
    eye: { z: -0.815, angle: 0.6, size: 0.026 },
  },
};

const addSpots = (model, form, { spot, spots, spotSize }) => {
  for (let i = 0; i < spots; i++) {
    const z = -0.62 + 1.22 * ((i * 0.755 + 0.3) % 1),
      turn = -0.25 + 3.6 * ((i * 0.57 + 0.15) % 1);
    model.add(
      stick(
        patch(spotSize * (0.7 + 0.6 * ((i * 0.31) % 1)), 6, 0.75),
        form.point(z, turn),
        form.normal(z, turn),
      ),
      spot,
      { line: 0 },
    );
  }
};

const addFlippers = (model, back, side) => {
  model
    .add(
      plate(
        [
          [0, -0.07],
          [0.2, 0],
          [0.27, 0.1],
          [0.24, 0.17],
          [0.12, 0.15],
          [0, 0.08],
        ],
        side,
        { depth: 0.05 },
      ),
      back,
      { at: [side * 0.23, -0.14, -0.3], turn: [0, 0, -side * 0.55], line: 1.8 },
    )
    .add(
      plate(
        [
          [0, 0],
          [0.07, 0.02],
          [0.2, 0.22],
          [0.17, 0.27],
          [0.11, 0.25],
          [0.06, 0.28],
          [0.02, 0.24],
        ],
        side,
        { depth: 0.045 },
      ),
      back,
      { at: [side * 0.012, 0, 0.74], line: 1.8 },
    );
};

const addWhiskers = (model, { x, y, z }, side) => {
  for (const lift of [-0.25, 0.05, 0.35]) {
    const hair = new THREE.BoxGeometry(0.13, 0.006, 0.006);
    hair.translate(0.085, 0, 0);
    model.add(hair, '#fff9ee', {
      at: [side * (x + 0.02), y, z - 0.01],
      turn: [0, side > 0 ? 0.25 : Math.PI - 0.25, lift],
      line: 0,
    });
  }
};

const buildSeal = kind => model => {
  const { back, side: flank, belly, head, cheek, nose, eye } = kind,
    form = body(
      [
        ...head,
        [-0.3, 0, 0.27, 0.23, 0.24],
        [0, 0, 0.32, 0.27, 0.27],
        [0.32, 0, 0.25, 0.22, 0.24],
        [0.62, 0, 0.13, 0.13, 0.16],
        [0.8, -0.01, 0.06, 0.06, 0.08],
      ],
      { sides: 12 },
    ),
    tone = (x, y, z) => {
      const turn = form.slope(x, y, z);
      if (turn > 0.5) return back;
      return turn > -0.52 ? flank : belly;
    };
  model.add(form.shape, tone, { line: 2.2 });
  addSpots(model, form, kind);
  for (const side of [-1, 1]) {
    model.add(ball(cheek.size, 6, 4), belly, {
      at: [side * cheek.x, cheek.y, cheek.z],
      scale: [1, 0.85, 0.9],
      line: 1.4,
    });
    addFlippers(model, back, side);
    addWhiskers(model, cheek, side);
  }
  model.add(ball(nose.size, 7, 5), INK, {
    at: [0, nose.y, nose.z],
    scale: [1.3, 0.75, 0.8],
    line: 0,
  });
  eyes(model, form, eye.z, eye.angle, eye.size);
};

const motionOf = (weights, frame) => {
  let time = 0;
  frame.angle = s => {
    const neck = 1 - smoothstep(-0.72, -0.36, s),
      hind = smoothstep(0.3, 0.75, s),
      breath = 0.05 * Math.sin(time * 1.5);
    return (
      weights.lig *
        (-(0.62 + breath) * smoothstep(-0.05, -0.45, s) * (1 - 0.75 * neck) +
          (0.75 + breath * 2) * hind) +
      weights.kig * (-1.28 * (1 - neck) - 0.06 * neck) +
      weights.svoem *
        (-0.42 * (1 - neck) * (1 - smoothstep(-0.4, 0, s)) - 0.08 * (1 - neck) + 0.08 * neck)
    );
  };
  frame.drift = s =>
    weights.svoem * 0.13 * smoothstep(0.1, 0.95, s) * Math.sin(time * 5 - s * 2) +
    weights.lig * 0.03 * smoothstep(0.5, 0.95, s) * Math.sin(time * 1.1);
  return t => {
    time = t;
    frame.lift = (weights.kig * 0.03 + weights.svoem * 0.02) * Math.sin(t * 1.4);
    frame.roll = weights.lig * 0.07 * Math.sin(t * 0.5);
  };
};

const seal = id => () => {
  const kind = kinds[id],
    animal = createSwimmer({
      length: id === 'graasael' ? 2.55 : 1.95,
      poses: ['svoem', 'lig', 'kig'],
      from: -1.08,
      to: 1.05,
      build: buildSeal(kind),
      motion: motionOf,
      anchors: { svoem: [-0.75, 0.06, -0.75], lig: [0, 0.255, 0], kig: [-0.75, 0.1, 0] },
    });
  animal.parts.body.parent.children[0].scale.setScalar(kind.size);
  return animal;
};

export const spaettet = seal('spaettet');
export const graasael = seal('graasael');
