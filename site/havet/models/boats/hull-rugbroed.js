import { THREE, box, rod } from '../kit.js';
import { patch, stick } from '../shared/loft.js';
import { band, scatter, seed, shell, spread } from './hull.js';

const profile = {
  length: 1.72,
  round: 0.42,
  beam: along =>
    0.82 * (1 - Math.pow(Math.abs(along), along < 0 ? 3 : 7) * (along < 0 ? 0.62 : 0.16)),
  rim: along => 0.66 + (along < 0 ? 0.2 : 0.05) * along * along,
  deep: along => 1.02 - (along < 0 ? 0.42 : 0.2) * Math.pow(Math.abs(along), 3),
};

const drips = part => 0.07 + 0.14 * Math.pow(Math.max(0, Math.sin(part * Math.PI * 10 + 1.2)), 3);

const crisp = '#cf9a58';

const house = model => {
  const at = [0.2, 0, -0.12];
  model.add(box(0.72, 0.74, 0.46), (x, y, z, nx) => (Math.abs(nx) > 0.5 ? '#b98042' : crisp), {
    at: [at[0], 0.6, at[2]],
    line: 1.8,
  });
  for (const y of [0.42, 0.56, 0.7, 0.84])
    for (const x of [-0.27, -0.14, 0, 0.14, 0.27])
      if (y < 0.5 || Math.abs(x) > 0.2)
        model.add(patch(0.022, 5), '#8a5a3a', { at: [at[0] + x, y, at[2] + 0.232], line: 0 });
  model
    .add(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 14), '#8a5a3a', {
      at: [at[0], 0.68, at[2] + 0.235],
      turn: [Math.PI / 2, 0, 0],
      line: 1.4,
    })
    .add(new THREE.CylinderGeometry(0.105, 0.105, 0.02, 14), '#ffe9a8', {
      at: [at[0], 0.68, at[2] + 0.255],
      turn: [Math.PI / 2, 0, 0],
      line: 0,
      lamp: true,
    })
    .add(box(0.3, 0.2, 0.02), '#ffe9a8', {
      at: [at[0], 0.74, at[2] - 0.235],
      line: 1.4,
      lamp: true,
    })
    .add(box(0.9, 0.09, 0.64), '#6b4429', { at: [at[0], 1.0, at[2]], turn: [0.06, 0, 0], line: 2 })
    .add(box(0.82, 0.05, 0.56), '#ffe27f', {
      at: [at[0], 1.07, at[2]],
      turn: [0.06, 0, 0],
      line: 1.6,
    })
    .add(rod(0.05, 0.05, 0.3, 8), (x, y) => (y > 0.06 ? '#ff632c' : '#4a3d60'), {
      at: [at[0] + 0.26, 1.22, at[2] - 0.1],
      line: 1.6,
    });
};

export const rugbroed = {
  profile,
  spots: {
    hook: [0, 0.86, -1.6],
    knife: [0.34, 0.8, 1.76],
    bow: [0, 0.3, -1.72],
    stern: [0, 0.2, 1.74],
    figure: [0, 0.95, -1.62],
    rig: 0.34,
    sail: 0.88,
  },
  build(model) {
    model
      .add(
        shell(profile, { caps: true, rows: 14 }),
        (x, y, z, nx, ny, nz) =>
          nz > 0.9
            ? '#8a5a38'
            : band(profile, share => (share < 0.4 ? '#7a4d2e' : '#5c3a22'))(x, y, z),
        { line: 2.4 },
      )
      .add(
        shell(profile, {
          rows: 10,
          columns: 8,
          scale: 0.87,
          lift: 0.16,
          inward: true,
          reach: 0.93,
        }),
        (x, y) => (y > 0.34 ? '#a9784c' : '#94653d'),
        { line: 0 },
      )
      .add(
        spread(profile, { drips, thick: 0.1, steps: 50 }),
        (x, y, z, nx, ny) => (ny > 0.5 ? '#fff0a8' : '#ffe27f'),
        { line: 2 },
      );
    scatter(profile, 22, 0.23).forEach(({ at, normal }, i) =>
      model.add(stick(seed(1), at, normal), ['#e6c08a', '#c98f52', '#f3d79e'][i % 3], { line: 0 }),
    );
    for (const [x, y] of [
      [-0.5, 0.36],
      [-0.28, 0.1],
      [-0.08, 0.34],
      [0.12, 0.08],
      [0.52, 0.3],
      [-0.44, -0.02],
      [0.4, 0.02],
      [-0.12, 0.2],
    ])
      model.add(patch(0.05, 6, 0.6), '#e6c08a', {
        at: [x, y, 1.722],
        turn: [0, 0, x * 5],
        line: 0,
      });
    house(model);
  },
};
