import { INK, THREE, ball, box, lathe, rod, shapeFrom, slab } from '../kit.js';
import { pairs, spar, within } from './shapes.js';
import { lifebuoy } from './props.js';
import { hull, hullTones } from './ship.js';
import { write } from './letters.js';

const RED = '#d14e32',
  RED_DARK = '#b23f27',
  PURPLE = '#4a3d60',
  DARK = '#3b2a3f',
  SHIP = { length: 11.6, beam: 3.8, depth: 5.2, sheer: 0.25, rake: 0.9 };

export const boathouse = model => {
  const all = within(model, { at: [2.6, 2, 0] }),
    front = 2.7,
    deep = 5.8,
    middle = front - deep / 2,
    shape = shapeFrom(
      pairs([
        -3.8, 0, -2.52, 0, -2.52, 3.76, 2.56, 3.76, 2.56, 0, 3.8, 0, 3.8, 5.24, 0, 7.95, -3.8, 5.24,
      ]),
    );
  all.add(
    slab(shape, deep),
    (x, y, z, nx, ny, nz) => (Math.abs(nz) < 0.5 && Math.abs(x) < 2.6 && y < 3.8 ? DARK : RED),
    { at: [0, 0, middle], line: 2.4 },
  );
  all.add(box(5.2, 3.9, 0.2), DARK, { at: [0, 1.9, front - deep + 0.3], line: 0 });
  all.add(box(5.2, 0.12, 5.4), '#54406a', { at: [0, 0.06, middle], line: 0 });
  for (let i = 0; i < 16; i++) {
    const x = -3.36 + i * 0.44,
      from = x > -2.6 && x < 2.6 ? 5.3 : 0,
      to = 7.75 - Math.abs(x) * 0.72;
    all.add(new THREE.PlaneGeometry(0.05, to - from), RED_DARK, {
      at: [x, (from + to) / 2, front + 0.02],
      line: 0,
    });
  }
  all.add(box(7.6, 0.07, 0.06), INK, { at: [0, 5.26, front + 0.02], line: 0 });
  const slope = Math.atan2(3.04, 4.28),
    long = Math.hypot(3.04, 4.28);
  for (const side of [-1, 1])
    all.add(box(long + 0.2, 0.42, deep + 1), PURPLE, {
      at: [side * 2.1, 6.62, middle],
      turn: [0, 0, -side * slope],
      line: 2.4,
    });
  all.add(rod(0.54, 0.54, 0.2, 16).rotateX(Math.PI / 2), '#cbb98a', {
    at: [0, 6.32, front + 0.05],
    line: 2,
  });
  all.add(box(1.1, 0.06, 0.24), INK, { at: [0, 6.32, front + 0.12], line: 0 });
  all.add(box(0.06, 1.1, 0.24), INK, { at: [0, 6.32, front + 0.12], line: 0 });
  const sign = within(all, { at: [0.02, 4.54, front + 0.16], turn: [0, 0, 0.026] });
  sign.add(box(4.6, 1.16, 0.16), INK, { at: [0.1, -0.1, -0.06], line: 0 });
  sign.add(box(4.6, 1.16, 0.2), '#fff9ee', { line: 2.2 });
  write(sign, 'Bådhuset', { size: 0.62, tone: INK, at: [0, -0.28, 0.13] });
  const sail = within(all, { at: [-0.7, 0.42, 1.2], scale: 1 });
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
  const dinghy = within(all, { at: [1.1, 0.62, 1.1] });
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
  lifebuoy(all, { at: [3.16, 2.56, front + 0.15], scale: 1.22 });
  all.add(box(0.05, 1.5, 0.05), INK, { at: [-3.2, 2.6, front + 0.1], line: 0 });
  for (const [x, y, tone] of [
    [-3.2, 1.76, '#ff632c'],
    [-3.45, 2.56, '#7cc8f2'],
    [-2.95, 2.8, '#ffb43f'],
  ])
    all.add(ball(0.24, 8, 6).scale(1, 1.25, 0.8), tone, { at: [x, y, front + 0.22], line: 1.6 });
};

