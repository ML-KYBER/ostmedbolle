import { THREE, INK, ball, box, createModel, lathe, rod, shapeFrom, slab } from '../kit.js';
import { pairs, spar, within } from './shapes.js';
import { arch, lantern, pane } from './props.js';

export const CHEESE = '#ffb43f';
export const LIGHT = '#ffd27a';
export const SHADE = '#dd8a25';
export const DEEP = '#c97a12';
const FRONT = 10.1;

const frontDoor = model => {
  const door = within(model, { at: [11.6, 1.35, FRONT] });
  door.add(slab(arch(2, 2.7), 0.35), '#fff6e2', { line: 2 });
  door.add(slab(arch(1.5, 2.36), 0.5), '#d14e32', { line: 1.6 });
  for (const x of [-0.25, 0.25]) door.add(box(0.05, 2, 0.52), INK, { at: [x, 1, 0.01], line: 0 });
  door.add(ball(0.1, 6, 5), CHEESE, { at: [0.5, 1.1, 0.3], line: 1 });
  door.add(rod(0.2, 0.2, 0.1, 10).rotateX(Math.PI / 2), '#cfeafa', {
    at: [0, 1.75, 0.3],
    line: 1.4,
  });
  door.add(box(2.6, 0.3, 1.6), '#a9b2c4', { at: [0, -0.15, 0.8] });
  door.add(box(1.2, 0.07, 0.6), '#5fa873', { at: [0, 0.03, 1.05], line: 1.2 });
  lantern(door, { at: [1.5, 1.7, 0.5], scale: 1.2 });
  door.add(spar([1.5, 2.65, 0], [1.5, 2.65, 0.6], 0.05, 0.05, 4), '#4a3d60', { line: 1.2 });
  door.add(
    lathe(pairs([0.2, 0, 0.42, 0.02, 0.34, 0.22, 0.28, 0.22, 0.2, 0.1, 0, 0.1]), 8),
    (x, y) => (Math.hypot(x) < 0.3 && y > 0.05 && y < 0.18 ? '#fff9ee' : '#7cc8f2'),
    {
      at: [-1.75, -0.1, 1.6],
      line: 1.6,
    },
  );
  door.add(ball(0.24, 7, 4).scale(1, 0.4, 1), '#fff9ee', { at: [-1.75, 0.05, 1.6], line: 0 });
};

const sideWindow = model => {
  pane(model, { at: [14.8, 3.6, FRONT + 0.05], width: 1.4, height: 1.2 });
  model.add(box(1.7, 0.3, 0.5), '#8a5a3a', { at: [14.8, 2.85, FRONT + 0.35], line: 1.4 });
  for (const x of [14.3, 14.8, 15.3])
    model.add(ball(0.25, 5, 4), x === 14.8 ? '#fff9ee' : '#ff632c', {
      at: [x, 3.12, FRONT + 0.4],
      line: 1.2,
    });
};

const balcony = (model, [holeX, holeY, radius]) => {
  const ledge = within(model, { at: [holeX, holeY - radius * 0.62, FRONT] });
  ledge.add(box(2.5, 0.16, 1.1), '#d9a066', { at: [0, 0, 0.45], line: 1.6 });
  for (const x of [-1.15, -0.4, 0.4, 1.15])
    ledge.add(box(0.09, 0.62, 0.09), '#a86a3c', { at: [x, 0.35, 0.92], line: 1.1 });
  ledge.add(box(2.5, 0.1, 0.12), '#a86a3c', { at: [0, 0.68, 0.92], line: 1.2 });
  ledge.add(box(0.6, 0.62, 0.05), '#cfeafa', { at: [0.55, 0.36, 1.02], line: 1.2 });
  ledge.add(box(0.42, 0.45, 0.05), '#ffe27f', { at: [-0.35, 0.44, 1.02], line: 1.2 });
  for (const side of [-0.32, 0.32])
    ledge.add(
      spar([-0.85 + side, -5.6, 1.35], [-0.85 + side, 0.2, 0.95], 0.06, 0.06, 4),
      '#a86a3c',
      {
        line: 1.2,
      },
    );
  for (let i = 0; i < 8; i++)
    ledge.add(box(0.7, 0.07, 0.07), '#d9a066', {
      at: [-0.85, -5.1 + i * 0.68, 1.33 - i * 0.045],
      line: 0,
    });
};

export const home = (model, hole) => {
  frontDoor(model);
  sideWindow(model);
  balcony(model, hole);
};

export const mouse = () => {
  const model = createModel();
  const grey = '#c3cad8';
  model.add(lathe(pairs([0, -0.5, 0.45, -0.45, 0.42, 0.1, 0.3, 0.45, 0, 0.58]), 9), grey, {
    line: 1.8,
  });
  model.add(rod(0.03, 0.26, 0.55, 8), grey, { at: [0, 0.25, 0.42], turn: [1.4, 0, 0], line: 1.6 });
  model.add(ball(0.09, 6, 5), '#ff7f9a', { at: [0, 0.3, 0.7], line: 1.2 });
  for (const side of [-1, 1]) {
    model.add(
      rod(0.32, 0.32, 0.1, 10).rotateX(Math.PI / 2),
      (x, y, z, nx, ny, nz) => (nz > 0.5 ? '#ffc2cc' : grey),
      {
        at: [side * 0.38, 0.72, 0],
        turn: [0, -side * 0.3, 0],
        line: 1.8,
      },
    );
    model.add(ball(0.06, 5, 4), INK, { at: [side * 0.17, 0.42, 0.32], line: 0 });
  }
  return model.build();
};

export const heart = () => {
  const shape = new THREE.Shape();
  shape.moveTo(0, -1.3);
  shape.bezierCurveTo(-0.6, -0.7, -1.5, -0.2, -1.5, 0.55);
  shape.bezierCurveTo(-1.5, 1.4, -0.35, 1.5, 0, 0.7);
  shape.bezierCurveTo(0.35, 1.5, 1.5, 1.4, 1.5, 0.55);
  shape.bezierCurveTo(1.5, -0.2, 0.6, -0.7, 0, -1.3);
  return slab(shape, 0.6, 0, 5);
};

export const cavern = size =>
  slab(
    shapeFrom(
      pairs([-5.1, 0.9, 5.1, 0.9, 5.3, 3.2, 3.4, 6.1, 0, 7.1, -3.4, 5.9, -5.2, 3]).map(([x, y]) => [
        x * size,
        0.9 + (y - 0.9) * size,
      ]),
    ),
    0.1,
  );
