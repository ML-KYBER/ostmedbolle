import { ball, createModel, lathe, rod, shapeFrom, slab } from '../kit.js';
import { interpolate } from '../shared/curves.js';
import { byHeight, tiers } from '../shared/tones.js';
import { TAU, land, pairs, within } from './shapes.js';

const square = angle =>
  Math.pow(Math.pow(Math.abs(Math.cos(angle)), 7) + Math.pow(Math.abs(Math.sin(angle)), 7), -1 / 7);

const droop = far => -0.72 * Math.pow(Math.max(0, far - 1.12), 1.7);

const CROWN = pairs([0, 2.39, 0.34, 2.36, 0.72, 2.24, 1.1, 1.98, 1.32, 1.62, 1.4, 1.4]);

const baseTone = (x, y) => {
  if (y > 0.56) return '#f3d79e';
  return y < 0.16 ? '#b9692b' : '#d98a3d';
};

const spiral = () => {
  const spot = (i, width) => {
    const angle = -1.4 + (i / 14) * TAU * 0.92;
    const far = 0.33 * (1 - 0.6 * (i / 14)) - width;
    return [Math.cos(angle) * far, Math.sin(angle) * far];
  };
  const points = [];
  for (let i = 0; i <= 14; i++) points.push(spot(i, 0));
  for (let i = 14; i >= 0; i--) points.push(spot(i, 0.11));
  return points;
};

const slice = model => {
  const piece = within(model, { at: [0, 1.06, 0], turn: [0, 0.36, 0] });
  const sizes = [0.6, 1.02, 1.16, 1.3, 1.42];
  piece.add(
    land(
      [
        ...sizes.map(size => [size, angle => 0.09 + droop(size * square(angle))]),
        [1.42, angle => -0.09 + droop(1.42 * square(angle))],
        [1, -0.06],
      ],
      square,
      40,
    ),
    (x, y, z, nx, ny) => (ny > 0.25 ? '#ffb43f' : '#dd8a25'),
    { line: 2.2 },
  );
  for (const [angle, far, size] of [
    [Math.PI / 4 + 0.06, 1.58, 0.19],
    [Math.PI / 4 + 0.32, 1.34, 0.1],
    [(Math.PI * 3) / 4, 1.55, 0.17],
    [(Math.PI * 5) / 4, 1.55, 0.18],
    [(Math.PI * 7) / 4 - 0.05, 1.56, 0.15],
    [Math.PI / 2 - 0.12, 1.3, 0.12],
  ]) {
    const tilt = Math.atan((droop(far - 0.05) - droop(far + 0.05)) / 0.1);
    piece.add(rod(size, size, 0.05, 10), '#c97a12', {
      at: [Math.cos(angle) * far, 0.1 + droop(far), Math.sin(angle) * far],
      turn: [tilt, Math.PI / 2 - angle, 0],
      line: 1.3,
    });
  }
};

const base = model => {
  model.add(
    lathe(pairs([0, 0, 0.98, 0, 1.18, 0.14, 1.27, 0.4, 1.22, 0.62, 0, 0.66]), 26),
    baseTone,
    { line: 2.4 },
  );
};

const butter = model => {
  model.add(
    land(
      [
        [0.9, 0.86],
        [angle => 1.2 + 0.07 * Math.sin(angle * 9), 0.8],
        [angle => 1.27 + 0.09 * Math.sin(angle * 9), 0.7],
        [1.1, 0.6],
      ],
      undefined,
      36,
    ),
    '#ffe27f',
    { line: 2 },
  );
};

const swirl = model => {
  model.add(
    slab(shapeFrom(spiral()), 0.95),
    (x, y, z, nx, ny, nz) => (Math.abs(nz) > 0.5 ? '#fff0a8' : '#ffe27f'),
    {
      at: [-0.55, 0.76, 0.98],
      turn: [0, 0.15, 0],
      line: 1.8,
    },
  );
};

const crown = model => {
  model.add(
    lathe(
      pairs([
        0, 1.14, 1.16, 1.16, 1.34, 1.34, 1.32, 1.62, 1.1, 1.98, 0.72, 2.24, 0.34, 2.36, 0, 2.39,
      ]),
      26,
    ),
    byHeight(tiers([1.3, 1.6, 1.95], ['#f3d79e', '#c97a34', '#d98a3d', '#eaa552'])),
    { line: 2.4 },
  );
};

const glints = model => {
  for (const [turn, up, size] of [
    [-0.62, 0.92, 0.34],
    [-0.2, 1.06, 0.14],
  ]) {
    const glint = within(model, { at: [0, 1.32, 0], turn: [0, turn, 0] });
    glint.add(ball(size, 9, 5).scale(1.35, 0.55, 0.12), '#fff3d6', {
      at: [0, Math.sin(up) * 1.02, Math.cos(up) * 1.36],
      turn: [-up - 0.1, 0, 0.12],
      line: 0,
    });
  }
};

const seeds = model => {
  for (let i = 0; i < 26; i++) {
    const angle = i * 2.4;
    const far = 0.16 + 1.09 * Math.pow(i / 25, 0.62);
    const y = interpolate(CROWN, far);
    const tilt = Math.atan(
      (interpolate(CROWN, far - 0.04) - interpolate(CROWN, far + 0.04)) / 0.08,
    );
    model.add(ball(0.075, 5, 4).scale(0.85, 0.6, 1.5), '#fff6df', {
      at: [Math.cos(angle) * far, y + 0.02, Math.sin(angle) * far],
      turn: [tilt, Math.PI / 2 - angle, 0],
      line: 1.1,
    });
  }
};

export const bun = () => {
  const model = createModel();
  base(model);
  butter(model);
  swirl(model);
  slice(model);
  crown(model);
  glints(model);
  seeds(model);
  return model.build();
};
