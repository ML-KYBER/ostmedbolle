import { THREE, INK, ball, createModel } from '../kit.js';
import { body, stick } from '../boats/forms.js';
import { eyes } from './limbs.js';
import { createPoses } from './spine.js';

const GINGER = '#d98a3d';
const WHITE = '#fff6e4';
const BROWN = '#5a3b2a';

const buildRing = () =>
  createModel()
    .add(
      new THREE.TorusGeometry(0.43, 0.15, 7, 20),
      (x, y) =>
        Math.floor(((Math.atan2(y, x) + Math.PI * 2 + 0.001) / (Math.PI * 2)) * 10) % 2
          ? '#fffdf6'
          : '#d14e32',
      { at: [0, 0.06, 0], turn: [Math.PI / 2, 0, 0], line: 2.2 },
    )
    .build();

const buildPig = () => {
  const model = createModel(),
    form = body(
      [
        [-0.56, 0.23, 0.01, 0.01],
        [-0.54, 0.23, 0.08, 0.075, 0.075],
        [-0.46, 0.25, 0.135, 0.13, 0.12],
        [-0.33, 0.27, 0.185, 0.19, 0.17],
        [-0.17, 0.24, 0.215, 0.21, 0.2],
        [0.08, 0.2, 0.27, 0.25, 0.22],
        [0.32, 0.17, 0.23, 0.2, 0.2],
        [0.47, 0.15, 0.1, 0.09, 0.1],
        [0.5, 0.15, 0.01, 0.01],
      ],
      { sides: 12, parts: 1 },
    );
  model.add(
    form.shape,
    (x, y, z) => {
      const turn = form.slope(x, y, z);
      if (z < -0.19) return turn > 1.05 || z < -0.5 ? WHITE : turn < -0.52 ? WHITE : GINGER;
      return z < 0.1 ? WHITE : BROWN;
    },
    { line: 2 },
  );
  eyes(model, form, -0.4, 0.42, 0.036, { white: 0.32 });
  for (const turn of [0.42, Math.PI - 0.42]) {
    const lid = ball(0.044, 6, 4);
    lid.scale(1.15, 0.5, 0.55);
    lid.translate(0, 0.031, 0.001);
    model.add(stick(lid, form.point(-0.4, turn), form.normal(-0.4, turn)), '#b9692b', {
      line: 1.1,
    });
  }
  model
    .add(ball(0.03, 6, 4), '#c9776a', { at: [0, 0.255, -0.558], scale: [1.2, 0.7, 0.6], line: 0 })
    .add(new THREE.BoxGeometry(0.075, 0.008, 0.01), INK, { at: [0, 0.196, -0.553], line: 0 });
  for (const side of [-1, 1]) {
    const ear = ball(0.09, 7, 4);
    ear.scale(1, 0.8, 0.3);
    model
      .add(ear, side > 0 ? BROWN : '#b9692b', {
        at: [side * 0.185, 0.4, -0.27],
        turn: [0.2, side * 0.75, -side * 0.75],
        line: 1.6,
      })
      .add(ball(0.05, 6, 4), '#e8b2a0', {
        at: [side * 0.13, 0.225, -0.42],
        scale: [0.9, 0.6, 1.5],
        line: 1.3,
      });
  }
  for (const [x, y, z, tilt] of [
    [0, 0.47, -0.2, 0.7],
    [0.05, 0.47, -0.17, 1],
    [-0.05, 0.465, -0.16, 1.1],
  ])
    model.add(new THREE.ConeGeometry(0.035, 0.13, 5), WHITE, {
      at: [x, y, z],
      turn: [tilt, x * 6, 0],
      line: 1.2,
    });
  return model.build();
};

export const andet = () => {
  const { weights, pose } = createPoses(['svoem', 'spring', 'dyk']),
    group = new THREE.Group(),
    ring = buildRing(),
    pig = buildPig();
  group.add(ring, pig);
  const update = t => {
    ring.rotation.set(0.05 * Math.sin(t * 1.5), 0, 0.05 * Math.cos(t * 1.2));
    pig.rotation.set(
      0.1 + 0.03 * Math.sin(t * 1.5 + 0.6) + 0.35 * weights.spring - 0.3 * weights.dyk,
      0.16 * Math.sin(t * 0.55) * weights.svoem,
      0.04 * Math.cos(t * 1.2 + 0.5),
    );
    pig.position.y = 0.015 * Math.sin(t * 3) + 0.16 * weights.spring - 0.14 * weights.dyk;
    ring.position.y = 0.05 * weights.spring - 0.04 * weights.dyk;
  };
  update(0);
  return { group, length: 1.16, pose, update, parts: { body: pig, ring } };
};
