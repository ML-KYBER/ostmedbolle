import { patch, stick } from '../shared/loft.js';
import { tiers } from '../shared/tones.js';
import { band, edgeOf, scatter, seed, shell, spread } from './hull.js';

const profile = {
  length: 1.75,
  beam: along =>
    0.8 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(along), along < 0 ? 2.2 : 3.6)), 0.6),
  rim: along => 0.52 + 0.14 * along * along + (along < 0 ? 0.2 * along * along : 0),
  deep: along => 0.86 * Math.pow(1 - (along < 0 ? 0.94 : 0.72) * Math.pow(Math.abs(along), 4), 0.5),
};

const runs = [
  [0.4, 0.2],
  [0.462, 0.3],
  [0.515, 0.14],
  [0.565, 0.36],
  [0.62, 0.15],
  [0.68, 0.3],
  [0.75, 0.2],
  [0.84, 0.3],
  [0.93, 0.18],
  [0.08, 0.26],
  [0.17, 0.16],
  [0.24, 0.32],
  [0.31, 0.15],
];

const drips = part =>
  runs.reduce((sum, [at, fall]) => sum + fall * Math.exp(-(((part - at) / 0.021) ** 4)), 0.08);

const crust = tiers([0.4, 0.85], ['#eaa552', '#d98a3d', '#b9692b']);

export const jolle = {
  profile,
  spots: {
    hook: [0, 0.8, -1.6],
    knife: [0.3, 0.72, 1.7],
    bow: [0, 0.3, -1.75],
    stern: [0, 0.2, 1.78],
    figure: [0, 0.9, -1.72],
    rig: 0,
  },
  build(model) {
    const edge = edgeOf(profile);
    model
      .add(shell(profile), band(profile, crust), { line: 2.4 })
      .add(
        shell(profile, {
          rows: 12,
          columns: 8,
          scale: 0.87,
          lift: 0.16,
          inward: true,
          reach: 0.93,
        }),
        (x, y) => (y > 0.3 ? '#f3d79e' : '#dfbb7c'),
        { line: 0 },
      )
      .add(spread(profile, { drips }), (x, y, z, nx, ny) => (ny > 0.55 ? '#ffd27a' : '#ffb43f'), {
        line: 2,
      });
    for (const { at, normal } of scatter(profile, 14, 0.1))
      model.add(stick(seed(1.2), at, normal), '#fff6df', { line: 1.4 });
    for (const [part, size] of [
      [0.46, 0.05],
      [0.555, 0.065],
      [0.39, 0.06],
      [0.64, 0.05],
      [0.3, 0.05],
      [0.22, 0.06],
      [0.74, 0.06],
      [0.83, 0.045],
    ]) {
      const { at, out } = edge(part);
      model.add(patch(size, 8), '#c97a12', {
        at: [at[0] + out[0] * 0.1, at[1] - 0.05, at[2] + out[1] * 0.1],
        turn: [0, Math.atan2(out[0], out[1]), 0],
        line: 0,
      });
    }
  },
};
