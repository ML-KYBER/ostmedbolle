import { NICHES_PER_TURN, SLOT_ANGLE } from './layout.js';
import {
  DOOR,
  LINE,
  RAMP_RADIUS,
  SLAB_THICKNESS,
  TALL_WINDOW,
  WALL_THICKNESS,
  WINDOW,
  along,
  inward,
  polar,
} from './measures.js';
import { TONES } from './tones.js';

const STEPS = 4;
const ARCH_STEPS = 8;
const WALL_ARC = RAMP_RADIUS * SLOT_ANGLE;
const OUTER_RADIUS = RAMP_RADIUS + WALL_THICKNESS;
const LIFT = 0.006;
const FACE_RADIUS = RAMP_RADIUS - LIFT;
const UP = [0, 1, 0];
const DOWN = [0, -1, 0];

export const windowsOf = layout => {
  const tall = layout.landings.map(({ slot }) => ({ centre: slot + 0.5, ...TALL_WINDOW }));
  const windows = [
    { centre: DOOR.slot, ...DOOR, door: true },
    { centre: -11.5, ...WINDOW },
    ...tall,
  ];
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

const baseOf = (layout, { centre, sill }) => layout.at(centre).y + sill;

const addJambs = ({ wall, flat }, { centre, half, straight }, base) => {
  const spring = base + straight;
  const post = (inner, outer, a0, a1) => [
    polar(inner, a0, base),
    polar(outer, a1, base),
    polar(outer, a1, spring),
    polar(inner, a0, spring),
  ];
  for (const side of [-1, 1]) {
    const angle = (centre + side * half) * SLOT_ANGLE;
    const line = (LINE / RAMP_RADIUS) * side;
    const towardsOpening = along(angle).map(value => -value * side);
    wall.fan(post(RAMP_RADIUS, OUTER_RADIUS, angle, angle), TONES.reveal, towardsOpening);
    flat.fan(post(FACE_RADIUS, FACE_RADIUS, angle, angle + line), TONES.ink, inward(angle));
  }
};

const addBars = (flat, { centre, half, straight }, base) => {
  const radius = RAMP_RADIUS + WALL_THICKNESS * 0.55;
  const spring = base + straight;
  const middle = centre * SLOT_ANGLE;
  const thin = 0.02 / radius;
  const reach = half * SLOT_ANGLE;
  const bar = (a0, a1, low, high) =>
    flat.fan(
      [
        polar(radius, a0, low),
        polar(radius, a1, low),
        polar(radius, a1, high),
        polar(radius, a0, high),
      ],
      TONES.wood,
      inward(middle),
    );
  bar(middle - thin, middle + thin, base, spring + half * WALL_ARC);
  for (const side of [-1, 0])
    bar(middle + side * reach, middle + (side + 1) * reach, spring - 0.02, spring + 0.02);
};

const addFloorLight = (flat, layout, { centre, half }) => {
  const near = RAMP_RADIUS - 0.06;
  const far = RAMP_RADIUS - 0.8;
  const lean = 0.3;
  const corner = (radius, slot) => polar(radius, slot * SLOT_ANGLE, layout.at(slot).y + LIFT * 0.6);
  flat.fan(
    [
      corner(near, centre - half * 0.85),
      corner(near, centre + half * 0.85),
      corner(far, centre + half * 1.2 + lean),
      corner(far, centre - half * 1.2 + lean),
    ],
    TONES.floorLight,
    UP,
  );
};

export const buildWindow = (layout, chunks, window) => {
  const builders = chunks.at(window.centre);
  const base = baseOf(layout, window);
  addJambs(builders, window, base);
  if (window.door) return;
  addBars(builders.flat, window, base);
  addFloorLight(builders.flat, layout, window);
};

const wallSlots = (layout, windows) => {
  const end = layout.topSlot - 1.5;
  const slots = new Set();
  for (let step = -NICHES_PER_TURN * STEPS; step <= end * STEPS; step++) slots.add(step / STEPS);
  for (const { centre, half } of windows)
    for (let i = 0; i <= ARCH_STEPS; i++)
      slots.add(Math.round((centre - half + (2 * half * i) / ARCH_STEPS) * 1e4) / 1e4);
  return [...slots].filter(slot => slot <= end).sort((a, b) => a - b);
};

const pieceBetween = (from, to) => {
  const a0 = from * SLOT_ANGLE;
  const a1 = to * SLOT_ANGLE;
  return {
    facing: inward((a0 + a1) / 2),
    normals: [inward(a0), inward(a1), inward(a1), inward(a0)],
    corners: (low, high, near = RAMP_RADIUS, far = RAMP_RADIUS) => [
      polar(near, a0, low[0]),
      polar(near, a1, low[1]),
      polar(far, a1, high[1]),
      polar(far, a0, high[0]),
    ],
  };
};

const addWall = (wall, { corners, facing, normals }, low, high) => {
  if (high[0] - low[0] < 0.002 && high[1] - low[1] < 0.002) return;
  wall.fan(corners(low, high), TONES.wall, facing, normals);
};

const archOver = (window, base) => {
  const reach = window.half * WALL_ARC;
  return slot =>
    base +
    window.straight +
    Math.sqrt(Math.max(0, reach * reach - ((slot - window.centre) * WALL_ARC) ** 2));
};

const addOpening = ({ wall, flat }, { corners, facing }, { isDoor, base, arch }) => {
  const sill = [base, base];
  const above = arch.map(y => y + LINE);
  wall.fan(corners(sill, sill, RAMP_RADIUS, OUTER_RADIUS), isDoor ? TONES.stone : TONES.reveal, UP);
  wall.fan(corners(arch, arch, RAMP_RADIUS, OUTER_RADIUS), TONES.reveal, DOWN);
  flat.fan(corners(arch, above, FACE_RADIUS, FACE_RADIUS), TONES.ink, facing);
  if (isDoor) return;
  flat.fan(corners([base - LINE, base - LINE], sill, FACE_RADIUS, FACE_RADIUS), TONES.ink, facing);
};

export const buildWall = (layout, chunks, windows) => {
  const slots = wallSlots(layout, windows);
  const undersideAt = slot => layout.at(slot).y - SLAB_THICKNESS;
  for (let i = 0; i + 1 < slots.length; i++) {
    const [from, to] = [slots[i], slots[i + 1]];
    if (to - from < 1e-5) continue;
    const builders = chunks.at(from);
    const piece = pieceBetween(from, to);
    const low = [undersideAt(from), undersideAt(to)];
    const high = [undersideAt(from + NICHES_PER_TURN), undersideAt(to + NICHES_PER_TURN)];
    const middle = (from + to) / 2;
    const window = windows.find(({ centre, half }) => Math.abs(middle - centre) < half);
    if (!window) {
      addWall(builders.wall, piece, low, high);
      continue;
    }
    const base = baseOf(layout, window);
    const archAt = archOver(window, base);
    const arch = [archAt(from), archAt(to)];
    addWall(builders.wall, piece, low, [base, base]);
    addWall(builders.wall, piece, arch, high);
    addOpening(builders, piece, { isDoor: window.door, base, arch });
  }
};
