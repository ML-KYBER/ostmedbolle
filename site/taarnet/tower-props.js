import { digitShapes } from './glyphs.js';
import { arcPoints, box, lathe } from './mesh-builder.js';
import { NICHES_PER_TURN } from './tower-layout.js';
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
  polar,
} from './tower-measures.js';

const SLOT_ANGLE = (Math.PI * 2) / NICHES_PER_TURN;
const UP = [0, 1, 0];
const GLYPH_HEIGHT = 1.5;

const outward = angle => [Math.sin(angle), 0, Math.cos(angle)];
const inward = angle => outward(angle).map(value => -value);
const along = angle => [Math.cos(angle), 0, -Math.sin(angle)];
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
  const length = Math.hypot(...axis),
    y = axis.map(value => value / length),
    x = side,
    z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return (vector, isDirection) => {
    const turned = blend([x, vector[0]], [y, vector[1]], [z, vector[2]]);
    return isDirection ? turned : turned.map((value, k) => value + origin[k]);
  };
};

const buildLanding = (layout, chunks, hull, { score, slot }) => {
  const centre = slot + 0.5,
    { angle, y } = layout.at(centre),
    { lit, flat } = chunks.at(centre),
    frame = coreFrame(angle, y),
    facing = outward(angle);
  box(lit, frame, [-0.5, 0.5], [0.36, 0.43], [0.03, 0.33], TONES.woodLight, hull);
  box(lit, frame, [-0.5, 0.5], [0.6, 0.74], [-0.03, 0.05], TONES.woodLight, hull);
  for (const side of [-1, 1])
    box(
      lit,
      frame,
      [side * 0.4 - 0.03, side * 0.4 + 0.03],
      [0, 0.36],
      [0.06, 0.3],
      TONES.wood,
      hull,
    );

  const medal = 1.6,
    round = (radius, n, tone) =>
      flat.fan(
        arcPoints(0, medal, radius, 0, Math.PI * 2, 20)
          .slice(0, 20)
          .map(([u, v]) => frame([u, v, n])),
        tone,
        facing,
      ),
    size = 0.3;
  round(0.37, 0.012, TONES.ink);
  round(0.33, 0.016, TONES.brass);
  for (const shape of digitShapes(score))
    flat.fan(
      shape.map(([gx, gy]) =>
        frame([(gx - 0.5) * size, medal + (gy / GLYPH_HEIGHT - 0.5) * size * GLYPH_HEIGHT, 0.02]),
      ),
      TONES.ink,
      facing,
    );

  const wide = 0.62,
    deep = 0.9,
    middle = WALK_RADIUS + 0.06;
  for (const shape of digitShapes(score, 0.22))
    flat.fan(
      shape.map(([gx, gy]) =>
        polar(
          middle - (gy / GLYPH_HEIGHT - 0.5) * deep,
          angle + ((gx - 0.5) * wide) / middle,
          y + 0.008,
        ),
      ),
      TONES.inlay,
      UP,
    );
};

const buildDoor = (layout, chunks, hull) => {
  const angle = (DOOR.slot - DOOR.half) * SLOT_ANGLE,
    { wall: lit } = chunks.at(DOOR.slot);
  box(
    lit,
    wallFrame(angle, 0),
    [-0.08, -0.02],
    [0, DOOR.straight + 0.36],
    [0.03, 0.95],
    TONES.wood,
    hull,
  );
};

const buildParapet = (layout, chunks) => {
  const top = layout.at(layout.topSlot).y,
    segments = NICHES_PER_TURN * 4,
    outer = RAMP_RADIUS + WALL_THICKNESS,
    rail = RAMP_RADIUS + 0.07,
    low = top + PARAPET_HEIGHT,
    high = top + RAILING_HEIGHT,
    { wall: lit, flat } = chunks.at(layout.topSlot + NICHES_PER_TURN);
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2,
      a1 = ((i + 1) / segments) * Math.PI * 2,
      facing = inward((a0 + a1) / 2),
      band = (radius, b0, b1, t0, t1, tone, builder = flat) =>
        builder.quad(
          polar(radius, a0, b0),
          polar(radius, a1, b1),
          polar(radius, a1, t1),
          polar(radius, a0, t0),
          tone,
          facing,
        );
    lit.quad(
      polar(RAMP_RADIUS, a0, top - SLAB_THICKNESS),
      polar(RAMP_RADIUS, a1, top - SLAB_THICKNESS),
      polar(RAMP_RADIUS, a1, low),
      polar(RAMP_RADIUS, a0, low),
      TONES.wall,
      facing,
      [inward(a0), inward(a1), inward(a1), inward(a0)],
    );
    lit.quad(
      polar(RAMP_RADIUS, a0, low),
      polar(RAMP_RADIUS, a1, low),
      polar(outer, a1, low),
      polar(outer, a0, low),
      TONES.reveal,
      UP,
    );
    band(RAMP_RADIUS - 0.006, low - LINE, low - LINE, low, low, TONES.ink);
    band(rail, high - 0.045, high - 0.045, high, high, TONES.ink);
    const from = low,
      to = high - 0.045;
    band(rail, from - 0.02, to - 0.02, from + 0.02, to + 0.02, TONES.ink);
    band(rail, to - 0.02, from - 0.02, to + 0.02, from + 0.02, TONES.ink);
    if (i % 2 === 0) {
      const thin = 0.018 / rail;
      flat.quad(
        polar(rail, a0 - thin, low),
        polar(rail, a0 + thin, low),
        polar(rail, a0 + thin, high),
        polar(rail, a0 - thin, high),
        TONES.ink,
        inward(a0),
      );
    }
  }
};

const buildTop = (layout, chunks, hull) => {
  const top = layout.at(layout.topSlot).y,
    { lit, flat } = chunks.at(layout.topSlot + NICHES_PER_TURN),
    upright = centre => (vector, isDirection) =>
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
  const angle = (layout.topSlot + 2.6) * SLOT_ANGLE,
    foot = polar(WALK_RADIUS + 0.12, angle, top),
    apex = [foot[0], top + 0.78, foot[2]],
    aim = blend([outward(angle), Math.cos(0.42)], [UP, Math.sin(0.42)]),
    tube = straightFrame(blend([apex, 1], [aim, -0.4]), aim, along(angle));
  for (const turn of [0, 2.1, 4.2]) {
    const toe = blend(
        [foot, 1],
        [along(angle), Math.cos(turn) * 0.3],
        [outward(angle), Math.sin(turn) * 0.3],
      ),
      leg = blend([apex, 1], [toe, -1]),
      frame = straightFrame(toe, leg, along(angle + turn));
    box(flat, frame, [-0.018, 0.018], [0, Math.hypot(...leg)], [-0.018, 0.018], TONES.ink);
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
