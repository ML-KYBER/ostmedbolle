import { THREE, ball, box, createModel, lathe, rock, rod, shapeFrom, slab, tube } from '../kit.js';
import { above, byFacing, byHeight } from '../shared/tones.js';
import { TAU, facet, land, pairs, within } from './shapes.js';
import { gull, tuft } from './props.js';

const reach = angle => 1 + 0.13 * Math.sin(angle * 2 + 0.6) + 0.06 * Math.sin(angle * 5 + 1);
const SPOTS = [
  { x: -5.6, z: 4.4, turn: 0.4, long: 3.1, top: 1.5 },
  { x: 1.6, z: 6, turn: -0.2, long: 3.4, top: 1.25 },
  { x: 7.4, z: 2.2, turn: -0.7, long: 3, top: 1.6 },
];

const stone = (model, { x, z, turn, long, top }, seed) => {
  model.add(
    facet(
      land(
        pairs([0.72, 1, 0.94, 0.86, 1, 0.45, 0.92, -0.5]),
        angle => 1 + 0.07 * Math.sin(angle * 3 + seed) + 0.05 * Math.sin(angle * 5 + seed * 2),
        14,
      ).scale(long, top - 0.3, long * 0.55),
    ),
    byFacing(above([0.8, 0.4], ['#d5dbe6', '#c3cad8', '#97a1b6'])),
    { at: [x, 0.3, z], turn: [0, turn, 0], line: 2.4 },
  );
  model.add(
    land(
      [
        [0.86, 0.02],
        [1.12, -0.12],
      ],
      angle => 1 + 0.1 * Math.sin(angle * 4 + seed),
      14,
    ).scale(long, 1, long * 0.62),
    '#d8bf85',
    { at: [x, 0.62, z], turn: [0, turn, 0], line: 0 },
  );
};

const sign = model => {
  const board = within(model, { at: [-1.6, 0.8, -1.4], turn: [0, 0.12, 0.05], scale: 1.15 });
  for (const x of [-0.75, 0.75])
    board.add(box(0.17, 3, 0.15), '#8a5a3a', { at: [x, 1.2, -0.1], line: 1.6 });
  board.add(box(2.7, 2.1, 0.14), '#fff9ee', { at: [0, 2.35, 0], line: 2.2 });
  board.add(
    slab(
      shapeFrom(
        pairs([-0.62, 2.45, 0.62, 2.45, 0.56, 2.75, 0.3, 2.98, 0, 3.05, -0.3, 2.98, -0.56, 2.75]),
      ),
      0.2,
    ),
    '#d98a3d',
    { line: 1.4 },
  );
  board.add(box(1.4, 0.13, 0.22), '#ffb43f', { at: [0, 2.38, 0], line: 0 });
  board.add(slab(shapeFrom(pairs([-0.6, 2.3, -0.5, 2, 0.5, 2, 0.6, 2.3])), 0.2), '#b9692b', {
    line: 1.4,
  });
  for (const [x, y] of pairs([-0.25, 2.8, 0.05, 2.9, 0.3, 2.74]))
    board.add(rod(0.05, 0.05, 0.22, 5).rotateX(Math.PI / 2), '#fff6df', { at: [x, y, 0], line: 0 });
  board.add(new THREE.TorusGeometry(0.9, 0.09, 4, 22), '#d14e32', { at: [0, 2.45, 0.12], line: 0 });
  board.add(box(1.8, 0.17, 0.08), '#d14e32', { at: [0, 2.45, 0.16], turn: [0, 0, -0.78], line: 0 });
};

const wood = model => {
  const log = within(model, { at: [-8.8, 0.85, -1.6], turn: [0, 0.5, 0] });
  log.add(
    tube(
      [
        [-3, 0, 0],
        [-1, 0.25, 0.2],
        [1, 0.15, -0.1],
        [2.8, 0.6, 0.1],
      ],
      0.36,
      9,
      7,
    ),
    (x, y, z, nx, ny) => (ny > 0.35 ? '#d8cbb8' : '#b3a18a'),
    { line: 2.2 },
  );
  for (const points of [
    [
      [1, 0.2, 0],
      [1.6, 0.9, 0.2],
      [1.7, 1.6, 0.6],
    ],
    [
      [-0.8, 0.2, 0],
      [-1.3, 0.8, -0.2],
      [-1.2, 1.3, -0.6],
    ],
    [
      [2, 0.4, 0],
      [2.7, 0.3, 0.6],
      [3.3, 0.5, 1],
    ],
  ])
    log.add(tube(points, 0.13, 4, 5), '#c9b89f', { line: 1.6 });
};

