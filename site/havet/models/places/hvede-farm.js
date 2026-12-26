import { THREE, INK, ball, box, createModel, lathe, rock, rod, shapeFrom, slab } from '../kit.js';
import { interpolate } from '../shared/curves.js';
import { TAU, pairs, spar, within } from './shapes.js';
import { arch, gable, pane, sack } from './props.js';

export const MILL = [2.5, 4.4, -3.5];
export const HILL = pairs([0, 4.8, 6, 4.6, 12, 3.7, 17, 2.5, 19, 1.5]);
export const groundAt = distance => interpolate(HILL, distance);

export const mill = model => {
  const tower = within(model, { at: MILL });
  tower.add(lathe(pairs([3.7, -0.8, 3.6, 0, 3.4, 2.5]), 8), '#b9692b', { line: 2.4 });
  for (const [x, y, z] of [
    [-1.6, 0.6, 2.98],
    [2.1, 1.6, 2.72],
    [-2, 1.9, 2.72],
  ])
    tower.add(box(0.7, 0.28, 0.2), '#d98a3d', { at: [x, y, z], line: 0 });
  tower.add(rod(4.5, 4.3, 0.28, 16), '#a86a3c', { at: [0, 2.6, 0] });
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * TAU;
    tower.add(box(0.1, 0.85, 0.1), '#8a5a3a', {
      at: [Math.cos(angle) * 4.3, 3.1, Math.sin(angle) * 4.3],
      line: 0,
    });
  }
  tower.add(new THREE.TorusGeometry(4.3, 0.09, 3, 16).rotateX(Math.PI / 2), '#a86a3c', {
    at: [0, 3.55, 0],
    line: 1.2,
  });
  tower.add(
    lathe(pairs([3, 2.6, 2.55, 5.6, 2.2, 8.4, 2, 10.2]), 8),
    (x, y) => (y > 5 && y <= 8.6 ? '#fff6e2' : '#fff9ee'),
    { line: 2.6 },
  );
  tower.add(rod(2.35, 2.2, 0.35, 8), '#4a3d60', { at: [0, 10.25, 0] });
  tower.add(
    lathe(pairs([2.3, 10.4, 2.15, 11.4, 1.5, 12.4, 0.6, 13, 0, 13.1]), 9),
    (x, y) => (y > 12.2 ? '#a86a3c' : '#8a4b2c'),
    { line: 2.4, scale: [1, 1, 1.12] },
  );
  tower.add(rod(0.24, 0.3, 1.8, 8).rotateX(Math.PI / 2), '#8a5a3a', {
    at: [0, 11.1, 2.8],
    line: 1.6,
  });
  for (const side of [-1, 1])
    tower.add(spar([side * 0.9, 10.7, -2.2], [side * 0.15, 1.6, -5.4], 0.12, 0.12, 5), '#8a5a3a', {
      line: 1.4,
    });
  tower.add(slab(arch(1.7, 2.1), 0.4), '#fff9ee', { at: [0, -0.1, 3.22], line: 1.8 });
  tower.add(slab(arch(1.3, 1.85), 0.5), '#3f7fb5', { at: [0, -0.1, 3.24], line: 0 });
  for (const [y, z] of [
    [5.4, 2.42],
    [8, 2.12],
  ]) {
    tower.add(slab(arch(0.95, 1.3), 0.3), '#d9a066', { at: [0, y, z], line: 1.6 });
    tower.add(slab(arch(0.66, 1.06), 0.36), '#3b2a3f', { at: [0, y + 0.1, z], line: 0 });
  }
};

export const wings = () => {
  const model = createModel();
  for (let i = 0; i < 4; i++) {
    const wing = within(model, { turn: [0, 0, (i * Math.PI) / 2] });
    wing.add(box(0.24, 6.6, 0.2), '#8a5a3a', { at: [0, 3.3, 0], line: 1.8 });
    wing.add(box(1.34, 4.9, 0.08), i % 2 ? '#fff9ee' : '#fffdf6', {
      at: [0.82, 4.1, 0.02],
      line: 2,
    });
    wing.add(box(0.5, 4.9, 0.08), '#d9a066', { at: [-0.4, 4.1, 0.02], line: 1.6 });
    for (let k = 0; k < 5; k++)
      wing.add(box(2, 0.09, 0.14), '#a86a3c', { at: [0.42, 2.1 + k, 0.03], line: 0 });
  }
  model.add(ball(0.52, 10, 7), '#ff632c', { at: [0, 0, 0.12], line: 1.8 });
  return model.build();
};

const farmhouse = model => {
  const house = gable(model, {
    at: [-7.6, 3.5, 3.4],
    turn: 0.35,
    width: 4.6,
    depth: 6,
    wall: 2.1,
    roof: 2.3,
    walls: '#fff9ee',
    roofs: '#c9953a',
    over: 0.55,
  });
  house.add(box(4.72, 0.5, 6.1), '#a86a3c', { at: [0, 0.2, 0], line: 0 });
  house.add(box(1, 1.75, 0.16), '#3f7fb5', { at: [-1.1, 0.88, 3.02], line: 1.6 });
  pane(house, { at: [0.95, 1.25, 3.02], width: 1.25, height: 1 });
  pane(house, { at: [0, 3, 3.02], width: 0.85, height: 0.8 });
  house.add(box(0.8, 1.9, 0.8), '#d14e32', { at: [0.7, 4.4, -1.4], line: 1.8 });
  house.add(box(1, 0.2, 1), '#a9391f', { at: [0.7, 5.35, -1.4], line: 1.4 });
};

