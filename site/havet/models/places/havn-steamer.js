import { INK, box, lathe, rod, shapeFrom, slab } from '../kit.js';
import { pairs, spar, within } from './shapes.js';
import { lifebuoy } from './props.js';
import { hull, hullTones } from './ship.js';
import { write } from './letters.js';

const RED = '#d14e32';
const PURPLE = '#4a3d60';
const SHIP = { length: 11.6, beam: 3.8, depth: 5.2, sheer: 0.25, rake: 0.9 };

const funnelTone = (x, y) => {
  if (y < 0.5) return '#ff632c';
  if (y < 0.93) return '#fff9ee';
  return y < 1.5 && Math.abs(x) > 0 ? '#ff632c' : '#4a3d60';
};

const addFunnel = boat => {
  const funnel = within(boat, { at: [-0.75, 3.05, 0], turn: [0, 0, 0.04] });
  funnel.add(
    lathe(
      pairs([
        0.68, 0, 0.66, 0.5, 0.66, 0.94, 0.64, 1.5, 0.72, 1.52, 0.72, 1.66, 0.5, 1.66, 0.45, 1.2, 0,
        1.2,
      ]),
      14,
    ),
    funnelTone,
    { line: 2.2 },
  );
  funnel.add(rod(0.26, 0.26, 0.1, 10).rotateX(Math.PI / 2), '#f0ae55', {
    at: [0, 0.72, -0.66],
    line: 1.4,
  });
};

const addRigging = boat => {
  boat.add(rod(0.07, 0.09, 3.4, 6), '#8a5a3a', { at: [4.6, 1.5, 0], line: 1.8 });
  for (const [x, y] of pairs([2.4, 1.8, 5.9, 0.3]))
    boat.add(spar([4.6, 2.8, 0], [x, y, 0], 0.03, 0.03, 4), INK, { line: 0 });
  boat.add(slab(shapeFrom(pairs([0, 0, -0.9, 0.28, 0, 0.56])), 0.05), '#ffb43f', {
    at: [4.6, 2.65, 0],
    line: 1.6,
  });
  lifebuoy(boat, { at: [-3.6, 0.55, -1.5], turn: [0, 0, 0], scale: 0.7 });
  write(boat, 'Smørrebrød', {
    size: 0.5,
    tone: '#fff9ee',
    at: [-4.2, -1.62, -1.98],
    turn: [0, Math.PI, 0],
  });
};

export const steamer = model => {
  const boat = within(model, { at: [-8.8, 4.2, -6.4], turn: [0, Math.PI, 0] });
  boat.add(
    hull({ ...SHIP, rows: 16 }),
    hullTones(SHIP, [PURPLE, '#ff632c', PURPLE, RED, RED], '#d9a066'),
    { line: 2.4 },
  );
  boat.add(box(5.6, 1.9, 2.8), '#fff6e2', { at: [-0.5, 0.86, 0], line: 2.2 });
  boat.add(box(5.9, 0.14, 3.1), '#fff9ee', { at: [-0.5, 1.84, 0], line: 1.6 });
  boat.add(box(3.2, 1.1, 2.2), '#fff6e2', { at: [-0.3, 2.4, 0], line: 2.2 });
  boat.add(box(3.5, 0.14, 2.5), '#fff9ee', { at: [-0.3, 3, 0], line: 1.6 });
  addFunnel(boat);
  addRigging(boat);
};

export const shipWindows = (model, lit) => {
  const tone = lit ? '#ffe08a' : '#cfeafa';
  const options = lit ? { lamp: true, line: 0 } : { line: 0 };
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
