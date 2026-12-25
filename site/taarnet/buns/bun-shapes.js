import { bunMarks } from './bun-marks.js';
import { arcPoints, createBuilder, lathe } from '../scene/mesh-builder.js';
import { linearOf } from '../scene/tones.js';

const WHITE = { day: [1, 1, 1], night: [1, 1, 1] };
const tone = hex => ({ day: linearOf(hex), night: linearOf(hex) });
const still = vector => vector;
const SEGMENTS = 16;
const HULL_SEGMENTS = 12;
const FRONT = [0, 0, 1];
const UP = [0, 1, 0];
const DOWN = [0, -1, 0];

const TOP_PROFILE = [
  [0.97, 0],
  [1, 0.12],
  [0.94, 0.36],
  [0.8, 0.6],
  [0.58, 0.8],
  [0.3, 0.95],
  [0, 1],
];
const TOP_HULL = [
  [0.97, 0],
  [1, 0.14],
  [0.87, 0.5],
  [0.52, 0.85],
  [0, 1],
];
const BASE_PROFILE = [
  [0.62, 0],
  [0.88, 0.35],
  [1, 0.8],
  [0.97, 1],
];
const BASE_HULL = [
  [0.64, 0],
  [0.99, 0.6],
  [0.97, 1],
];
const BUTTER_PROFILE = [
  [1, 0],
  [1.035, 0.5],
  [1, 1],
];
const CLOTH_PROFILE = [
  [1.56, 0],
  [1.5, 0.03],
  [1.36, 0.26],
  [1.18, 0.6],
  [0.9, 0.87],
  [0.5, 0.98],
  [0, 1],
];

const turned = (profile, segments = SEGMENTS, place = still) => {
  const lit = createBuilder();
  lathe(lit, place, profile, segments, WHITE);
  return lit.build();
};

const draped = (vector, isDirection) => {
  if (isDirection) return vector;
  const wave =
    1 + 0.07 * Math.sin(Math.atan2(vector[0], vector[2]) * 5) * Math.max(0, 1 - vector[1] / 0.4);
  return [vector[0] * wave, vector[1], vector[2] * wave];
};

const SLICE = {
  reach: Math.SQRT2,
  inner: 0.86,
  flat: 0.98,
  droop: 2.3,
  shares: [0.07, 0.25, 0.5, 0.75, 0.93],
  hang: [1, 0.72, 0.5, 0.86],
};
const HOLE = { day: [0.78, 0.52, 0.26], night: [0.78, 0.52, 0.26] };
const HOLES = [
  [0.02, 1.16, 0.06],
  [0.2, 1.04, 0.042],
  [-0.17, 1.05, 0.036],
  [1.15, 0.04, 0.055],
  [1.04, -0.16, 0.04],
  [-1.16, -0.02, 0.055],
  [-1.04, 0.17, 0.04],
];

const cornerOf = turn => [Math.sin((turn * Math.PI) / 2), Math.cos((turn * Math.PI) / 2)];

const dropAt = (x, z) => {
  const reach = Math.hypot(x, z);
  const turn = Math.round((Math.atan2(x, z) / Math.PI) * 2 + 4) % 4;
  const tip = SLICE.reach * Math.hypot(SLICE.shares[0], 1 - SLICE.shares[0]);
  const share = Math.min(1, Math.max(0, (reach - SLICE.flat) / (tip - SLICE.flat)));
  return SLICE.droop * SLICE.hang[turn] * Math.pow(share, 1.4);
};

const sliceOutline = () => {
  const points = [];
  for (let turn = 0; turn < 4; turn++) {
    const from = cornerOf(turn);
    const to = cornerOf(turn + 1);
    for (const share of SLICE.shares)
      points.push([
        (from[0] + (to[0] - from[0]) * share) * SLICE.reach,
        (from[1] + (to[1] - from[1]) * share) * SLICE.reach,
      ]);
  }
  return points;
};

