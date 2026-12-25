import { digitShapes } from './glyphs.js';
import { arcPoints, box, lathe } from './mesh-builder.js';
import { NICHES_PER_TURN, SLOT_ANGLE } from './layout.js';
import { TONES } from './tones.js';
import {
  CORE_RADIUS,
  DOOR,
  DRUM_HEIGHT,
  LINE,
  PARAPET_HEIGHT,
  RAILING_HEIGHT,
  RAMP_RADIUS,
  SLAB_THICKNESS,
  WALK_RADIUS,
  WALL_THICKNESS,
  along,
  inward,
  outward,
  polar,
} from './measures.js';

const UP = [0, 1, 0];
const GLYPH_HEIGHT = 1.5;

const blend = (...parts) =>
  [0, 1, 2].map(k => parts.reduce((sum, [vector, amount]) => sum + vector[k] * amount, 0));

const coreFrame = (angle, y) => (vector, isDirection) => {
  const turned = blend([along(angle), vector[0]], [UP, vector[1]], [outward(angle), vector[2]]);
  return isDirection ? turned : turned.map((value, k) => value + polar(CORE_RADIUS, angle, y)[k]);
};

const wallFrame = (angle, y) => (vector, isDirection) =>
  isDirection
    ? blend([along(angle), vector[0]], [UP, vector[1]], [inward(angle), vector[2]])
    : polar(RAMP_RADIUS - vector[2], angle + vector[0] / RAMP_RADIUS, y + vector[1]);

const straightFrame = (origin, axis, side) => {
  const length = Math.hypot(...axis);
  const y = axis.map(value => value / length);
  const x = side;
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return (vector, isDirection) => {
    const turned = blend([x, vector[0]], [y, vector[1]], [z, vector[2]]);
    return isDirection ? turned : turned.map((value, k) => value + origin[k]);
  };
};

const addBench = (lit, frame, hull) => {
  const seat = [
    [-0.5, 0.5],
    [0.36, 0.43],
    [0.03, 0.33],
  ];
  const back = [
    [-0.5, 0.5],
    [0.6, 0.74],
    [-0.03, 0.05],
  ];
  box(lit, frame, seat, TONES.woodLight, hull);
  box(lit, frame, back, TONES.woodLight, hull);
  for (const side of [-1, 1]) {
    const leg = [
      [side * 0.4 - 0.03, side * 0.4 + 0.03],
      [0, 0.36],
      [0.06, 0.3],
    ];
    box(lit, frame, leg, TONES.wood, hull);
  }
};

const addScoreMedal = (flat, frame, facing, score) => {
  const middle = 1.6;
  const size = 0.3;
  const round = (radius, lift, tone) =>
    flat.fan(
      arcPoints(0, middle, radius, 0, Math.PI * 2, 20)
        .slice(0, 20)
        .map(([u, v]) => frame([u, v, lift])),
      tone,
      facing,
    );
  round(0.37, 0.012, TONES.ink);
  round(0.33, 0.016, TONES.brass);
  for (const shape of digitShapes(score))
    flat.fan(
      shape.map(([x, y]) =>
        frame([(x - 0.5) * size, middle + (y / GLYPH_HEIGHT - 0.5) * size * GLYPH_HEIGHT, 0.02]),
      ),
      TONES.ink,
      facing,
    );
};

const addFloorDigit = (flat, { angle, y: floor }, score) => {
  const wide = 0.62;
  const deep = 0.9;
  const middle = WALK_RADIUS + 0.06;
  for (const shape of digitShapes(score, 0.22))
    flat.fan(
      shape.map(([x, y]) =>
        polar(
          middle - (y / GLYPH_HEIGHT - 0.5) * deep,
          angle + ((x - 0.5) * wide) / middle,
          floor + 0.008,
        ),
      ),
      TONES.inlay,
      UP,
    );
};

const buildLanding = (layout, chunks, hull, { score, slot }) => {
  const centre = slot + 0.5;
  const at = layout.at(centre);
  const { lit, flat } = chunks.at(centre);
  const frame = coreFrame(at.angle, at.y);
  addBench(lit, frame, hull);
  addScoreMedal(flat, frame, outward(at.angle), score);
  addFloorDigit(flat, at, score);
};

const buildDoor = (layout, chunks, hull) => {
  const angle = (DOOR.slot - DOOR.half) * SLOT_ANGLE;
  const { wall: lit } = chunks.at(DOOR.slot);
  box(
    lit,
    wallFrame(angle, 0),
    [
      [-0.08, -0.02],
      [0, DOOR.straight + 0.36],
      [0.03, 0.95],
    ],
    TONES.wood,
    hull,
  );
};

