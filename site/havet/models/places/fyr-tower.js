import { box, lathe, rod, slab, tube } from '../kit.js';
import { above, byHeight } from '../shared/tones.js';
import { pairs, within } from './shapes.js';
import { arch } from './props.js';

export const TOWER = [-1.6, 3.5, -1.6];
const STRIPES = ['#f0532d', '#fffaf0'];

const shaft = tower => {
  const rings = 6;
  const radius = part => 2.75 - 0.95 * part + 0.35 * Math.pow(1 - part, 6);
  const walls = Array.from({ length: rings + 1 }, (_, i) => [
    radius(i / rings),
    0.5 + (i / rings) * 12.8,
  ]);
  tower.add(lathe(pairs([3.5, -0.4, 3.5, 0.3, 3.2, 0.5, 3, 0.5]), 20), '#c3cad8');
  tower.add(lathe(walls, 22), (x, y) => STRIPES[Math.floor(((y - 0.5) / 12.8) * rings) % 2], {
    line: 2.6,
  });
};

const gallery = tower => {
  tower.add(
    lathe(pairs([1.8, 13, 2.55, 13.7, 2.75, 13.8, 2.75, 14.1, 1.5, 14.1]), 18),
    (x, y) => (y < 13.7 ? '#3b2a3f' : '#4a3d60'),
    { line: 2.4 },
  );
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    tower.add(rod(0.045, 0.045, 1, 4), '#4a3d60', {
      at: [Math.cos(angle) * 2.6, 14.6, Math.sin(angle) * 2.6],
      line: 1,
    });
  }
  const ring = Array.from({ length: 14 }, (_, i) => [
    Math.cos((i / 14) * Math.PI * 2) * 2.6,
    15.1,
    Math.sin((i / 14) * Math.PI * 2) * 2.6,
  ]);
  tower.add(tube(ring, 0.08, 20, 3, true), '#4a3d60', { line: 1.2 });
};

const lampRoom = tower => {
  tower.add(rod(1.5, 1.6, 0.6, 16), '#fffaf0', { at: [0, 14.4, 0] });
  tower.add(rod(1.42, 1.42, 2.2, 16), '#7d8fae', { at: [0, 15.75, 0], line: 1.6 });
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    tower.add(box(0.13, 2.2, 0.13), '#4a3d60', {
      at: [Math.cos(angle) * 1.5, 15.75, Math.sin(angle) * 1.5],
      turn: [0, -angle, 0],
      line: 0,
    });
  }
  tower.add(rod(1.53, 1.53, 0.1, 16), '#4a3d60', { at: [0, 15.7, 0], line: 0 });
};

const dome = tower => {
  tower.add(
    lathe(
      pairs([
        0, 16.8, 2.05, 16.8, 2.05, 17.05, 0.95, 18.3, 0.35, 18.75, 0.3, 19.2, 0.42, 19.45, 0.07,
        19.8, 0, 21,
      ]),
      14,
    ),
    byHeight(above([19.15, 17.6], ['#ffb43f', '#f0532d', '#d14e32'])),
    { line: 2.4 },
  );
};

const door = tower => {
  tower.add(slab(arch(1.5, 2.4), 0.5), '#fff9ee', { at: [0, 0.5, 2.85] });
  tower.add(slab(arch(1.14, 2.1), 0.7), '#3f9b6b', { at: [0, 0.5, 2.85], line: 1.6 });
  tower.add(rod(0.07, 0.07, 0.12, 6), '#ffb43f', {
    at: [0.36, 1.5, 3.24],
    turn: [1.57, 0, 0],
    line: 0,
  });
};

const windows = tower => {
  for (const [y, turn, z] of [
    [5.4, 0.25, 2.33],
    [9.2, -0.3, 2.02],
  ]) {
    const window = within(tower, { at: [0, y, 0], turn: [0, turn, 0] });
    window.add(slab(arch(0.95, 1.4), 0.3), '#fff9ee', { at: [0, 0, z], line: 1.6 });
    window.add(slab(arch(0.62, 1.12), 0.4), '#3b2a3f', { at: [0, 0.12, z], line: 0 });
    window.add(box(1.15, 0.14, 0.5), '#c3cad8', { at: [0, -0.05, z], line: 1.4 });
  }
};

const steps = tower => {
  for (let i = 0; i < 4; i++)
    tower.add(box(1.9 - i * 0.05, 0.22, 0.5), i % 2 ? '#a9b2c4' : '#c3cad8', {
      at: [0, 0.4 - i * 0.2, 3.5 + i * 0.38],
      line: 1.4,
    });
};

export const lighthouse = model => {
  const tower = within(model, { at: TOWER });
  shaft(tower);
  gallery(tower);
  lampRoom(tower);
  dome(tower);
  door(tower);
  windows(tower);
  steps(tower);
};
