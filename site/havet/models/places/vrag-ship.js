import { INK, ball, box, rod, tube } from '../kit.js';
import { spar, within } from './shapes.js';
import { barrel, crate, lifebuoy } from './props.js';
import { hull, hullTones } from './ship.js';
import { write } from './letters.js';

const SHIP = { length: 21, beam: 6.4, depth: 6, sheer: 1.3, rake: 2.2 };
export const LIE = { at: [0.3, 5.4, -1.6], turn: [-0.44, 0.16, 0.13] };
const HOLES = new Set(['9,2', '10,2', '11,2', '8,3', '9,3', '10,3', '11,3', '10,4', '9,1']);
const NAVY = '#4a3d60';
const RUST = '#8f4a35';

const planking = wreck => {
  wreck.add(
    hull({ ...SHIP, hole: (i, j) => HOLES.has(`${i},${j}`) }),
    hullTones(SHIP, [NAVY, '#ff632c', NAVY, RUST, '#7a3b2b'], '#b98352'),
    { line: 2.6 },
  );
  wreck.add(
    hull({ ...SHIP, inside: true, inset: 0.94, rows: 12 }),
    (x, y) => (y > -2.2 ? '#352539' : '#2a1c2c'),
    {
      at: [0, -0.1, 0],
      line: 0,
    },
  );
};

const hold = wreck => {
  for (const x of [-1.6, 1.9])
    wreck.add(box(0.26, 4.6, 0.2), '#6b4a55', {
      at: [x, -2.6, 1.6],
      turn: [0.12, 0, 0],
      line: 1.2,
    });
  wreck.add(box(15, 0.12, 5), '#241826', { at: [-0.6, -0.3, 0], line: 0 });
  wreck.add(box(4.6, 0.24, 2.6), '#5a4050', { at: [0.2, -4.1, 0.9], line: 0 });
  crate(wreck, { at: [1.3, -3.95, 1.4], turn: [0, 0.4, 0], scale: 1.15 });
  barrel(wreck, { at: [-1.1, -3.95, 1.5], turn: [0, 0, 0.12] });
  for (const [x, y, turn] of [
    [-2.4, -1.7, 0.5],
    [2.7, -1.5, -0.7],
    [3, -3.9, 0.8],
  ])
    wreck.add(box(1.7, 0.34, 0.12), NAVY, {
      at: [x, y, 3.02 + 0.06 * y],
      turn: [-0.05, 0.1, turn],
      line: 1.6,
    });
};

const cabins = wreck => {
  wreck.add(box(8.2, 1.9, 4.2), '#f0e6d0', { at: [-3.4, 0.95, -0.1], line: 2.4 });
  wreck.add(box(8.6, 0.2, 4.6), '#fff9ee', { at: [-3.4, 1.98, -0.1], line: 1.8 });
  wreck.add(box(4.2, 1.6, 3.2), '#f0e6d0', { at: [-3.1, 2.8, -0.1], line: 2.4 });
  wreck.add(box(4.8, 0.2, 3.8), '#fff9ee', {
    at: [-3.1, 3.7, -0.1],
    turn: [0, 0, -0.06],
    line: 1.8,
  });
  for (let i = 0; i < 5; i++)
    wreck.add(rod(0.36, 0.36, 0.14, 10).rotateX(Math.PI / 2), i === 3 ? INK : '#8fb4cc', {
      at: [-6.4 + i * 1.5, 1.05, 2.02],
      line: 1.8,
    });
  for (let i = 0; i < 3; i++)
    wreck.add(box(0.85, 0.75, 0.14), i === 1 ? INK : '#8fb4cc', {
      at: [-4.4 + i * 1.3, 2.85, 1.52],
      line: 1.6,
    });
};

const brokenFunnel = wreck => {
  const funnel = within(wreck, { at: [-3.9, 3.7, -0.1], turn: [0, 0, 0.1] });
  const top = within(funnel, { at: [-0.1, 2.3, 0], turn: [0, 0, 0.72] });
  funnel.add(rod(1.08, 1, 2.5, 14), '#ff632c', { at: [0, 1.2, 0], line: 2.4 });
  funnel.add(ball(1.09, 12, 6), '#d14e32', { at: [-0.08, 2.4, 0], scale: [1, 0.5, 1], line: 1.8 });
  top.add(rod(1.06, 1.02, 0.95, 14), '#fff9ee', { at: [0, 0.55, 0], line: 2 });
  top.add(rod(1.12, 1.06, 1.1, 14), (x, y, z, nx, ny) => (ny > 0.6 ? INK : '#ff632c'), {
    at: [0, 1.5, 0],
    line: 2.4,
  });
  top.add(rod(0.42, 0.42, 0.1, 10).rotateX(Math.PI / 2), '#f0ae55', {
    at: [0, 0.6, 1.03],
    line: 1.6,
  });
};

const rigging = wreck => {
  wreck.add(rod(0.2, 0.26, 5.8, 7), '#a86a3c', { at: [4.6, 3.1, 0], line: 2 });
  for (let i = 0; i < 4; i++)
    wreck.add(rod(0.005, 0.1, 0.8, 4), '#d9a066', {
      at: [4.6 + 0.13 * Math.cos(i * 1.6), 6.25, 0.13 * Math.sin(i * 1.6)],
      turn: [0.2 * Math.sin(i), 0, 0.2 * Math.cos(i)],
      line: 1.2,
    });
  wreck.add(spar([4.9, 3.7, 0.2], [9.4, 0.7, 2.4], 0.17, 0.12, 7), '#a86a3c', { line: 2 });
  for (const [from, middle, to] of [
    [
      [4.6, 4, 0],
      [0.8, 2.6, 0.5],
      [-1, 3.6, 0.8],
    ],
    [
      [4.6, 3.6, 0.2],
      [6.2, 0.7, 2.4],
      [7.6, 1.1, 1.8],
    ],
    [
      [8.3, 0.7, 1.9],
      [8.5, -1.8, 1.9],
      [8.2, -4.2, 2],
    ],
  ])
    wreck.add(tube([from, middle, to], 0.055, 9, 4), '#f3dfae', { line: 1.2 });
};

const nameplate = wreck => {
  lifebuoy(wreck, { at: [5.6, -0.35, 3.05], turn: [-0.1, 0.12, 0.3], scale: 1.35 });
  write(wreck, 'Rundstykket', {
    size: 0.92,
    tone: '#fff9ee',
    at: [5.2, -2.35, 3.24],
    turn: [-0.1, 0.1, 0.02],
    weight: 0.15,
  });
};

const barnacles = wreck => {
  for (let i = 0; i < 16; i++) {
    const x = -8 + ((i * i * 1.7) % 15.6);
    if (Math.abs(x - 0.4) < 2.6) continue;
    wreck.add(rod(0.05, 0.2 + 0.07 * (i % 3), 0.2, 5).rotateX(Math.PI / 2), '#e9dfcb', {
      at: [x, -3.3 - ((i * 0.37) % 1.5), 2.78 - 0.55 * ((i * 0.37) % 1) - 0.004 * x * x],
      turn: [0.35, 0, 0],
      line: 1.2,
    });
  }
};

export const ship = model => {
  const wreck = within(model, LIE);
  planking(wreck);
  hold(wreck);
  cabins(wreck);
  brokenFunnel(wreck);
  rigging(wreck);
  nameplate(wreck);
  barnacles(wreck);
};
