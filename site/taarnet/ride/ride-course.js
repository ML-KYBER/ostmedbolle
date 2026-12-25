export const REACH = 0.4;
export const BALL = { half: 0.14, slots: 0.16 };
export const SIZES = {
  bucket: { half: 0.15, slots: 0.22 },
  bench: { half: 0.14, slots: 0.6 },
};

const FIRST_GAP = 9;
const DOOR_GAP = 4;
const GAP = [8, 12];
const FLAT_MARGIN = 3.5;

const seeded = seed => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const sideOf = (random, last) => {
  const side = random() < 0.62 ? -last : last;
  return side || 1;
};

export const courseOf = layout => {
  const random = seeded(8531),
    items = [];
  let side = 1;
  for (const { slot } of layout.landings) {
    side = sideOf(random, side);
    items.push({ kind: 'bench', slot: slot - 0.1, across: 0.55 * side });
    items.push({ kind: 'bucket', slot: slot + 0.95, across: -0.5 * side });
  }
  let at = layout.topSlot - FIRST_GAP;
  while (at > DOOR_GAP) {
    const nearFlat = layout.landings.some(
      ({ slot }) => at > slot - FLAT_MARGIN && at < slot + 2 + FLAT_MARGIN,
    );
    if (!nearFlat) {
      side = sideOf(random, side);
      const kind = random() < 0.28 ? 'bench' : 'bucket';
      items.push({ kind, slot: at, across: (kind === 'bench' ? 0.55 : 0.5) * side });
      if (kind === 'bucket' && random() < 0.3)
        items.push({ kind: 'bucket', slot: at - 1.1, across: -0.5 * side });
    }
    at -= GAP[0] + random() * (GAP[1] - GAP[0]);
  }
  return items.map(item => ({ ...item, ...SIZES[item.kind] })).sort((a, b) => b.slot - a.slot);
};

export const hits = (item, slot, across) =>
  Math.abs(item.slot - slot) < item.slots + BALL.slots &&
  Math.abs(item.across - across) * REACH < item.half + BALL.half;
