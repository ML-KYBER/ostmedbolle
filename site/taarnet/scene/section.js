import { createBuilder } from './mesh-builder.js';
import { TONES } from './tones.js';
import {
  LINE,
  PARAPET_HEIGHT,
  RAILING_HEIGHT,
  RAMP_RADIUS,
  WALL_THICKNESS,
  polar,
} from './measures.js';

const FRONT = [0, 0, 1];
const UP = [0, 1, 0];
const GROUND_REACH = 80;
const ARC_STEPS = 28;

export const buildSection = layout => {
  const flat = createBuilder();
  const top = layout.at(layout.topSlot).y + PARAPET_HEIGHT;
  const inner = RAMP_RADIUS;
  const outer = RAMP_RADIUS + WALL_THICKNESS;
  const upright = (x0, x1, y0, y1, tone, z = 0) =>
    flat.fan(
      [
        [x0, y0, z],
        [x1, y0, z],
        [x1, y1, z],
        [x0, y1, z],
      ],
      tone,
      FRONT,
    );
  const ground = (x0, x1, z0, z1, y, tone) =>
    flat.fan(
      [
        [x0, y, z0],
        [x1, y, z0],
        [x1, y, z1],
        [x0, y, z1],
      ],
      tone,
      UP,
    );

  ground(-GROUND_REACH, GROUND_REACH, 0, GROUND_REACH, -0.006, TONES.pavement);
  for (const [z, width] of [
    [3.4, 0.05],
    [5.2, 0.06],
    [8, 0.08],
    [12.5, 0.1],
  ])
    ground(-GROUND_REACH, GROUND_REACH, z, z + width, -0.003, TONES.kerb);
  flat.fan(
    Array.from({ length: ARC_STEPS + 1 }, (_, i) =>
      polar(outer, -Math.PI / 2 + (i / ARC_STEPS) * Math.PI, -0.004),
    ).map(([x, y, z]) => [x + 0.75, y, z + 0.32]),
    TONES.kerb,
    UP,
  );
  for (const side of [-1, 1]) {
    const near = side * inner;
    const far = side * outer;
    const line = LINE * 1.1 * side;
    ground(far, side * GROUND_REACH, 0, 0.07, -0.002, TONES.kerb);
    upright(near, far, 0, top, TONES.section);
    upright(near, near + line, 0, top, TONES.ink, 0.002);
    upright(far - line, far, 0, top, TONES.ink, 0.002);
    upright(near, far, top - LINE, top, TONES.ink, 0.002);
    upright(
      near + side * 0.1,
      near + side * 0.15,
      top,
      top + RAILING_HEIGHT - PARAPET_HEIGHT,
      TONES.ink,
    );
    for (let y = 0.34, row = 0; y < top - 0.2; y += 0.42, row++) {
      const start = near + side * (row % 2 ? 0.07 : 0.13);
      upright(start, start + side * 0.09, y, y + 0.024, TONES.sectionMark, 0.002);
    }
  }
  for (let i = 0; i < ARC_STEPS; i++) {
    const a0 = -Math.PI / 2 + (i / ARC_STEPS) * Math.PI;
    const a1 = -Math.PI / 2 + ((i + 1) / ARC_STEPS) * Math.PI;
    const ring = (r0, r1, y, tone) =>
      flat.fan([polar(r0, a0, y), polar(r1, a0, y), polar(r1, a1, y), polar(r0, a1, y)], tone, UP);
    ring(inner, outer, 0.002, TONES.section);
    ring(inner, inner + LINE, 0.004, TONES.ink);
    ring(outer - LINE, outer, 0.004, TONES.ink);
  }
  return flat.build();
};