const buildParapet = (layout, chunks) => {
  const top = layout.at(layout.topSlot).y;
  const segments = NICHES_PER_TURN * 4;
  const outer = RAMP_RADIUS + WALL_THICKNESS;
  const rail = RAMP_RADIUS + 0.07;
  const low = top + PARAPET_HEIGHT;
  const high = top + RAILING_HEIGHT;
  const { wall: lit, flat } = chunks.at(layout.topSlot + NICHES_PER_TURN);
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const facing = inward((a0 + a1) / 2);
    const band = (radius, b0, b1, t0, t1, tone) =>
      flat.fan(
        [
          polar(radius, a0, b0),
          polar(radius, a1, b1),
          polar(radius, a1, t1),
          polar(radius, a0, t0),
        ],
        tone,
        facing,
      );
    lit.fan(
      [
        polar(RAMP_RADIUS, a0, top - SLAB_THICKNESS),
        polar(RAMP_RADIUS, a1, top - SLAB_THICKNESS),
        polar(RAMP_RADIUS, a1, low),
        polar(RAMP_RADIUS, a0, low),
      ],
      TONES.wall,
      facing,
      [inward(a0), inward(a1), inward(a1), inward(a0)],
    );
    lit.fan(
      [
        polar(RAMP_RADIUS, a0, low),
        polar(RAMP_RADIUS, a1, low),
        polar(outer, a1, low),
        polar(outer, a0, low),
      ],
      TONES.reveal,
      UP,
    );
    band(RAMP_RADIUS - 0.006, low - LINE, low - LINE, low, low, TONES.ink);
    band(rail, high - 0.045, high - 0.045, high, high, TONES.ink);
    const from = low;
    const to = high - 0.045;
    band(rail, from - 0.02, to - 0.02, from + 0.02, to + 0.02, TONES.ink);
    band(rail, to - 0.02, from - 0.02, to + 0.02, from + 0.02, TONES.ink);
    if (i % 2 === 0) {
      const thin = 0.018 / rail;
      flat.fan(
        [
          polar(rail, a0 - thin, low),
          polar(rail, a0 + thin, low),
          polar(rail, a0 + thin, high),
          polar(rail, a0 - thin, high),
        ],
        TONES.ink,
        inward(a0),
      );
    }
  }
};

const buildTop = (layout, chunks, hull) => {
  const top = layout.at(layout.topSlot).y;
  const { lit, flat } = chunks.at(layout.topSlot + NICHES_PER_TURN);
  const upright = centre => (vector, isDirection) =>
    isDirection ? vector : vector.map((value, k) => value + centre[k]);
  lathe(
    lit,
    upright([0, top + DRUM_HEIGHT, 0]),
    [
      [CORE_RADIUS, -0.16],
      [CORE_RADIUS + 0.1, -0.1],
      [CORE_RADIUS + 0.1, 0],
      [0, 0],
    ],
    NICHES_PER_TURN * 4,
    TONES.stone,
    hull,
  );
  const angle = (layout.topSlot + 2.6) * SLOT_ANGLE;
  const foot = polar(WALK_RADIUS + 0.12, angle, top);
  const apex = [foot[0], top + 0.78, foot[2]];
  const aim = blend([outward(angle), Math.cos(0.42)], [UP, Math.sin(0.42)]);
  const tube = straightFrame(blend([apex, 1], [aim, -0.4]), aim, along(angle));
  for (const turn of [0, 2.1, 4.2]) {
    const toe = blend(
      [foot, 1],
      [along(angle), Math.cos(turn) * 0.3],
      [outward(angle), Math.sin(turn) * 0.3],
    );
    const leg = blend([apex, 1], [toe, -1]);
    const frame = straightFrame(toe, leg, along(angle + turn));
    box(
      flat,
      frame,
      [
        [-0.018, 0.018],
        [0, Math.hypot(...leg)],
        [-0.018, 0.018],
      ],
      TONES.ink,
    );
  }
  lathe(
    lit,
    tube,
    [
      [0, 0],
      [0.055, 0],
      [0.055, 0.22],
      [0.072, 0.25],
      [0.072, 0.78],
      [0.1, 0.81],
      [0.1, 1],
      [0, 0.97],
    ],
    12,
    TONES.brass,
    hull,
  );
};

export const buildProps = (layout, chunks, hull) => {
  for (const landing of layout.landings) buildLanding(layout, chunks, hull, landing);
  buildDoor(layout, chunks, hull);
  buildParapet(layout, chunks);
  buildTop(layout, chunks, hull);
};
