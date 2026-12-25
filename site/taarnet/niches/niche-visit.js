const NEAR_SLOT = 0.05;

export const createVisit = ({ walker, layout, still, onOpen }) => {
  let wanted = null;

  return {
    goTo: niche => {
      const slot = layout.slotOf(niche.index);
      wanted = niche;
      walker.goTo(slot, { instant: still });
      if (wanted === niche && Math.abs(walker.progress - slot) < NEAR_SLOT) {
        wanted = null;
        onOpen(niche);
      }
    },
    arrived: niche => {
      if (!wanted) return;
      const isThere = niche === wanted;
      wanted = null;
      if (isThere) onOpen(niche);
    },
    cancel: () => {
      wanted = null;
    },
  };
};