const treasures = model => {
  const bucket = within(model, { at: [4.6, 0.78, 8.6], turn: [0, 0.4, 0] });
  bucket.add(
    lathe(pairs([0, 0, 0.4, 0, 0.55, 0.85, 0.44, 0.85, 0.36, 0.5, 0, 0.5]), 12),
    '#d14e32',
    { line: 1.8 },
  );
  bucket.add(new THREE.TorusGeometry(0.52, 0.035, 4, 12, Math.PI), '#fff9ee', {
    at: [0, 0.82, 0],
    turn: [0.7, 0, 0],
    line: 1.2,
  });
  bucket.add(rod(0.05, 0.05, 1.3, 5), '#ffb43f', {
    at: [1.05, 0.5, 0.1],
    turn: [0.1, 0, 0.3],
    line: 1.2,
  });
  bucket.add(box(0.44, 0.5, 0.06), '#ffb43f', {
    at: [1.25, 0, 0.12],
    turn: [0.1, 0, 0.3],
    line: 1.4,
  });
  for (const [x, z] of pairs([-0.9, 0.7, -1.7, 0.1]))
    bucket.add(lathe(pairs([0.42, 0, 0.36, 0.5, 0, 0.52]), 10), '#e6cd96', {
      at: [x, 0, z],
      line: 1.6,
    });
  const star = Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * TAU;
    const far = i % 2 ? 0.24 : 0.62;
    return [Math.cos(angle) * far, Math.sin(angle) * far];
  });
  model.add(slab(shapeFrom(star), 0.14).rotateX(-Math.PI / 2), '#ff8a5c', {
    at: [-1.6, 0.98, 9.6],
    turn: [0.1, 0.4, 0],
    line: 1.8,
  });
  for (const [x, z, tone] of [
    [-9.6, 5.6, '#fff9ee'],
    [9.6, 6, '#ffc2cc'],
    [-3.4, 9.8, '#fff9ee'],
  ])
    model.add(ball(0.3, 8, 4).scale(1, 0.5, 0.8), tone, { at: [x, 0.72, z], line: 1.4 });
};

export const buildSael = () => {
  const model = createModel();
  const group = new THREE.Group();
  model.add(
    land(pairs([12.6, 0.62, 13.8, 0.4, 15, 0, 16.2, -1.3]), reach, 44),
    byHeight(above([0.4, 0], ['#f3dfae', '#e6cd96', '#d8bf85'])),
    { line: 2.2 },
  );
  model.add(
    land(pairs([4, 1.15, 7.4, 0.95, 9.6, 0.6]), angle => reach(angle + 0.8), 32),
    '#f8e8c0',
    { at: [-1, 0, -0.8], line: 0 },
  );
  SPOTS.forEach((spot, i) => stone(model, spot, i * 2 + 1));
  sign(model);
  wood(model);
  treasures(model);
  for (const [x, z, size, seed] of [
    [10.8, -5.4, 1.1, 1],
    [12.2, -4, 0.7, 2],
    [-13.6, 5.4, 0.8, 4],
  ])
    model.add(rock(size, 0.7, seed), (px, y, pz, nx, ny) => (ny > 0.5 ? '#c3cad8' : '#97a1b6'), {
      at: [x, 0.3, z],
    });
  for (const [x, z, size] of [
    [1.2, -1.8, 1.5],
    [2.3, -2.6, 1.8],
    [0.6, -3.2, 1.6],
    [3.4, -1.6, 1.2],
    [-4.4, -2.6, 1.4],
    [-5.4, -3.6, 1.7],
    [8.6, -2, 1.3],
    [-9.4, 1.4, 1.1],
  ])
    tuft(model, [x, 0.75, z], size, size > 1.45 ? '#5fa873' : '#8fb96a');
  gull(model, { at: [-0.05, 4.56, -1.42], turn: [0, 0.7, 0], scale: 0.85 });
  group.add(model.build());
  return {
    group,
    parts: { spots: SPOTS.map(({ x, z, top }) => ({ x, y: top, z })) },
    shore: 15,
    shape: angle => 15 * reach(angle),
    dock: { x: 0, z: 20 },
    height: 5.4,
    update() {},
  };
};
