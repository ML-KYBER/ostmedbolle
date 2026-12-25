import { box, rod } from '../kit.js';
import { tiers } from '../shared/tones.js';
import { band, shell } from './hull.js';
import { buoyRing, cheeseWheel, deckPlate, mast, pane, porthole, railing } from './ship-parts.js';

const profile = {
  length: 4.5,
  round: 0.4,
  beam: u => 1.6 * (1 - Math.pow(Math.abs(u), u < 0 ? 2.6 : 6) * (u < 0 ? 0.9 : 0.24)),
  rim: u => 1.35 + (u < 0 ? 0.55 * u * u : 0.1 * u * u),
  deep: u => 2 - (u < 0 ? 0.4 : 0.2) * u * u,
};

const paint = tiers([0.4, 0.654], ['#fff9ee', '#ff632c', '#4a3d60']);

export const faerge = {
  length: 9,
  flag: [0, 2.2, 4.3],
  tones: ['#d1342f', '#fff9ee'],
  funnel: [0, 5, 2.4],
  build(model) {
    model
      .add(shell(profile, { rows: 16, caps: true }), band(profile, paint), { line: 2.6 })
      .add(
        shell(profile, { rows: 12, columns: 8, scale: 0.95, inward: true, reach: 0.97 }),
        '#e6d6bd',
        {
          line: 0,
        },
      );
    deckPlate(profile, 1.02, '#d9a066', model);
    model
      .add(box(2.3, 1.15, 2.2), (x, y, z, nx, ny) => (ny > 0.5 ? '#f3d79e' : '#fff9ee'), {
        at: [0, 1.65, 2.3],
        line: 2.2,
      })
      .add(box(2.6, 0.12, 2.5), '#ff632c', { at: [0, 2.28, 2.3], line: 1.8 })
      .add(box(1.7, 0.85, 1.2), '#fff9ee', { at: [0, 2.76, 1.9], line: 2.2 })
      .add(box(2, 0.12, 1.5), '#ff632c', { at: [0, 3.24, 1.9], line: 1.8 })
      .add(rod(0.3, 0.36, 1.2, 12), (x, y) => (y > 0.3 ? '#4a3d60' : '#ffb43f'), {
        at: [0, 3.85, 2.5],
        turn: [0.12, 0, 0],
        line: 2,
      });
    pane(model, [-0.42, 2.82, 1.29], [0.6, 0.4]);
    pane(model, [0.42, 2.82, 1.29], [0.6, 0.4]);
    for (const side of [-1, 1]) {
      pane(model, [side * 0.86, 2.82, 1.9], [0.7, 0.4], Math.PI / 2);
      for (const z of [1.6, 2.3, 3]) pane(model, [side * 1.16, 1.75, z], [0.42, 0.42], Math.PI / 2);
      for (const z of [-0.9, 0.1]) porthole(model, [side * 1.615, 0.93, z], 0.12, side);
      buoyRing(model, [side * 1.2, 1.85, 1.95], [0, Math.PI / 2, 0], 0.2);
    }
    cheeseWheel(model, [-0.7, 1.3, 0.3], [0, 0, 0]);
    cheeseWheel(model, [-0.7, 1.77, 0.3], [0, 0.6, 0], '#ffd27a');
    cheeseWheel(model, [0.72, 1.3, 0.35], [0, 0, 0], '#ffd27a');
    cheeseWheel(model, [0.05, 1.3, -0.85], [0, 0, 0], '#dd8a25');
    cheeseWheel(model, [0.05, 1.77, -0.85], [0, 0, 0]);
    cheeseWheel(model, [0.05, 1.68, -2.2], [0.2, 0.5, Math.PI / 2], '#ffd27a', 0.6);
    buoyRing(model, [0.05, 1.68, -2.2], [0, 0.5 + Math.PI / 2, 0], 0.68);
    railing(model, profile, -3.4, 0.9, 1.35, 6);
    mast(model, 0, 4.3, 1.1, 2.95, 0.045);
    mast(model, 0, 1.5, 3.3, 4.5, 0.04);
  },
};
