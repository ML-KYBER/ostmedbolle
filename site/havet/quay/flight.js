export const createFlight = hero => {
  let leap = null;

  return {
    get on() {
      return leap !== null;
    },
    get goal() {
      return leap?.to.x;
    },
    get waiting() {
      return leap !== null && leap.age < 0;
    },
    /** `wait`: how long he stays where he is first, and `off` is called when he goes. */
    start({ from, to, seconds, arc, wait = 0, off, then }) {
      leap = { from, to, seconds, arc, off, then, age: -wait };
    },
    stop() {
      leap = null;
    },
    update(dt) {
      const waited = leap.age < 0;
      leap.age = Math.min(leap.seconds, leap.age + dt);
      if (leap.age < 0) return;
      if (waited) leap.off();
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
