import { NICHES_PER_TURN, SLOT_ANGLE } from './layout.js';
import {
  CORE_RADIUS,
  DADO_HEIGHT,
  DRUM_HEIGHT,
  LINE,
  PLATFORM_SLOTS,
  RAMP_RADIUS,
  SLAB_THICKNESS,
  WALK_RADIUS,
  along,
  outward,
  polar,
} from './measures.js';
import { createBuilder } from './mesh-builder.js';
import { TONES } from './tones.js';
import { buildWall, buildWindow, windowsOf } from './wall.js';

const STEPS = 4;
const UP = [0, 1, 0];
const DOWN = [0, -1, 0];
const LIFT = 0.006;
const STRIPE = 0.1;

const stepAt = (layout, step) => {
  const from = step / STEPS;
  const to = (step + 1) / STEPS;
  return {
    from,
    to,
    a0: from * SLOT_ANGLE,
    a1: to * SLOT_ANGLE,
    y0: layout.at(from).y,
    y1: layout.at(to).y,
  };
};

const addFloor = (lit, layout, { from, to, a0, a1, y0, y1 }) => {
  const middle = (from + to) / 2;
  const isPaved = middle < 0.5 || layout.onFlat(middle);
  lit.fan(
    [
      polar(CORE_RADIUS, a0, y0),
      polar(RAMP_RADIUS, a0, y0),
      polar(RAMP_RADIUS, a1, y1),
      polar(CORE_RADIUS, a1, y1),
    ],
    isPaved ? TONES.stone : TONES.floor,
    UP,
  );
};

const addSlab = ({ lit, flat }, { a0, a1, y0, y1 }) => {
  const facing = outward((a0 + a1) / 2);
  const under0 = y0 - SLAB_THICKNESS;
  const under1 = y1 - SLAB_THICKNESS;
  const edge = RAMP_RADIUS + 0.004;
  const line = (low0, low1, high0, high1) =>
    flat.fan(
      [
        polar(edge, a0, low0),
        polar(edge, a1, low1),
        polar(edge, a1, high1),
        polar(edge, a0, high0),
      ],
      TONES.ink,
      facing,
    );
  lit.fan(
    [
      polar(RAMP_RADIUS, a0, under0),
      polar(RAMP_RADIUS, a1, under1),
      polar(RAMP_RADIUS, a1, y1),
      polar(RAMP_RADIUS, a0, y0),
    ],
    TONES.slabEdge,
    facing,
    [outward(a0), outward(a1), outward(a1), outward(a0)],
  );
  line(y0 - LINE, y1 - LINE, y0, y1);
  line(under0, under1, under0 + LINE, under1 + LINE);
  lit.fan(
    [
      polar(CORE_RADIUS, a0, under0),
      polar(RAMP_RADIUS, a0, under0),
      polar(RAMP_RADIUS, a1, under1),
      polar(CORE_RADIUS, a1, under1),
    ],
    TONES.ceiling,
    DOWN,
  );
};

const addDado = (flat, { a0, a1, y0, y1 }) => {
  const face = CORE_RADIUS + 0.004;
  const band = (low, high, tone) =>
    flat.fan(
      [
        polar(face, a0, y0 + low),
        polar(face, a1, y1 + low),
        polar(face, a1, y1 + high),
        polar(face, a0, y0 + high),
      ],
      tone,
      outward((a0 + a1) / 2),
    );
  band(0, DADO_HEIGHT - STRIPE, TONES.dado);
  band(DADO_HEIGHT - STRIPE, DADO_HEIGHT, TONES.dadoStripe);
  band(DADO_HEIGHT, DADO_HEIGHT + LINE * 0.8, TONES.dadoLine);
};

const addJoint = (flat, layout, { from, a0, y0 }) => {
  const part = from - Math.floor(from);
  const isLevel = layout.onFlat(from - 0.3) && layout.onFlat(from + 0.3);
  if (isLevel || (part !== 0.5 && part !== 0)) return;
  const inner = part === 0.5 ? CORE_RADIUS : WALK_RADIUS;
  const spread = radius => 0.016 / radius;
  const y = y0 + LIFT;
  flat.fan(
    [
      polar(inner, a0 - spread(inner), y),
      polar(RAMP_RADIUS, a0 - spread(RAMP_RADIUS), y),
      polar(RAMP_RADIUS, a0 + spread(RAMP_RADIUS), y),
      polar(inner, a0 + spread(inner), y),
    ],
    TONES.joint,
    UP,
  );
};

const addRampEnd = (layout, chunks, slot) => {
  const angle = slot * SLOT_ANGLE;
  const { y } = layout.at(slot);
  chunks
    .at(slot - 0.1)
    .lit.fan(
      [
        polar(CORE_RADIUS, angle, y - SLAB_THICKNESS),
        polar(RAMP_RADIUS, angle, y - SLAB_THICKNESS),
        polar(RAMP_RADIUS, angle, y),
        polar(CORE_RADIUS, angle, y),
      ],
      TONES.slabEdge,
      along(angle),
    );
};

const buildRamp = (layout, chunks) => {
  const end = layout.topSlot - 1.5 + PLATFORM_SLOTS;
  for (let i = -NICHES_PER_TURN * STEPS; i < end * STEPS; i++) {
    const step = stepAt(layout, i);
    const builders = chunks.at(step.from);
    addFloor(builders.lit, layout, step);
    if (step.from >= 0.5) addSlab(builders, step);
    if (step.from >= 0) addDado(builders.flat, step);
    if (step.from > 0.4) addJoint(builders.flat, layout, step);
  }
  addRampEnd(layout, chunks, end);
};

const buildCore = layout => {
  const lit = createBuilder();
  const hull = createBuilder();
  const top = layout.at(layout.topSlot).y + DRUM_HEIGHT;
  const segments = NICHES_PER_TURN * STEPS;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const corners = [
      polar(CORE_RADIUS, a0, -0.05),
      polar(CORE_RADIUS, a1, -0.05),
      polar(CORE_RADIUS, a1, top),
      polar(CORE_RADIUS, a0, top),
    ];
    const normals = [outward(a0), outward(a1), outward(a1), outward(a0)];
    lit.fan(corners, TONES.core, undefined, normals);
    hull.fan(corners, TONES.ink, undefined, normals);
  }
  return { lit: lit.build(), hull: hull.build() };
};

export const buildShell = (layout, chunks) => {
  const windows = windowsOf(layout);
  buildRamp(layout, chunks);
  buildWall(layout, chunks, windows);
  for (const window of windows) buildWindow(layout, chunks, window);
  return { core: buildCore(layout), windows };
};
