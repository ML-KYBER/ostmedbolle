export const NICHES_PER_TURN = 16;
export const RISE_PER_TURN = 4.4;
export const LANDING_SLOTS = 2;

export const SLOT_ANGLE = (Math.PI * 2) / NICHES_PER_TURN;
const SLOT_RISE = RISE_PER_TURN / NICHES_PER_TURN;
const DOOR_FLAT_UNTIL = 0.5;

export const layoutTower = (count, landings) => {
  const scoreAt = new Map(landings.map(landing => [landing.index, landing.score]));
  const slotOfIndex = [];
  const indexOfSlot = [-1];
  const landingSlots = [];
  let next = 1;
  for (let index = 0; index < count; index++) {
    if (scoreAt.has(index)) {
      landingSlots.push({ score: scoreAt.get(index), slot: next });
      for (let i = 0; i < LANDING_SLOTS; i++) indexOfSlot[next++] = -1;
    }
    slotOfIndex[index] = next;
    indexOfSlot[next++] = index;
  }
  const topSlot = next;
  indexOfSlot[topSlot] = -1;

  const flats = [
    [0, DOOR_FLAT_UNTIL],
    ...landingSlots.map(({ slot }) => [slot - 0.5, slot + LANDING_SLOTS - 0.5]),
    [Math.max(DOOR_FLAT_UNTIL, topSlot - 1.5), Infinity],
  ];
  const flatBefore = slot =>
    flats.reduce(
      (sum, [from, to]) => sum + Math.max(0, Math.min(slot, to) - Math.min(slot, from)),
      0,
    );
  const heightAt = slot => SLOT_RISE * (slot - flatBefore(slot));

  return {
    count,
    topSlot,
    turns: topSlot / NICHES_PER_TURN,
    landings: landingSlots,
    slotOf: index => slotOfIndex[index] ?? -1,
    indexAt: slot => indexOfSlot[Math.round(slot)] ?? -1,
    at: slot => ({ angle: slot * SLOT_ANGLE, y: heightAt(Math.max(0, slot)) }),
    onFlat: slot => flats.some(([from, to]) => slot >= from && slot <= to),
  };
};
