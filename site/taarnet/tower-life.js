import { NICHES_PER_TURN } from './tower-layout.js';
import { TONES } from './tones.js';
import { CORE_RADIUS, DRUM_HEIGHT, RAMP_RADIUS, SLAB_THICKNESS, polar } from './tower-measures.js';

const SLOT_ANGLE = (Math.PI * 2) / NICHES_PER_TURN;
const LINE = 0.02;
const LIFT = 0.008;
const BRICK_PATTERNS = [
  [
    [-0.28, 0, 0, 0],
    [0, 0, 0.28, 0],
    [0, 0, 0, 0.12],
    [-0.14, 0.12, 0.2, 0.12],
    [-0.14, 0, -0.14, -0.12],
    [0.14, 0, 0.14, -0.12],
    [-0.2, -0.12, 0.14, -0.12],
  ],
  [
    [-0.2, 0.06, 0.22, 0.06],
    [0.02, 0.06, 0.02, -0.06],
    [-0.22, -0.06, 0.1, -0.06],
    [-0.12, 0.06, -0.12, 0.18],
    [-0.12, 0.18, 0.1, 0.18],
  ],
  [
    [-0.16, 0, 0.16, 0],
    [0.16, 0, 0.16, 0.12],
    [-0.02, 0, -0.02, -0.12],
    [-0.02, -0.12, 0.22, -0.12],
  ],
];
const CORE_BRICKS = { every: 2.3, first: 1.2, low: 2.05, span: 1.7, clear: 2.7 };
const WALL_BRICKS = { every: 1.5, first: -14.2, low: 0.5, span: 2.9, clear: 1.15 };
const GARLAND = { reach: 1.25, high: 2.56, sag: 0.26, steps: 10, flags: 9, wide: 0.09, long: 0.24 };

const noise = seed => {
  const value = Math.sin(seed * 127.1 + 3.7) * 43758.5453;
  return value - Math.floor(value);
};

const coreSurface =
  (angle, y, lift = LIFT) =>
  (u, v) => {
    const turned = angle + u / CORE_RADIUS;
    return {
      point: polar(CORE_RADIUS + lift, turned, y + v),
      normal: [Math.sin(turned), 0, Math.cos(turned)],
    };
  };

const wallSurface = (angle, y) => (u, v) => {
  const turned = angle + u / RAMP_RADIUS;
  return {
    point: polar(RAMP_RADIUS - LIFT, turned, y + v),
    normal: [-Math.sin(turned), 0, -Math.cos(turned)],
  };
};

const patch = (builder, surface, points, tone) => {
  const placed = points.map(([u, v]) => surface(u, v));
  builder.fan(
    placed.map(({ point }) => point),
    tone,
    undefined,
    placed.map(({ normal }) => normal),
  );
};

const bricks = (builder, surface, seed, tone) => {
  const pattern = BRICK_PATTERNS[Math.floor(noise(seed + 0.3) * BRICK_PATTERNS.length)],
    flip = noise(seed + 0.6) < 0.5 ? -1 : 1,
    half = LINE / 2;
  for (const [u0, v0, u1, v1] of pattern) {
    const upright = u0 === u1,
      [a, b] = [u0 * flip, u1 * flip].sort((x, y) => x - y),
      [low, high] = [v0, v1].sort((x, y) => x - y);
    patch(
      builder,
      surface,
      upright
        ? [
            [a - half, low],
            [a + half, low],
            [a + half, high],
            [a - half, high],
          ]
        : [
            [a, low - half],
            [b, low - half],
            [b, low + half],
            [a, low + half],
          ],
      tone,
    );
  }
};

const coreBricks = (layout, chunks) => {
  const roof = layout.at(layout.topSlot).y + DRUM_HEIGHT - 0.5,
    { every, first, low, span, clear } = CORE_BRICKS;
  for (let slot = first; slot < layout.topSlot; slot += every) {
    const { angle, y } = layout.at(slot),
      height = low + noise(slot) * span;
    if (y + height > roof) continue;
    if (layout.landings.some(landing => Math.abs(landing.slot + 0.5 - slot) < clear)) continue;
    bricks(chunks.at(slot).lit, coreSurface(angle, y + height), slot, TONES.brickCore);
  }
};

const wallBricks = (layout, chunks, windows) => {
  const { every, first, low, span, clear } = WALL_BRICKS,
    roof = layout.at(layout.topSlot).y;
  for (let slot = first; slot < layout.topSlot - 3; slot += every) {
    if (windows.some(({ centre }) => Math.abs(centre - slot) < clear)) continue;
    const { y } = layout.at(Math.max(0, slot)),
      height = low + noise(slot + 9) * span;
    if (slot < 0 && height > 4.4 - SLAB_THICKNESS - 0.6) continue;
    if (y + height + 0.3 > roof) continue;
    bricks(
      chunks.at(slot).wall,
      wallSurface(slot * SLOT_ANGLE, y + height),
      slot + 5,
      TONES.brickWall,
    );
  }
};

const garland = (layout, chunks, { slot }) => {
  const { angle, y } = layout.at(slot + 0.5),
    { lit } = chunks.at(slot + 0.5),
    line = coreSurface(angle, y),
    cloth = coreSurface(angle, y, LIFT * 1.6),
    { reach, high, sag, steps, flags, wide, long } = GARLAND,
    hang = u => high - sag * Math.cos((u / reach) * (Math.PI / 2));
  for (let i = 0; i < steps; i++) {
    const u0 = -reach + (i / steps) * reach * 2,
      u1 = -reach + ((i + 1) / steps) * reach * 2;
    patch(
      lit,
      line,
      [
        [u0, hang(u0) - LINE / 2],
        [u1, hang(u1) - LINE / 2],
        [u1, hang(u1) + LINE / 2],
        [u0, hang(u0) + LINE / 2],
      ],
      TONES.paintLine,
    );
  }
  for (let i = 0; i < flags; i++) {
    const u = (i / (flags - 1) - 0.5) * 2 * (reach - 0.2),
      v = hang(u),
      edge = 0.028;
    patch(
      lit,
      line,
      [
        [u - wide - edge, v + edge * 0.4],
        [u + wide + edge, v + edge * 0.4],
        [u, v - long - edge * 1.8],
      ],
      TONES.paintLine,
    );
    patch(
      lit,
      cloth,
      [
        [u - wide, v],
        [u + wide, v],
        [u, v - long],
      ],
      TONES.flags[i % TONES.flags.length],
    );
  }
};

export const buildLife = (layout, chunks, windows) => {
  coreBricks(layout, chunks);
  wallBricks(layout, chunks, windows);
  for (const landing of layout.landings) garland(layout, chunks, landing);
};
