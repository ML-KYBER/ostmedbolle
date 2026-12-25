const FADE_SECONDS = 0.26;

export const createTravel = ({ motion, still }) => {
  let fade = null;

  const stepFade = dt => {
    fade.share += dt / FADE_SECONDS;
    if (fade.share >= 0.5 && !fade.moved) {
      fade.moved = true;
      motion.reset(fade.slot);
    }
    if (fade.share < 1) return false;
    fade = null;
    return true;
  };

  return {
    isGoing: () => !motion.resting || Boolean(fade),
    opacity: () => (fade ? Math.abs(1 - 2 * Math.min(1, fade.share)) : 1),
    target: () => (fade ? fade.slot : motion.target),
    step: dt => (fade ? stepFade(dt) : motion.step(dt)),
    goTo(slot) {
      if (still) fade = { share: 0, slot, moved: false };
      else motion.goTo(slot);
    },
    standAt(slot) {
      motion.reset(slot);
      fade = null;
    },
  };
};
