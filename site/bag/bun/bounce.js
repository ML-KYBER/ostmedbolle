const DAMPING = 5;
const BREATH_SECONDS = 3.5;

export const createBounce = body => {
  let isBouncing = false;
  let bounceClock = 0;
  let breath = 0;

  const bounceAt = time => Math.exp(-DAMPING * time) * Math.cos(17 * time);

  return {
    bump: () => {
      isBouncing = true;
      bounceClock = 0;
    },
    breathe: () => {
      breath = 1;
    },
    stop: () => {
      isBouncing = false;
      breath = 0;
    },
    step: (dt, clock) => {
      const isMoving = isBouncing || breath > 0;
      if (isBouncing) {
        bounceClock += dt;
        isBouncing = Math.exp(-DAMPING * bounceClock) > 0.02;
      }
      if (breath > 0) breath = Math.max(0, breath - dt / BREATH_SECONDS);
      const bounce = isBouncing ? bounceAt(bounceClock) : 0;
      const swell = breath * Math.sin(clock * 4.4) * 0.022;
      const wide = 1 + 0.07 * bounce + swell;
      body.scale.set(wide, 1 - 0.13 * bounce - swell, wide);
      return isMoving;
    },
  };
};
