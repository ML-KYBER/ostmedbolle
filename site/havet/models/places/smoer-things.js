import { THREE, INK, ball, box, lathe, rod, shapeFrom, slab } from '../kit.js';
import { TAU, land, pairs, within } from './shapes.js';

export const BUTTER = '#ffe27f';
export const LIGHT = '#fff0a8';
export const SHADE = '#f0c84a';
const PALE = '#fff8d2';

const curlTone = (x, y, z, nx, ny, nz) => {
  if (nz > 0.6) return LIGHT;
  if (nz < -0.6) return SHADE;
  return ny > 0.2 ? PALE : BUTTER;
};

const blockTone = (x, y, z, nx, ny) => {
  if (ny > 0.6) return PALE;
  return Math.abs(nx) > 0.6 ? LIGHT : BUTTER;
};

const wrapperTone = (x, y, z, nx, ny, nz) => {
  if (Math.abs(nz) > 0.6) return '#f4f7fb';
  return ny > 0.6 ? '#ffffff' : '#cdd8e6';
};

const spiral = (radius, depth) => {
  const outer = [];
  const inner = [];
  const turns = 1.45;
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const part = i / steps;
    const angle = -Math.PI / 2 + part * turns * TAU;
    const far = radius * (1 - 0.66 * part);
    const thick = radius * (0.24 - 0.08 * part);
    outer.push([Math.cos(angle) * far, Math.sin(angle) * far]);
    inner.unshift([Math.cos(angle) * (far - thick), Math.sin(angle) * (far - thick)]);
  }
  return slab(
    shapeFrom([
      [-radius * 1.35, -radius * 0.98],
      ...outer,
      ...inner,
      [-radius * 1.3, -radius * 0.82],
    ]),
    depth,
  );
};

export const curl = (model, { at, radius, depth, turn }) => {
  const roll = within(model, { at, turn: [0, turn, 0] });
  roll.add(spiral(radius, depth), curlTone, { at: [0, radius, 0], line: 2.4 });
};

const wrapper = butter => {
  const wrap = shapeFrom(
    pairs([
      -6.7, 0, -1.9, 0, -2.6, 0.9, -1.5, 1.8, -2.3, 2.7, -1.2, 3.7, -2.1, 4.5, -1.6, 5.34, -6.7,
      5.34,
    ]),
  );
  butter.add(slab(wrap, 6.3), wrapperTone, { line: 2.4 });
  for (const y of [1.35, 3.6])
    butter.add(box(4.1, 0.55, 6.42), '#4a90c8', { at: [-4.7, y, 0], line: 0 });
  butter.add(
    slab(
      shapeFrom(pairs([-1, -0.62, 1, -0.62, 1, -0.1, 0.62, 0.42, 0, 0.6, -0.62, 0.42, -1, -0.1])),
      6.44,
    ),
    '#d98a3d',
    {
      at: [-4.7, 2.5, 0],
      line: 1.6,
    },
  );
  butter.add(box(2.3, 0.2, 6.5), '#ffb43f', { at: [-4.7, 2.36, 0], line: 0 });
};

const blade = butter => {
  const knife = within(butter, { at: [0.4, 4.4, 0.4], turn: [0, -0.2, -0.1] });
  knife.add(
    slab(
      shapeFrom(
        pairs([-0.62, 0, 0.62, 0, 0.66, 3.1, 0.24, 3.5, -0.24, 3.5, -0.52, 2.9, -0.74, 1.2]),
      ),
      0.16,
    ),
    (x, y, z, nx) => (Math.abs(nx) > 0.5 ? '#a9b2c4' : '#e8eef5'),
    { line: 2.2 },
  );
  knife.add(rod(0.36, 0.36, 0.36, 9), '#ffb43f', { at: [0, 3.55, 0], line: 1.8 });
  knife.add(
    lathe(pairs([0.24, 3.7, 0.4, 4.4, 0.36, 5.5, 0.48, 6.5, 0.34, 7.1, 0, 7.25]), 10),
    '#ff632c',
    { line: 2.2 },
  );
  for (const y of [4.6, 5.7]) knife.add(ball(0.12, 6, 4), '#ffd27a', { at: [0, y, 0.38], line: 0 });
};

export const stick = model => {
  const butter = within(model, { at: [1.6, 3.2, -3.4], turn: [0, 0.32, 0] });
  const face = shapeFrom(
    pairs([
      -2.9, 0, 2.9, 0, 3, 0.5, 3, 4.7, 2.85, 5.05, 2.5, 5.2, -2.5, 5.2, -2.85, 5.05, -3, 4.7, -3,
      0.5,
    ]),
  );
  const piece = (depth, place) =>
    butter.add(slab(face, depth).rotateY(Math.PI / 2), blockTone, place);
  piece(10.4, { at: [-1.2, 0, 0], line: 2.6 });
  piece(0.95, { at: [5.15, 0, 0.1], turn: [0, 0, -0.16], line: 2.4 });
  piece(0.95, { at: [7.2, -0.1, 0.25], turn: [0, 0.06, -0.52], line: 2.4 });
  piece(0.95, { at: [10.3, 0.15, 0.9], turn: [0, 0.2, -1.42], line: 2.4, scale: [1, 0.94, 0.94] });
  wrapper(butter);
  blade(butter);
};

