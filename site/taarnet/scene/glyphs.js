import { ribbon } from './mesh-builder.js';

const DIGITS = {
  0: {
    closed: true,
    points: [
      [0.5, 1.4],
      [0.22, 1.15],
      [0.2, 0.4],
      [0.5, 0.1],
      [0.8, 0.4],
      [0.78, 1.15],
    ],
  },
  1: {
    sharp: true,
    points: [
      [0.28, 1.12],
      [0.56, 1.4],
      [0.56, 0.1],
    ],
  },
  2: {
    points: [
      [0.2, 1.08],
      [0.34, 1.34],
      [0.6, 1.4],
      [0.8, 1.2],
      [0.72, 0.86],
      [0.2, 0.1],
      [0.84, 0.1],
    ],
    corner: 5,
  },
  3: {
    points: [
      [0.2, 1.28],
      [0.5, 1.42],
      [0.76, 1.2],
      [0.66, 0.9],
      [0.44, 0.78],
      [0.72, 0.64],
      [0.8, 0.36],
      [0.54, 0.09],
      [0.2, 0.22],
    ],
    corner: 4,
  },
  4: {
    sharp: true,
    points: [
      [0.64, 0.1],
      [0.64, 1.4],
      [0.16, 0.5],
      [0.86, 0.5],
    ],
  },
  5: {
    points: [
      [0.78, 1.4],
      [0.3, 1.4],
      [0.24, 0.84],
      [0.5, 0.92],
      [0.76, 0.72],
      [0.78, 0.36],
      [0.52, 0.09],
      [0.2, 0.22],
    ],
    corner: 1,
    corner2: 2,
  },
  6: {
    points: [
      [0.72, 1.36],
      [0.42, 1.2],
      [0.24, 0.8],
      [0.22, 0.42],
      [0.4, 0.12],
      [0.62, 0.12],
      [0.78, 0.38],
      [0.7, 0.68],
      [0.48, 0.78],
      [0.27, 0.6],
    ],
  },
};
const STEPS = 5;

const spline = (points, closed) => {
  const count = points.length,
    at = i => points[closed ? (i + count) % count : Math.min(count - 1, Math.max(0, i))],
    out = [];
  for (let i = 0; i < count - (closed ? 0 : 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let step = 0; step < STEPS; step++) {
      const t = step / STEPS,
        blend = k =>
          0.5 *
          (2 * p1[k] +
            (p2[k] - p0[k]) * t +
            (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
            (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
      out.push([blend(0), blend(1)]);
    }
  }
  if (!closed) out.push(points[count - 1]);
  return out;
};

const dot = ([x, y], radius) =>
  Array.from({ length: 8 }, (_, i) => [
    x + Math.cos((i / 8) * Math.PI * 2) * radius,
    y + Math.sin((i / 8) * Math.PI * 2) * radius,
  ]);

const pieces = (points, corners) => {
  const cuts = [0, ...corners.filter(corner => corner != null), points.length - 1],
    runs = [];
  for (let i = 0; i + 1 < cuts.length; i++) runs.push(points.slice(cuts[i], cuts[i + 1] + 1));
  return runs;
};

export const digitShapes = (digit, width = 0.2) => {
  const glyph = DIGITS[digit] ?? DIGITS[0],
    runs = glyph.sharp
      ? glyph.points.slice(0, -1).map((point, i) => [point, glyph.points[i + 1]])
      : glyph.closed
        ? [spline(glyph.points, true)]
        : pieces(glyph.points, [glyph.corner, glyph.corner2]).map(run =>
            run.length > 2 ? spline(run, false) : run,
          ),
    shapes = [];
  for (const run of runs) {
    shapes.push(...ribbon(run, width, Boolean(glyph.closed)));
    if (!glyph.closed) shapes.push(dot(run[0], width / 2), dot(run[run.length - 1], width / 2));
  }
  return shapes;
};
