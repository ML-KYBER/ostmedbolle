import { createBuilder } from './mesh-builder.js';
import { NICHES_PER_TURN } from './tower-layout.js';
import { TONES } from './tones.js';
import {
  CORE_RADIUS,
  DADO_HEIGHT,
  DOOR,
  DRUM_HEIGHT,
  LINE,
  PLATFORM_SLOTS,
  RAMP_RADIUS,
  SLAB_THICKNESS,
  TALL_WINDOW,
  WALK_RADIUS,
  WALL_THICKNESS,
  WINDOW,
  polar,
} from './tower-measures.js';

const STEPS = 4;
const ARCH_STEPS = 8;
const SLOT_ANGLE = (Math.PI * 2) / NICHES_PER_TURN;
const WALL_ARC = RAMP_RADIUS * SLOT_ANGLE;
const UP = [0, 1, 0];
const DOWN = [0, -1, 0];
const LIFT = 0.006;
const STRIPE = 0.1;

const outward = angle => [Math.sin(angle), 0, Math.cos(angle)];
const inward = angle => [-Math.sin(angle), 0, -Math.cos(angle)];
const along = angle => [Math.cos(angle), 0, -Math.sin(angle)];

export const windowsOf = layout => {
  const tall = layout.landings.map(({ slot }) => ({ centre: slot + 0.5, ...TALL_WINDOW })),
    windows = [{ centre: DOOR.slot, ...DOOR, door: true }, { centre: -11.5, ...WINDOW }, ...tall];
  for (let slot = 2; slot < layout.topSlot - 2; slot += WINDOW.every)
    if (tall.every(({ centre }) => Math.abs(centre - slot) > 2))
      windows.push({ centre: slot, ...WINDOW });
  return windows.filter(
    ({ centre, sill, straight, half, door }) =>
      door ||
      layout.at(centre).y + sill + straight + half * WALL_ARC + 0.3 <
        layout.at(centre + NICHES_PER_TURN).y - SLAB_THICKNESS,
  );
};

const buildRamp = (layout, chunks) => {
  const height = slot => layout.at(slot).y,
    floorEnd = layout.topSlot - 1.5 + PLATFORM_SLOTS;
  for (let step = -NICHES_PER_TURN * STEPS; step < floorEnd * STEPS; step++) {
    const from = step / STEPS,
      to = (step + 1) / STEPS,
      a0 = from * SLOT_ANGLE,
      a1 = to * SLOT_ANGLE,
      y0 = height(from),
      y1 = height(to),
      middle = (from + to) / 2,
      paved = middle < 0.5 || layout.onFlat(middle),
      { lit, flat } = chunks.at(from);
    lit.quad(
      polar(CORE_RADIUS, a0, y0),
      polar(RAMP_RADIUS, a0, y0),
      polar(RAMP_RADIUS, a1, y1),
      polar(CORE_RADIUS, a1, y1),
      paved ? TONES.stone : TONES.floor,
      UP,
    );
    if (from >= 0.5) {
      const under0 = y0 - SLAB_THICKNESS,
        under1 = y1 - SLAB_THICKNESS,
        edge = RAMP_RADIUS + 0.004,
        line = (low0, low1, high0, high1) =>
          flat.quad(
            polar(edge, a0, low0),
            polar(edge, a1, low1),
            polar(edge, a1, high1),
            polar(edge, a0, high0),
            TONES.ink,
            outward((a0 + a1) / 2),
          );
      lit.quad(
        polar(RAMP_RADIUS, a0, under0),
        polar(RAMP_RADIUS, a1, under1),
        polar(RAMP_RADIUS, a1, y1),
        polar(RAMP_RADIUS, a0, y0),
        TONES.slabEdge,
        outward((a0 + a1) / 2),
        [outward(a0), outward(a1), outward(a1), outward(a0)],
      );
      line(y0 - LINE, y1 - LINE, y0, y1);
      line(under0, under1, under0 + LINE, under1 + LINE);
      lit.quad(
        polar(CORE_RADIUS, a0, under0),
        polar(RAMP_RADIUS, a0, under0),
        polar(RAMP_RADIUS, a1, under1),
        polar(CORE_RADIUS, a1, under1),
        TONES.ceiling,
        DOWN,
      );
    }
    if (from >= 0) {
      const face = CORE_RADIUS + 0.004,
        band = (low, high, tone) =>
          flat.quad(
            polar(face, a0, y0 + low),
            polar(face, a1, y1 + low),
            polar(face, a1, y1 + high),
            polar(face, a0, y0 + high),
            tone,
            outward((a0 + a1) / 2),
          );
      band(0, DADO_HEIGHT - STRIPE, TONES.dado);
      band(DADO_HEIGHT - STRIPE, DADO_HEIGHT, TONES.dadoStripe);
      band(DADO_HEIGHT, DADO_HEIGHT + LINE * 0.8, TONES.dadoLine);
    }
    const part = from - Math.floor(from),
      inFlat = layout.onFlat(from - 0.3) && layout.onFlat(from + 0.3);
    if (from > 0.4 && !inFlat && (part === 0.5 || part === 0)) {
      const inner = part === 0.5 ? CORE_RADIUS : WALK_RADIUS,
        spread = radius => 0.016 / radius,
        y = y0 + LIFT;
      flat.quad(
        polar(inner, a0 - spread(inner), y),
        polar(RAMP_RADIUS, a0 - spread(RAMP_RADIUS), y),
        polar(RAMP_RADIUS, a0 + spread(RAMP_RADIUS), y),
        polar(inner, a0 + spread(inner), y),
        TONES.joint,
        UP,
      );
    }
  }
  const end = floorEnd * SLOT_ANGLE,
    top = height(floorEnd);
  chunks
    .at(floorEnd - 0.1)
    .lit.quad(
      polar(CORE_RADIUS, end, top - SLAB_THICKNESS),
      polar(RAMP_RADIUS, end, top - SLAB_THICKNESS),
      polar(RAMP_RADIUS, end, top),
      polar(CORE_RADIUS, end, top),
      TONES.slabEdge,
      along(end),
    );
};

