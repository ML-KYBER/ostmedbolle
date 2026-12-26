import { smoothstep } from '../../../assets/js/core/easing.js';
import { THREE, ball, createModel } from '../kit.js';
import { body, patch, stick } from '../shared/loft.js';
import { both, eyes, fin, plate } from './limbs.js';
import { createSwimmer } from './swimmer.js';

const DARK = '#3f4a63';
const SKIN = '#4f5d7a';
const WHITE = '#f3f6fa';

const flipper = [
  [0, -0.35],
  [0.7, -0.42],
  [0.85, -0.3],
  [1.6, -0.22],
  [1.75, -0.08],
  [2.5, 0.12],
  [2.65, 0.28],
  [3.3, 0.62],
  [3.5, 0.95],
  [3.2, 1.05],
  [2.2, 0.72],
  [1, 0.4],
  [0, 0.4],
];
const fluke = both([
  [0, -0.35],
  [0.5, -0.3],
  [1.5, 0.05],
  [2.35, 0.75],
  [2.15, 0.85],
  [1.7, 0.78],
  [1.3, 0.86],
  [0.9, 0.76],
  [0.45, 0.72],
  [0, 0.48],
]);

const addSkin = (model, form) => {
  model
    .add(
      form.shape,
      (x, y, z) => {
        const turn = form.slope(x, y, z);
        if (turn > -0.39 || z > 1.9) return turn > 0.78 ? DARK : SKIN;
        return Math.floor((turn + Math.PI / 2) / (Math.PI / 8)) % 2 ? '#c6cfdd' : WHITE;
      },
      { line: 2.6 },
    )
    .add(
      fin(
        [
          [-0.95, -0.1],
          [-0.3, 0.2],
          [0.12, 0.42],
          [0.34, 0.4],
          [0.4, 0.2],
          [0.9, -0.12],
        ],
        0.16,
      ),
      DARK,
      { at: [0, 1, 1.7], line: 2.2 },
    )
    .add(
      plate(fluke, 1, {
        depth: 0.12,
        cuts: [
          [1, -0.72, 1.25],
          [-1, -0.72, 1.25],
          [0, 1, 0.42],
        ],
      }),
      (x, y, z, nx, ny) =>
        ny < -0.5 && Math.abs(x) > 0.3 && Math.abs(x) - 0.72 * z < 1.25 && z < 0.42 ? WHITE : DARK,
      { at: [0, 0, 5.65], line: 2.4 },
    );
};

const addFlippers = model => {
  for (const side of [-1, 1])
    model.add(
      plate(flipper, side, { depth: 0.14, cuts: [[1, 0, 0.7]] }),
      (x, y, z, nx, ny) => (Math.abs(x) < 0.7 && ny > 0 ? SKIN : WHITE),
      { at: [side * 1.1, -0.55, -2.9], turn: [0, -side * 0.35, -side * 0.42], line: 2.2 },
    );
};

const addKnobs = (model, form) => {
  for (const [z, turn, size] of [
    [-5.75, 1.57, 0.1],
    [-5.35, 1.57, 0.1],
    [-4.9, 1.57, 0.11],
    [-5.6, 0.7, 0.1],
    [-5.1, 0.55, 0.11],
    [-4.6, 0.62, 0.1],
    [-5.5, -0.35, 0.09],
    [-4.9, -0.3, 0.1],
  ])
    for (const angle of turn === 1.57 ? [turn] : [turn, Math.PI - turn])
      model.add(stick(ball(size, 5, 3), form.point(z, angle), form.normal(z, angle)), '#7687a6', {
        line: 1.4,
      });
};

const addBarnacles = (model, form) => {
  for (const [z, turn, size] of [
    [-5.7, -0.9, 0.12],
    [-5.4, 4.1, 0.14],
    [-2.2, 0.5, 0.1],
    [-1.9, 0.62, 0.07],
    [0.9, 2.4, 0.1],
    [2.6, 0.7, 0.09],
  ])
    model.add(stick(patch(size, 6), form.point(z, turn), form.normal(z, turn)), '#dfe6ee', {
      line: 0,
    });
};

