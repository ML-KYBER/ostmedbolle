const BUN_REACH = 0.32;
const HEAD_REACH = 1.2;
const GAP = 14;
const SIDE_GAP = 24;
const TOP_GAP = 8;

export const createLift = (element, stage, topbar) => {
  const set = (x, y) => {
    element.style.transform = x || y ? `translate(${-x}px, ${-y}px)` : '';
  };

  const update = (index, blocker) => {
    if (!blocker || index < 0) return set(0, 0);
    const box = blocker.getBoundingClientRect(),
      at = stage.screenOf(index),
      reach = BUN_REACH * at.scale;
    if (box.width >= innerWidth * 0.7) {
      const room = Math.max(0, at.y - reach - topbar.getBoundingClientRect().bottom - TOP_GAP);
      return set(0, Math.min(room, Math.max(0, at.y + HEAD_REACH * at.scale + GAP - box.top)));
    }
    if (box.left + box.width / 2 < innerWidth / 2) {
      const room = Math.max(0, innerWidth - at.x - reach - SIDE_GAP);
      return set(-Math.min(room, Math.max(0, box.right + SIDE_GAP - (at.x - reach))), 0);
    }
    const room = Math.max(0, at.x - reach - SIDE_GAP);
    set(Math.min(room, Math.max(0, at.x + reach + SIDE_GAP - box.left)), 0);
  };

  return { update, clear: () => set(0, 0) };
};