const slice = holed => {
  const lit = createBuilder();
  const hull = createBuilder();
  const outline = sliceOutline();
  const count = outline.length;
  const rim = ([x, z], y) => [x, y - dropAt(x, z), z];
  const core = ([x, z], y) => {
    const reach = Math.hypot(x, z);
    return [(x / reach) * SLICE.inner, y, (z / reach) * SLICE.inner];
  };
  const lean = ([x, z], y) => {
    const reach = Math.hypot(x, z);
    return [x / reach, y, z / reach];
  };
  for (let i = 0; i < count; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % count];
    const out = [a[0] + b[0], 0, a[1] + b[1]];
    const top = [core(a, 1), rim(a, 1), rim(b, 1), core(b, 1)];
    const side = [rim(a, 0), rim(b, 0), rim(b, 1), rim(a, 1)];
    lit.fan(top, WHITE, UP);
    lit.fan(side, WHITE, out);
    hull.fan([core(a, 0), rim(a, 0), rim(b, 0), core(b, 0)], WHITE, DOWN, [
      DOWN,
      lean(a, -0.7),
      lean(b, -0.7),
      DOWN,
    ]);
    hull.fan(side, WHITE, out, [lean(a, -0.7), lean(b, -0.7), lean(b, 0.7), lean(a, 0.7)]);
  }
  if (holed)
    for (const [x, z, radius] of HOLES)
      lit.fan(
        arcPoints(x, z, radius, 0, Math.PI * 2, 6)
          .slice(0, 6)
          .map(([hx, hz]) => [hx, 1.14 - dropAt(hx, hz), hz]),
        HOLE,
        UP,
      );
  return { lit: lit.build(), hull: hull.build() };
};

const tag = () => {
  const flat = createBuilder();
  const ink = tone('#2b1d14');
  const paper = tone('#fff9ee');
  const label = inset => [
    [0.012 + inset, -0.085 - inset],
    [0.062 - inset, -0.07 - inset],
    [0.092 - inset, -0.1 - inset * 0.4],
    [0.074 - inset, -0.2 + inset],
    [-0.012 + inset, -0.18 + inset],
  ];
  const shape = (points, z, colour) =>
    flat.fan(
      points.map(([x, y]) => [x, y, z]),
      colour,
      FRONT,
    );
  shape(
    [
      [-0.006, 0],
      [0.006, 0],
      [0.05, -0.09],
      [0.038, -0.09],
    ],
    0,
    ink,
  );
  shape(label(0), 0.002, ink);
  shape(label(0.014), 0.004, paper);
  shape(arcPoints(0.045, -0.098, 0.008, 0, Math.PI * 2, 6).slice(0, 6), 0.006, ink);
  return flat.build();
};

const flag = () => {
  const flat = createBuilder();
  const shape = (points, z, colour) =>
    flat.fan(
      points.map(([x, y]) => [x, y, z]),
      colour,
      FRONT,
    );
  shape(
    [
      [-0.011, 0],
      [0.011, 0],
      [0.011, 0.36],
      [-0.011, 0.36],
    ],
    0,
    tone('#2b1d14'),
  );
  shape(
    [
      [0.004, 0.2],
      [0.168, 0.275],
      [0.004, 0.37],
    ],
    0.002,
    tone('#2b1d14'),
  );
  shape(
    [
      [0.018, 0.228],
      [0.118, 0.275],
      [0.018, 0.338],
    ],
    0.004,
    tone('#ff632c'),
  );
  return flat.build();
};

const shade = () => {
  const flat = createBuilder();
  flat.fan(
    arcPoints(0, 0, 1, 0, Math.PI * 2, 14)
      .slice(0, 14)
      .map(([x, y]) => [x, y, 0]),
    WHITE,
    FRONT,
  );
  return flat.build();
};

let shapes = null;

export const bunShapes = () => {
  if (shapes) return shapes;
  const plain = slice(false);
  shapes = {
    top: turned(TOP_PROFILE),
    topHull: turned(TOP_HULL, HULL_SEGMENTS),
    base: turned(BASE_PROFILE),
    baseHull: turned(BASE_HULL, HULL_SEGMENTS),
    butter: turned(BUTTER_PROFILE, HULL_SEGMENTS),
    cheese: plain.lit,
    cheeseHull: plain.hull,
    holed: slice(true).lit,
    cloth: turned(CLOTH_PROFILE, SEGMENTS, draped),
    tag: tag(),
    flag: flag(),
    shade: shade(),
    ...bunMarks(TOP_PROFILE),
  };
  return shapes;
};
