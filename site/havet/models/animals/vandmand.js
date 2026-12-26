import { THREE, createModel, lathe, tube } from '../kit.js';
import { ghostly } from './ghost.js';
import { createPoses } from './poses.js';

const dome = x => 0.15 - 0.62 * x * x;

const buildBell = () => {
  const model = createModel();
  model.add(
    lathe(
      [
        [0, 0.15],
        [0.16, dome(0.16)],
        [0.3, dome(0.3)],
        [0.41, 0.03],
        [0.45, -0.03],
        [0.42, -0.07],
        [0.25, -0.02],
        [0, 0.0],
      ].toReversed(),
      18,
    ),
    (x, y, z) => (Math.hypot(x, z) > 0.31 ? '#c7b6ea' : '#e6dcf8'),
    { line: 2 },
  );
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.3;
    const points = Array.from({ length: 7 }, (_, k) => {
      const turn = angle + Math.PI + 0.75 + (k / 6) * (Math.PI * 2 - 1.5);
      const x = Math.cos(angle) * 0.145 + Math.cos(turn) * 0.075;
      const z = Math.sin(angle) * 0.145 + Math.sin(turn) * 0.075;
      return [x, dome(Math.hypot(x, z)) + 0.008, z];
    });
    model.add(tube(points, 0.018, 8, 4), '#9a62b8', { line: 0 });
  }
  return model.build();
};

const buildArms = () => {
  const model = createModel();
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const inner = i % 3 === 0;
    const reach = inner ? 0.1 : 0.4;
    const long = inner ? 0.62 : 0.3;
    const [x, z] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
    model.add(
      tube(
        [
          [x, -0.03, z],
          [x * 1.15 + 0.03, -long * 0.5, z * 1.15],
          [x * 0.95 - 0.02, -long, z * 0.95],
        ],
        inner ? 0.035 : 0.012,
        3,
        4,
      ),
      inner ? '#d9b9ea' : '#cdbcf0',
      { line: inner ? 1.4 : 0 },
    );
  }
  return model.build();
};

export const vandmand = () => {
  const { weights, pose } = createPoses(['svoem', 'spring', 'dyk']);
  const group = new THREE.Group();
  const inner = new THREE.Group();
  const bell = buildBell();
  const arms = buildArms();
  ghostly(bell, { opacity: 0.86, glow: '#b48cff', shine: 0.12 });
  inner.add(bell, arms);
  group.add(inner);
  const update = t => {
    const beat = Math.pow(0.5 + 0.5 * Math.sin(t * 2.2), 2);
    const squeeze = 0.13 * beat;
    bell.scale.set(1 - squeeze, 1 + squeeze * 1.6, 1 - squeeze);
    arms.scale.set(1 - squeeze * 1.3, 1 + 0.25 * beat, 1 - squeeze * 1.3);
    inner.position.y = -0.01 + 0.02 * beat - 0.22 * weights.dyk;
    inner.rotation.set(
      0.08 * Math.sin(t * 0.7) - 0.5 * weights.dyk + 0.4 * weights.spring,
      t * 0.12,
      0.08 * Math.cos(t * 0.6),
    );
  };
  update(0);
  return { group, length: 0.9, pose, update, parts: { body: inner } };
};