export const noticeBoard = model => {
  const all = within(model, { at: [-4.04, 2, 1.7] });
  for (const x of [-1.32, 1.32])
    all.add(box(0.2, 3.6, 0.2), '#8a5a3a', { at: [x, 1.8, -0.1], line: 1.8 });
  all.add(box(3.44, 2.24, 0.2), '#c98f55', { at: [0, 2.56, 0], line: 2.2 });
  all.add(slab(shapeFrom(pairs([-1.92, 0, 1.92, 0, 0, 0.66])), 0.9), PURPLE, {
    at: [0, 3.68, 0.05],
    line: 2.2,
  });
  for (const [x, y, wide, tall, tone, lean] of [
    [-1, 2.92, 0.88, 1.04, '#fff9ee', 0.05],
    [0.06, 3.08, 0.92, 0.88, '#ffe27f', -0.03],
    [1.08, 2.86, 0.8, 1.08, '#fff9ee', -0.07],
    [0.1, 2, 0.84, 0.8, '#cfeafa', 0.03],
  ]) {
    const note = within(all, { at: [x, y, 0.13], turn: [0, 0, lean] });
    note.add(box(wide, tall, 0.04), tone, { line: 1.3 });
    note.add(box(wide * 0.62, 0.05, 0.06), '#a89a8a', { at: [0, 0.08, 0], line: 0 });
    note.add(box(wide * 0.45, 0.05, 0.06), '#a89a8a', { at: [-0.08, -0.12, 0], line: 0 });
    note.add(ball(0.07, 5, 4), '#ff632c', { at: [0, tall / 2 - 0.12, 0.05], line: 0 });
  }
};

export const steamer = model => {
  const all = within(model, { at: [-8.8, 4.2, -6.4], turn: [0, Math.PI, 0] });
  all.add(
    hull({ ...SHIP, rows: 16 }),
    hullTones(SHIP, [PURPLE, '#ff632c', PURPLE, RED, RED], '#d9a066'),
    { line: 2.4 },
  );
  all.add(box(5.6, 1.9, 2.8), '#fff6e2', { at: [-0.5, 0.86, 0], line: 2.2 });
  all.add(box(5.9, 0.14, 3.1), '#fff9ee', { at: [-0.5, 1.84, 0], line: 1.6 });
  all.add(box(3.2, 1.1, 2.2), '#fff6e2', { at: [-0.3, 2.4, 0], line: 2.2 });
  all.add(box(3.5, 0.14, 2.5), '#fff9ee', { at: [-0.3, 3, 0], line: 1.6 });
  const funnel = within(all, { at: [-0.75, 3.05, 0], turn: [0, 0, 0.04] });
  funnel.add(
    lathe(
      pairs([
        0.68, 0, 0.66, 0.5, 0.66, 0.94, 0.64, 1.5, 0.72, 1.52, 0.72, 1.66, 0.5, 1.66, 0.45, 1.2, 0,
        1.2,
      ]),
      14,
    ),
    (x, y) =>
      y < 0.5
        ? '#ff632c'
        : y < 0.93
          ? '#fff9ee'
          : y < 1.5 && Math.hypot(x) > 0
            ? '#ff632c'
            : '#4a3d60',
    { line: 2.2 },
  );
  funnel.add(rod(0.26, 0.26, 0.1, 10).rotateX(Math.PI / 2), '#f0ae55', {
    at: [0, 0.72, -0.66],
    line: 1.4,
  });
  all.add(rod(0.07, 0.09, 3.4, 6), '#8a5a3a', { at: [4.6, 1.5, 0], line: 1.8 });
  for (const [x, y] of pairs([2.4, 1.8, 5.9, 0.3]))
    all.add(spar([4.6, 2.8, 0], [x, y, 0], 0.03, 0.03, 4), INK, { line: 0 });
  all.add(slab(shapeFrom(pairs([0, 0, -0.9, 0.28, 0, 0.56])), 0.05), '#ffb43f', {
    at: [4.6, 2.65, 0],
    line: 1.6,
  });
  lifebuoy(all, { at: [-3.6, 0.55, -1.5], turn: [0, 0, 0], scale: 0.7 });
  write(all, 'Smørrebrød', {
    size: 0.5,
    tone: '#fff9ee',
    at: [-4.2, -1.62, -1.98],
    turn: [0, Math.PI, 0],
  });
};

export const shipWindows = (model, lit) => {
  const tone = lit ? '#ffe08a' : '#cfeafa',
    options = lit ? { lamp: true, line: 0 } : { line: 0 };
  for (let i = 0; i < 5; i++)
    model.add(rod(0.28, 0.28, 0.14, 8).rotateX(Math.PI / 2), tone, {
      at: [-10.2 + i * 0.96, 5.2, -4.96 + (lit ? 0.03 : 0)],
      ...options,
    });
  for (let i = 0; i < 3; i++)
    model.add(box(0.48, 0.42, 0.14), tone, {
      at: [-9.26 + i * 0.74, 6.62, -5.26 + (lit ? 0.03 : 0)],
      ...options,
    });
};
