export const createFlight = hero => {
  let leap = null;

  return {
    get on() {
      return leap !== null;
    },
    get goal() {
      return leap?.to.x;
    },
    start({ from, to, seconds, arc, then }) {
      leap = { from, to, seconds, arc, then, age: 0 };
    },
    stop() {
      leap = null;
    },
    update(dt) {
      leap.age = Math.min(leap.seconds, leap.age + dt);
      const share = leap.age / leap.seconds;
      const { from, to, arc, then } = leap;
      hero.x = from.x + (to.x - from.x) * share;
      hero.up = from.up + (to.up - from.up) * share + Math.sin(Math.PI * share) * arc;
      hero.moving = false;
      if (share < 1) return;
      leap = null;
      then();
    },
  };
};
