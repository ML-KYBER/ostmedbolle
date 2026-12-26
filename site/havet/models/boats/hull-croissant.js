import { loft, stick, patch } from '../shared/loft.js';
import { tiers } from '../shared/tones.js';
import { scatter, shell, spread } from './hull.js';

const ROWS = 27;
const LAYER = 3;
const profile = {
  length: 1.62,
  round: 0.8,
  beam: along => 0.82 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(along), 2.5) * 0.93), 0.75),
  rim: along => 0.5 + 0.34 * Math.pow(Math.abs(along), 3) + (along < 0 ? 0.12 * along * along : 0),
  deep: along => 0.86 - 0.54 * Math.pow(Math.abs(along), 2.5),
};
const swell = along => [0, 0.045, 0.045][Math.round(((along + 1) / 2) * ROWS) % LAYER];
const folded = {
  ...profile,
  beam: along => profile.beam(along) * (0.985 + swell(along)),
  deep: along => profile.deep(along) * (0.97 + swell(along)),
};

const crust = tiers([0.3, 0.7], ['#f0b765', '#dc8f3f', '#b9692b']);

const hornRing = (path, step, steps) => {
  const span = path.length - 1;
  const read = (at, column) => {
    const i = Math.min(span - 1, Math.floor(at));
    const share = at - i;
    const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map(
      k => path[Math.min(span, Math.max(0, k))][column] ?? 0,
    );
    return (
      b +
      0.5 * share * (c - a + share * (2 * a - 5 * b + 4 * c - d + share * (3 * (b - c) + d - a)))
    );
  };
  const at = (step / steps) * span;
  const [y, z, size, x] = [0, 1, 2, 3].map(column => read(at, column));
  const dy = read(Math.min(span, at + 0.01), 0) - read(Math.max(0, at - 0.01), 0);
  const dz = read(Math.min(span, at + 0.01), 1) - read(Math.max(0, at - 0.01), 1);
  const length = Math.hypot(dy, dz);
  const radius = size * (1.1 - 0.2 * ((step % 4) / 3));
  return Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * Math.PI * 2;
    const up = Math.sin(angle) * radius;
    return [x + Math.cos(angle) * radius, y + (up * dz) / length, z - (up * dy) / length];
  });
};

const tipTone = rings => {
  const middles = rings.map(ring => [
    ring.reduce((sum, p) => sum + p[1], 0) / ring.length,
    ring.reduce((sum, p) => sum + p[2], 0) / ring.length,
  ]);
  return (x, y, z) => {
    let best = 0;
    let near = 9;
    middles.slice(1).forEach(([middleY, middleZ], i) => {
      const away = Math.hypot((middles[i][0] + middleY) / 2 - y, (middles[i][1] + middleZ) / 2 - z);
      if (away < near) [near, best] = [away, i];
    });
    return best > rings.length - 5 ? '#b9692b' : crust(((best % 4) + 0.5) / 4);
  };
};

const horn = (model, path) => {
  const steps = 14;
  const rings = Array.from({ length: steps + 1 }, (_, i) => hornRing(path, i, steps));
  model.add(loft(rings, { caps: true }), tipTone(rings), { line: 2.2 });
};

const drips = part => 0.05 + 0.1 * Math.pow(Math.max(0, Math.sin(part * Math.PI * 12 + 0.4)), 3);

export const croissant = {
  profile,
  spots: {
    hook: [0, 1.3, -2.05],
    knife: [0.36, 0.74, 1.5],
    bow: [0, 0.3, -1.95],
    stern: [0, 0.2, 1.9],
    figure: [0, 1.12, -1.6],
    rig: 0,
  },
  build(model) {
    model
      .add(
        shell(folded, { rows: ROWS, caps: true }),
        (x, y, z) =>
          crust((Math.floor(((z / profile.length + 1) / 2) * ROWS + 0.001) % LAYER) / LAYER + 0.1),
        {
          line: 2.4,
        },
      )
      .add(
        shell(profile, {
          rows: 14,
          columns: 8,
          scale: 0.86,
          lift: 0.16,
          inward: true,
          reach: 0.95,
        }),
        (x, y) => (y > 0.3 ? '#ffe2a6' : '#f0c67e'),
        { line: 0 },
      )
      .add(
        spread(profile, { drips, thick: 0.07, steps: 50 }),
        (x, y, z, nx, ny) => (ny > 0.55 ? '#e8674a' : '#d14e32'),
        { line: 1.8 },
      );
    horn(model, [
      [0.56, -1.3, 0.36],
      [0.74, -1.66, 0.3],
      [1.0, -1.98, 0.21],
      [1.32, -2.12, 0.13],
      [1.5, -1.98, 0.05],
    ]);
    horn(model, [
      [0.36, 1.2, 0.27, 0],
      [0.48, 1.6, 0.26, -0.03],
      [0.66, 1.9, 0.2, -0.2],
      [0.92, 1.94, 0.14, -0.46],
      [1.1, 1.78, 0.05, -0.62],
    ]);
    scatter(profile, 18, 0.4).forEach(({ at, normal }) =>
      model.add(
        stick(
          patch(0.085, 6, 0.55),
          at.map((v, k) => v + normal.getComponent(k) * 0.02),
          normal,
        ),
        '#fff3d6',
        {
          line: 0,
        },
      ),
    );
  },
};