const trees = model => {
  for (const [x, z, size, seed] of [
    [12.6, -6, 2.5, 1],
    [16, -2.6, 2, 2],
    [-13.6, -5.4, 2.7, 3],
  ]) {
    const tree = within(model, { at: [x, groundAt(Math.hypot(x, z)) - 0.2, z] });
    tree.add(rod(0.22 * size * 0.6, 0.3 * size * 0.6, size * 1.2, 6), '#8a5a3a', {
      at: [0, size * 0.5, 0],
      line: 1.8,
    });
    tree.add(rock(size, 0.82, seed), (px, y, pz, nx, ny) => (ny > 0.1 ? '#5fa873' : '#3f9b6b'), {
      at: [0, size * 1.55, 0],
    });
    tree.add(
      rock(size * 0.66, 0.8, seed + 2),
      (px, y, pz, nx, ny) => (ny > 0 ? '#8fcf9a' : '#5fa873'),
      {
        at: [-size * 0.28, size * 2.2, size * 0.24],
        line: 0,
      },
    );
  }
};

const scarecrow = model => {
  const crow = within(model, { at: [9.4, groundAt(11.2), 6.3], turn: [0, 0.3, 0], scale: 1.15 });
  crow.add(rod(0.08, 0.1, 3.4, 5), '#8a5a3a', { at: [0, 1.7, 0], line: 1.4 });
  crow.add(box(2.9, 0.12, 0.12), '#8a5a3a', { at: [0, 2.6, 0], line: 1.2 });
  crow.add(
    slab(
      shapeFrom(
        pairs([
          -1.2, 2.9, 1.2, 2.9, 1.25, 2.3, 0.6, 2.35, 0.75, 1.2, -0.75, 1.2, -0.6, 2.35, -1.25, 2.3,
        ]),
      ),
      0.4,
    ),
    '#4a90c8',
    { line: 1.8 },
  );
  crow.add(ball(0.48, 9, 7), '#f3dfae', { at: [0, 3.35, 0], line: 1.8 });
  for (const x of [-0.17, 0.17]) crow.add(ball(0.06, 5, 4), INK, { at: [x, 3.42, 0.45], line: 0 });
  crow.add(box(0.36, 0.05, 0.06), INK, { at: [0.02, 3.15, 0.45], turn: [0, 0, 0.14], line: 0 });
  crow.add(rod(0.42, 0.42, 0.34, 9), '#fff9ee', { at: [0, 3.85, 0], line: 1.6 });
  crow.add(ball(0.62, 7, 5).scale(1, 0.62, 1), '#fffdf6', { at: [0, 4.2, 0], line: 1.8 });
};

const handcart = model => {
  const cart = within(model, { at: [-3.8, 1.95, 21], turn: [0, 0.5, 0] });
  cart.add(box(2, 0.6, 1.3), '#d14e32', { at: [0, 0.95, 0], line: 1.8 });
  for (const side of [-0.75, 0.75])
    cart.add(rod(0.55, 0.55, 0.12, 9).rotateX(Math.PI / 2), '#a86a3c', {
      at: [0, 0.55, side],
      line: 1.6,
    });
  for (const side of [-0.5, 0.5])
    cart.add(spar([0.9, 0.95, side], [2.4, 0.5, side], 0.06, 0.06, 4), '#8a5a3a', { line: 1.2 });
  sack(cart, { at: [-0.4, 1.2, 0], turn: [0, 0, 0.15], scale: 0.9 });
};

export const yard = model => {
  farmhouse(model);
  trees(model);
  scarecrow(model);
  handcart(model);
};

export const kite = () => {
  const model = createModel();
  model.add(spar([0, 0, 0], [0, 15.6, 0], 0.022, 0.022, 3), '#fff9ee', { line: 0 });
  const sail = within(model, { at: [0, 16.4, 0], turn: [-0.35, 0.3, 0.2] });
  for (const [points, tone] of [
    [[0, 0, 1.25, 0.5, 0, 1.6], '#ffb43f'],
    [[0, 0, 0, 1.6, -1.25, 0.5], '#ff632c'],
    [[0, 0, 0, -2, 1.25, 0.5], '#ff632c'],
    [[0, 0, -1.25, 0.5, 0, -2], '#ffb43f'],
  ])
    sail.add(slab(shapeFrom(pairs(points)), 0.06), tone, { line: 1.8 });
  for (let i = 0; i < 4; i++) {
    const x = -0.35 * Math.sin(i * 1.4);
    const y = -2.7 - i * 0.8;
    for (const side of [-1, 1])
      sail.add(
        slab(shapeFrom(pairs([0, 0, 0.4 * side, 0.22 * side, 0.4 * side, -0.22 * side])), 0.05),
        i % 2 ? '#d14e32' : '#fff9ee',
        {
          at: [x, y, 0],
          line: 1.4,
        },
      );
  }
  return model.build();
};