export const snowman = model => {
  const figure = within(model, { at: [-6.6, 3.15, 2.6], turn: [0, 0.12, 0], scale: 1.18 });
  figure.add(
    land(
      [
        [1.5, 0.28],
        [2, 0],
      ],
      angle => 1 + 0.16 * Math.sin(angle * 4),
      18,
    ),
    LIGHT,
    { line: 1.8 },
  );
  for (const [y, size] of pairs([1.05, 1.25, 2.75, 0.92, 4.05, 0.66]))
    figure.add(ball(size, 12, 7), PALE, { at: [0, y, 0], scale: [1, 0.93, 1], line: 2.2 });
  figure.add(rod(0.02, 0.13, 0.7, 6), '#ff632c', {
    at: [0, 4, 0.9],
    turn: [Math.PI / 2, 0, 0],
    line: 1.4,
  });
  for (const x of [-0.24, 0.24])
    figure.add(ball(0.085, 6, 4), INK, { at: [x, 4.25, 0.58], line: 0 });
  for (const [x, y] of pairs([-0.26, 3.74, -0.1, 3.67, 0.1, 3.67, 0.26, 3.74]))
    figure.add(ball(0.05, 4, 3), INK, { at: [x, y, 0.6], line: 0 });
  for (const y of [2.5, 2.95])
    figure.add(ball(0.09, 5, 4), '#8a5a3a', { at: [0, y, 0.9], line: 0 });
  figure.add(rod(0.72, 0.8, 0.32, 12), '#d14e32', { at: [0, 3.46, 0], line: 1.8 });
  figure.add(box(0.36, 1.1, 0.12), '#ff632c', {
    at: [0.42, 2.9, 0.85],
    turn: [-0.12, 0.2, 0.12],
    line: 1.6,
  });
  figure.add(rod(0.9, 0.9, 0.1, 14), '#4a3d60', {
    at: [0, 4.6, -0.05],
    turn: [-0.08, 0, 0.1],
    line: 1.8,
  });
  figure.add(rod(0.6, 0.52, 0.85, 12), '#4a3d60', {
    at: [-0.05, 5.05, -0.08],
    turn: [-0.08, 0, 0.1],
    line: 1.8,
  });
  figure.add(rod(0.57, 0.55, 0.22, 12), '#ffb43f', {
    at: [-0.02, 4.8, -0.07],
    turn: [-0.08, 0, 0.1],
    line: 0,
  });
  for (const side of [-1, 1])
    figure.add(rod(0.05, 0.08, 1.5, 5), '#8a5a3a', {
      at: [side * 1.4, 3.15, 0.1],
      turn: [0, 0, -side * 1],
      line: 1.4,
    });
};

export const beach = model => {
  const spot = within(model, { at: [7.6, 1.15, 10.4], turn: [0, -0.3, 0] });
  const shade = within(spot, { at: [0, 0, 0], turn: [-0.14, 0, 0.16] });
  shade.add(rod(0.07, 0.09, 4, 6), '#fff9ee', { at: [0, 1.9, 0], line: 1.6 });
  shade.add(
    lathe(pairs([2.5, 3.1, 1.7, 3.75, 0.7, 4.15, 0, 4.25]), 12),
    (x, y, z) => (Math.floor(((Math.atan2(z, x) + TAU) / TAU) * 12) % 2 ? '#fff9ee' : '#ff632c'),
    { line: 2.2 },
  );
  shade.add(new THREE.CircleGeometry(2.4, 12).rotateX(Math.PI / 2), '#b9391f', {
    line: 0,
    at: [0, 3.14, 0],
  });
  shade.add(ball(0.14, 7, 5), '#ffb43f', { at: [0, 4.3, 0], line: 1.4 });
  spot.add(box(1.5, 0.1, 3), '#7cc8f2', { at: [1.3, 0.06, 0.4], turn: [0, 0.2, 0], line: 1.6 });
  for (const z of [-0.8, 0, 0.8])
    spot.add(box(1.52, 0.12, 0.3), '#fff9ee', {
      at: [1.3 + Math.sin(0.2) * z, 0.06, 0.4 + z],
      turn: [0, 0.2, 0],
      line: 0,
    });
  spot.add(rod(0.26, 0.2, 0.36, 9), '#fff9ee', { at: [2.6, 0.2, 1.1], line: 1.4 });
};
