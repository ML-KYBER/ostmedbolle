import { INK, THREE, ball, box, createModel, rod, shapeFrom, slab } from '../kit.js';
import { pairs, within } from './shapes.js';
import { lifebuoy } from './props.js';
import { hull } from './ship.js';
import { write } from './letters.js';

const RED = '#d14e32';
const RED_DARK = '#b23f27';
const PURPLE = '#4a3d60';
const DARK = '#3b2a3f';
const FRONT = 2.7;
const DEEP = 5.8;
const MIDDLE = FRONT - DEEP / 2;
const STANDS = [2.6, 2, 0];

const addWalls = house => {
  const shape = shapeFrom(
    pairs([
      -3.8, 0, -2.52, 0, -2.52, 3.76, 2.56, 3.76, 2.56, 0, 3.8, 0, 3.8, 5.24, 0, 7.95, -3.8, 5.24,
    ]),
  );
  house.add(
    slab(shape, DEEP),
    (x, y, z, nx, ny, nz) => (Math.abs(nz) < 0.5 && Math.abs(x) < 2.6 && y < 3.8 ? DARK : RED),
    { at: [0, 0, MIDDLE], line: 2.4 },
  );
  house.add(box(5.2, 3.9, 0.2), DARK, { at: [0, 1.9, FRONT - DEEP + 0.3], line: 0 });
  house.add(box(5.2, 0.12, 5.4), '#54406a', { at: [0, 0.06, MIDDLE], line: 0 });
};

const addPlanks = house => {
  for (let i = 0; i < 16; i++) {
    const x = -3.36 + i * 0.44;
    const from = x > -2.6 && x < 2.6 ? 5.3 : 0;
    const to = 7.75 - Math.abs(x) * 0.72;
    house.add(new THREE.PlaneGeometry(0.05, to - from), RED_DARK, {
      at: [x, (from + to) / 2, FRONT + 0.02],
      line: 0,
    });
  }
  house.add(box(7.6, 0.07, 0.06), INK, { at: [0, 5.26, FRONT + 0.02], line: 0 });
};

const addRoof = house => {
  const slope = Math.atan2(3.04, 4.28);
  const long = Math.hypot(3.04, 4.28);
  for (const side of [-1, 1])
    house.add(box(long + 0.2, 0.42, DEEP + 1), PURPLE, {
      at: [side * 2.1, 6.62, MIDDLE],
      turn: [0, 0, -side * slope],
      line: 2.4,
    });
};

const addClock = house => {
  house.add(rod(0.54, 0.54, 0.2, 16).rotateX(Math.PI / 2), '#cbb98a', {
    at: [0, 6.32, FRONT + 0.05],
    line: 2,
  });
  house.add(box(1.1, 0.06, 0.24), INK, { at: [0, 6.32, FRONT + 0.12], line: 0 });
  house.add(box(0.06, 1.1, 0.24), INK, { at: [0, 6.32, FRONT + 0.12], line: 0 });
};

const addSign = house => {
  const sign = within(house, { at: [0.02, 4.54, FRONT + 0.16], turn: [0, 0, 0.026] });
  sign.add(box(4.6, 1.16, 0.16), INK, { at: [0.1, -0.1, -0.06], line: 0 });
  sign.add(box(4.6, 1.16, 0.2), '#fff9ee', { line: 2.2 });
  write(sign, 'Bådhuset', { size: 0.62, tone: INK, at: [0, -0.28, 0.13] });
};

const addSail = house => {
  const sail = within(house, { at: [-0.7, 0.42, 1.2], scale: 1 });
  sail.add(
    slab(shapeFrom(pairs([0, 0, 0, 2.9, -0.16, 2.86, -1.74, 0.26, -1.66, 0.06])), 0.08),
    '#ffb43f',
    { line: 2 },
  );
  for (const [x, y, r] of [
    [-0.48, 0.52, 0.22],
    [-1.1, 0.42, 0.17],
    [-0.34, 1.2, 0.17],
    [-0.76, 1, 0.12],
    [-0.22, 1.85, 0.12],
  ])
    sail.add(rod(r, r, 0.12, 9).rotateX(Math.PI / 2), '#dd8a25', { at: [x, y, 0], line: 1.2 });
  sail.add(rod(0.06, 0.06, 3.3, 6), '#8a5a3a', { at: [0.05, 1.3, 0], line: 1.6 });
};