const addBlowhole = model => {
  model
    .add(ball(0.2, 7, 4), DARK, { at: [0, 0.78, -3.65], scale: [1.2, 0.8, 1.6], line: 1.8 })
    .add(new THREE.CircleGeometry(0.07, 6), '#1f2536', {
      at: [0, 0.95, -3.7],
      turn: [0, -Math.PI / 2, 0],
      line: 0,
    });
};

const build = model => {
  const form = body(
    [
      [-6.1, 0.05, 0.01, 0.01],
      [-5.95, 0.05, 0.42, 0.2, 0.34],
      [-5.3, 0.06, 0.78, 0.36, 0.7],
      [-4.1, 0.05, 1.12, 0.66, 1.05],
      [-2.4, 0, 1.4, 1.15, 1.3],
      [-0.4, 0, 1.4, 1.3, 1.25],
      [1.6, 0, 1.05, 1.1, 0.95],
      [3.4, 0, 0.55, 0.7, 0.58],
      [4.9, 0, 0.2, 0.36, 0.3],
      [5.6, 0, 0.12, 0.16, 0.14],
    ],
    { sides: 16 },
  );
  addSkin(model, form);
  addFlippers(model);
  addKnobs(model, form);
  addBarnacles(model, form);
  addBlowhole(model);
  eyes(model, form, -4.0, -0.18, 0.11);
};

const spout = weights => {
  const group = new THREE.Group();
  const model = createModel();
  for (const [x, y, z, size] of [
    [0, 0.5, 0, 0.17],
    [0.05, 1.05, 0.05, 0.26],
    [-0.1, 1.65, 0.1, 0.36],
    [0.3, 2.15, 0.1, 0.4],
    [-0.42, 2.3, 0.18, 0.42],
    [0.02, 2.7, 0.22, 0.46],
    [0.62, 2.62, 0.15, 0.24],
    [-0.78, 2.72, 0.2, 0.22],
  ])
    model.add(ball(size, 8, 6), (px, py) => (py < -size * 0.35 ? '#cfe6f5' : '#fffdf6'), {
      at: [x, y, z],
      line: 1.8,
    });
  const plume = model.build();
  group.add(plume);
  group.position.set(0, 0.45, 0);
  return {
    group,
    parts: { spout: group },
    update(t) {
      const cycle = (t % 5) / 5;
      const burst = smoothstep(0, 0.12, cycle) * (1 - smoothstep(0.42, 0.62, cycle));
      const size = weights.blaas * burst;
      plume.visible = size > 0.03;
      plume.scale.set(0.5 + size * 0.7, size, 0.5 + size * 0.7);
    },
  };
};

const motion = (weights, frame) => {
  let time = 0;
  frame.angle = s =>
    0.1 * smoothstep(0, 5, s) * Math.sin(time * 1.4 - s * 0.4) * (1 - weights.hale) -
    s * (0.02 * weights.svoem + 0.13 * weights.ryg) +
    weights.blaas * (0.09 * (1 - smoothstep(-5.5, -2.5, s)) - 0.24 * smoothstep(-3.5, 1, s)) +
    weights.hale *
      (0.35 +
        1.05 * smoothstep(-1.5, 2.6, s) -
        0.72 * smoothstep(4.9, 5.9, s) +
        0.12 * Math.sin(time * 1.1));
  return t => {
    time = t;
    frame.lift = 0.09 * (1 - weights.hale) * Math.sin(t * 0.9);
  };
};

export const pukkelhval = () =>
  createSwimmer({
    length: 13,
    poses: ['svoem', 'ryg', 'hale', 'blaas'],
    from: -6.1,
    to: 6.6,
    steps: 36,
    build,
    motion,
    extra: spout,
    anchors: {
      svoem: [0, -0.75, 0],
      ryg: [1.2, -0.45, 0],
      hale: [3, -0.2, 0],
      blaas: [-3.7, -0.45, 0],
    },
  });