const buildWindow = (layout, chunks, window) => {
  const { wall: lit, flat } = chunks.at(window.centre),
    base = layout.at(window.centre).y + window.sill,
    spring = base + window.straight,
    outer = RAMP_RADIUS + WALL_THICKNESS,
    face = RAMP_RADIUS - LIFT;
  for (const side of [-1, 1]) {
    const angle = (window.centre + side * window.half) * SLOT_ANGLE,
      thin = (LINE / RAMP_RADIUS) * side;
    lit.quad(
      polar(RAMP_RADIUS, angle, base),
      polar(outer, angle, base),
      polar(outer, angle, spring),
      polar(RAMP_RADIUS, angle, spring),
      TONES.reveal,
      along(angle).map(value => -value * side),
    );
    flat.quad(
      polar(face, angle, base),
      polar(face, angle + thin, base),
      polar(face, angle + thin, spring),
      polar(face, angle, spring),
      TONES.ink,
      inward(angle),
    );
  }
  if (window.door) return;
  const bars = RAMP_RADIUS + WALL_THICKNESS * 0.55,
    centre = window.centre * SLOT_ANGLE,
    thin = 0.02 / bars,
    reach = window.half * SLOT_ANGLE;
  flat.quad(
    polar(bars, centre - thin, base),
    polar(bars, centre + thin, base),
    polar(bars, centre + thin, spring + window.half * WALL_ARC),
    polar(bars, centre - thin, spring + window.half * WALL_ARC),
    TONES.wood,
    inward(centre),
  );
  for (const side of [-1, 0])
    flat.quad(
      polar(bars, centre + side * reach, spring - 0.02),
      polar(bars, centre + (side + 1) * reach, spring - 0.02),
      polar(bars, centre + (side + 1) * reach, spring + 0.02),
      polar(bars, centre + side * reach, spring + 0.02),
      TONES.wood,
      inward(centre),
    );
  const light = RAMP_RADIUS - 0.06,
    dark = RAMP_RADIUS - 0.8,
    lean = 0.3,
    floorAt = slot => layout.at(slot).y + LIFT * 0.6,
    corner = (radius, slot) => polar(radius, slot * SLOT_ANGLE, floorAt(slot));
  flat.quad(
    corner(light, window.centre - window.half * 0.85),
    corner(light, window.centre + window.half * 0.85),
    corner(dark, window.centre + window.half * 1.2 + lean),
    corner(dark, window.centre - window.half * 1.2 + lean),
    TONES.floorLight,
    UP,
  );
};

