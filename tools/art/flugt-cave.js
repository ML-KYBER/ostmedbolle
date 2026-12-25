import { bats } from './flugt-cave/bats.js';
import { dripstone, flags, lantern } from './flugt-cave/fittings.js';
import { edge, ground } from './flugt-cave/ground.js';
import { fondue, geyser } from './flugt-cave/hazards.js';
import { rocks } from './flugt-cave/rocks.js';

const sheetFrames = [
  ...rocks,
  { name: 'grund', w: 4, h: 1.6, ax: 0, ay: 10, tile: true, draw: ground },
  { name: 'kant-v', w: 0.6, h: 1.6, ax: 42, ay: 10, draw: edge },
  {
    name: 'kant-h',
    w: 0.6,
    h: 1.6,
    ax: 18,
    ay: 10,
    draw: () => `<g transform="matrix(-1 0 0 1 60 0)">${edge()}</g>`,
  },
  { name: 'fondue-1', w: 2, h: 1.6, ax: 0, ay: 10, tile: true, draw: () => fondue(0) },
  { name: 'fondue-2', w: 2, h: 1.6, ax: 0, ay: 10, tile: true, draw: () => fondue(1) },
  ...[0, 1, 2, 3].map(i => ({
    name: `gejser-${i + 1}`,
    w: 1.6,
    h: 4,
    ax: 80,
    ay: 392,
    draw: () => geyser(i),
  })),
  ...bats,
  { name: 'lanterne', w: 0.9, h: 1, ax: 45, ay: 3, draw: lantern },
  { name: 'drypsten-ned', w: 1.4, h: 9, ax: 70, ay: 0, draw: () => dripstone(false) },
  { name: 'drypsten-op', w: 1.4, h: 9, ax: 70, ay: 900, draw: () => dripstone(true) },
  ...flags,
];
export { CAVE, HOT, GOLD, wrap, wave, sample, path, vertical } from './flugt-cave/paint.js';
export { sheetFrames };