const addDinghy = house => {
  const dinghy = within(house, { at: [1.1, 0.62, 1.1] });
  dinghy.add(
    hull({
      length: 2.3,
      beam: 0.9,
      depth: 0.45,
      sheer: 0.1,
      rake: 0.12,
      rows: 8,
      levels: [0, 0.4, 0.8, 1],
    }),
    (x, y) => (y > -0.12 ? '#ffb43f' : '#d98a3d'),
    { line: 1.8 },
  );
  dinghy.add(rod(0.05, 0.05, 2.1, 5), '#8a5a3a', { at: [0.2, 1, 0], line: 1.4 });
  dinghy.add(slab(shapeFrom(pairs([0.24, 2, 1.08, 0.35, 0.24, 0.35])), 0.05), '#e8f3ff', {
    line: 1.6,
  });
  dinghy.add(box(0.42, 0.09, 0.08), '#6d8fd6', { at: [0.58, 0.55, 0], line: 0 });
  dinghy.add(box(0.28, 0.09, 0.08), '#6d8fd6', { at: [0.48, 0.95, 0], line: 0 });
};

const addDecorations = house => {
  lifebuoy(house, { at: [3.16, 2.56, FRONT + 0.15], scale: 1.22 });
  house.add(box(0.05, 1.5, 0.05), INK, { at: [-3.2, 2.6, FRONT + 0.1], line: 0 });
  for (const [x, y, tone] of [
    [-3.2, 1.76, '#ff632c'],
    [-3.45, 2.56, '#7cc8f2'],
    [-2.95, 2.8, '#ffb43f'],
  ])
    house.add(ball(0.24, 8, 6).scale(1, 1.25, 0.8), tone, { at: [x, y, FRONT + 0.22], line: 1.6 });
};

export const boathouse = model => {
  const house = within(model, { at: STANDS });
  addWalls(house);
  addPlanks(house);
  addRoof(house);
  addClock(house);
  addSign(house);
  addSail(house);
  addDinghy(house);
  addDecorations(house);
};

/** The doors and the plank across them, as they are until the captain opens. */
export const shutDoors = () => {
  const model = createModel();
  const house = within(model, { at: STANDS });
  for (const x of [-1.24, 1.28]) {
    house.add(box(2.48, 3.72, 0.14), RED, { at: [x, 1.87, FRONT], line: 1.8 });
    for (const y of [0.42, 3.32])
      house.add(box(2.12, 0.36, 0.1), '#e0654a', { at: [x, y, FRONT + 0.1], line: 1.4 });
  }
  const plank = within(house, { at: [0, 1.9, FRONT + 0.22], turn: [0, 0, 0.1] });
  plank.add(box(5.9, 0.58, 0.12), '#c98f55', { line: 2 });
  for (const x of [-2.72, 2.72]) plank.add(ball(0.08, 5, 4), INK, { at: [x, 0, 0.07], line: 0 });
  return model.build();
};

export const noticeBoard = model => {
  const board = within(model, { at: [-4.04, 2, 1.7] });
  for (const x of [-1.32, 1.32])
    board.add(box(0.2, 3.6, 0.2), '#8a5a3a', { at: [x, 1.8, -0.1], line: 1.8 });
  board.add(box(3.44, 2.24, 0.2), '#c98f55', { at: [0, 2.56, 0], line: 2.2 });
  board.add(slab(shapeFrom(pairs([-1.92, 0, 1.92, 0, 0, 0.66])), 0.9), PURPLE, {
    at: [0, 3.68, 0.05],
    line: 2.2,
  });
  for (const [x, y, wide, tall, tone, lean] of [
    [-1, 2.92, 0.88, 1.04, '#fff9ee', 0.05],
    [0.06, 3.08, 0.92, 0.88, '#ffe27f', -0.03],
    [1.08, 2.86, 0.8, 1.08, '#fff9ee', -0.07],
    [0.1, 2, 0.84, 0.8, '#cfeafa', 0.03],
  ]) {
    const note = within(board, { at: [x, y, 0.13], turn: [0, 0, lean] });
    note.add(box(wide, tall, 0.04), tone, { line: 1.3 });
    note.add(box(wide * 0.62, 0.05, 0.06), '#a89a8a', { at: [0, 0.08, 0], line: 0 });
    note.add(box(wide * 0.45, 0.05, 0.06), '#a89a8a', { at: [-0.08, -0.12, 0], line: 0 });
    note.add(ball(0.07, 5, 4), '#ff632c', { at: [0, tall / 2 - 0.12, 0.05], line: 0 });
  }
};