const buildWall = (layout, chunks, windows) => {
  const height = slot => layout.at(slot).y,
    wallEnd = layout.topSlot - 1.5,
    edges = new Set();
  for (let step = -NICHES_PER_TURN * STEPS; step <= wallEnd * STEPS; step++)
    edges.add(step / STEPS);
  for (const { centre, half } of windows)
    for (let i = 0; i <= ARCH_STEPS; i++)
      edges.add(Math.round((centre - half + (2 * half * i) / ARCH_STEPS) * 1e4) / 1e4);
  const sorted = [...edges].filter(slot => slot <= wallEnd).sort((a, b) => a - b),
    outer = RAMP_RADIUS + WALL_THICKNESS,
    face = RAMP_RADIUS - LIFT;
  for (let i = 0; i + 1 < sorted.length; i++) {
    const from = sorted[i],
      to = sorted[i + 1];
    if (to - from < 1e-5) continue;
    const a0 = from * SLOT_ANGLE,
      a1 = to * SLOT_ANGLE,
      middle = (from + to) / 2,
      { wall: lit, flat } = chunks.at(from),
      low0 = height(from) - SLAB_THICKNESS,
      low1 = height(to) - SLAB_THICKNESS,
      high0 = height(from + NICHES_PER_TURN) - SLAB_THICKNESS,
      high1 = height(to + NICHES_PER_TURN) - SLAB_THICKNESS,
      normals = [inward(a0), inward(a1), inward(a1), inward(a0)],
      wall = (b0, b1, t0, t1) => {
        if (t0 - b0 < 0.002 && t1 - b1 < 0.002) return;
        lit.quad(
          polar(RAMP_RADIUS, a0, b0),
          polar(RAMP_RADIUS, a1, b1),
          polar(RAMP_RADIUS, a1, t1),
          polar(RAMP_RADIUS, a0, t0),
          TONES.wall,
          inward((a0 + a1) / 2),
          normals,
        );
      },
      window = windows.find(w => Math.abs(middle - w.centre) < w.half);
    if (!window) {
      wall(low0, low1, high0, high1);
      continue;
    }
    const base = height(window.centre) + window.sill,
      reach = window.half * WALL_ARC,
      archAt = slot =>
        base +
        window.straight +
        Math.sqrt(Math.max(0, reach * reach - ((slot - window.centre) * WALL_ARC) ** 2)),
      top0 = archAt(from),
      top1 = archAt(to),
      ink = (b0, b1, t0, t1) =>
        flat.quad(
          polar(face, a0, b0),
          polar(face, a1, b1),
          polar(face, a1, t1),
          polar(face, a0, t0),
          TONES.ink,
          inward((a0 + a1) / 2),
        );
    wall(low0, low1, base, base);
    wall(top0, top1, high0, high1);
    lit.quad(
      polar(RAMP_RADIUS, a0, base),
      polar(RAMP_RADIUS, a1, base),
      polar(outer, a1, base),
      polar(outer, a0, base),
      window.door ? TONES.stone : TONES.reveal,
      UP,
    );
    lit.quad(
      polar(RAMP_RADIUS, a0, top0),
      polar(RAMP_RADIUS, a1, top1),
      polar(outer, a1, top1),
      polar(outer, a0, top0),
      TONES.reveal,
      DOWN,
    );
    ink(top0, top1, top0 + LINE, top1 + LINE);
    if (!window.door) ink(base - LINE, base - LINE, base, base);
  }
};

const buildCore = layout => {
  const lit = createBuilder(),
    hull = createBuilder(),
    top = layout.at(layout.topSlot).y + DRUM_HEIGHT,
    segments = NICHES_PER_TURN * STEPS;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2,
      a1 = ((i + 1) / segments) * Math.PI * 2,
      corners = [
        polar(CORE_RADIUS, a0, -0.05),
        polar(CORE_RADIUS, a1, -0.05),
        polar(CORE_RADIUS, a1, top),
        polar(CORE_RADIUS, a0, top),
      ],
      normals = [outward(a0), outward(a1), outward(a1), outward(a0)];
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
