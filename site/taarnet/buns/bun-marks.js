import { arcPoints, createBuilder, ribbon } from '../scene/mesh-builder.js';
import { linearOf } from '../scene/tones.js';

const tone = hex => ({ day: linearOf(hex), night: linearOf(hex) });
const SHINE = tone('#fff3d6');
const HATCH = tone('#8a5a3a');
const SEED = tone('#fff6e0');
const FLOUR = tone('#fbf0dc');
const SCORE = tone('#f3e2c6');
const SCORE_EDGE = tone('#8a5a3a');
const LIFT = 0.035;

const SHINE_ARC = [
  [-0.64, 0.64],
  [-0.5, 0.66],
  [-0.34, 0.64],
  [-0.18, 0.59],
];
const HATCHES = [0.3, 0.44, 0.57, 0.69];
const SEEDS = [
  [0.05, 0.3, 0.4],
  [0.3, 0.2, 1.2],
  [-0.2, 0.45, 2.2],
  [0.12, 0.62, 0.9],
  [-0.42, 0.3, 1.6],
  [0.44, 0.46, 0.2],
  [-0.1, 0.05, 2.8],
  [-0.3, 0.7, 0.6],
];
const SEED_SHAPE = [
  [0.085, 0],
  [0.04, 0.042],
  [-0.04, 0.042],
  [-0.085, 0],
  [-0.04, -0.042],
  [0.04, -0.042],
];
const SCORE_LINE = [
  [-0.52, 0.5],
  [-0.2, 0.36],
  [0.15, 0.32],
  [0.5, 0.42],
];
const FLOUR_WOBBLE = [1, 0.8, 1.06, 0.82, 1, 0.86, 1.1, 0.84, 0.95];
const FLOUR_SPECKS = [
  [0.5, 0.42, 0.07],
  [-0.56, 0.3, 0.06],
  [0.36, 0.66, 0.05],
];

const surface = profile => (x, z, lift) => {
  const radius = Math.min(0.97, Math.hypot(x, z));
  let row = 1;
  while (row + 2 < profile.length && profile[row + 1][0] > radius) row++;
  const [r0, y0] = profile[row];
  const [r1, y1] = profile[row + 1];
  const share = (r0 - radius) / (r0 - r1);
  const length = Math.hypot(r1 - r0, y1 - y0);
  const out = (y1 - y0) / length;
  const up = (r0 - r1) / length;
  const ux = radius ? x / radius : 0;
  const uz = radius ? z / radius : 0;
  return {
    point: [x + ux * out * lift, y0 + (y1 - y0) * share + up * lift, z + uz * out * lift],
    normal: [ux * out, up, uz * out],
  };
};

const painter = profile => {
  const builder = createBuilder();
  const onDome = surface(profile);
  const patch = (points, colour, lift = LIFT) => {
    const placed = points.map(([x, z]) => onDome(x, z, lift));
    builder.fan(
      placed.map(({ point }) => point),
      colour,
      undefined,
      placed.map(({ normal }) => normal),
    );
  };
  const stroke = (points, width, colour, lift) =>
    ribbon(points, width).forEach(quad => patch(quad, colour, lift));
  const blob = (cx, cz, radius, wobble, colour) =>
    patch(
      [
        [cx, cz],
        ...arcPoints(cx, cz, radius, 0, Math.PI * 2, wobble.length).map(([x, z], i) => [
          cx + (x - cx) * wobble[i % wobble.length],
          cz + (z - cz) * wobble[i % wobble.length],
        ]),
      ],
      colour,
    );
  stroke(SHINE_ARC, 0.085, SHINE);
  for (const x of HATCHES)
    stroke(
      [
        [x, 0.5],
        [x - 0.045, 0.64],
      ],
      0.036,
      HATCH,
    );
  return { builder, patch, stroke, blob };
};

const plain = profile => painter(profile).builder.build();

const seeds = profile => {
  const { builder, patch } = painter(profile);
  for (const [x, z, turn] of SEEDS)
    patch(
      SEED_SHAPE.map(([u, v]) => [
        x + u * Math.cos(turn) - v * Math.sin(turn),
        z + u * Math.sin(turn) + v * Math.cos(turn),
      ]),
      SEED,
      LIFT * 1.4,
    );
  return builder.build();
};

const slash = profile => {
  const { builder, stroke } = painter(profile);
  stroke(SCORE_LINE, 0.17, SCORE_EDGE, LIFT);
  stroke(SCORE_LINE, 0.1, SCORE, LIFT * 1.8);
  return builder.build();
};

const flour = profile => {
  const { builder, blob } = painter(profile);
  blob(-0.05, 0.26, 0.42, FLOUR_WOBBLE, FLOUR);
  for (const [x, z, radius] of FLOUR_SPECKS) blob(x, z, radius, [1, 1, 1, 1, 1, 1], FLOUR);
  return builder.build();
};

export const MARKS = ['markPlain', 'markSeeds', 'markSlash', 'markFlour'];

export const bunMarks = profile => ({
  markPlain: plain(profile),
  markSeeds: seeds(profile),
  markSlash: slash(profile),
  markFlour: flour(profile),
});
