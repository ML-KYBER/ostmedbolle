const HOLD = [
  { side: 1, along: 1.5 },
  { side: -1, along: 1.5 },
];
const WAVE = { side: -7.5, along: 8 };
const FAST = 2.2;
const OUT = 6.1;
const LIFT = 0.5;

export const createCarry = voyage => {
  const { ocean } = voyage;
  const { at, motion } = ocean;
  let beast = null;
  let age = 0;
  return {
    get holding() {
      return beast !== null;
    },
    update(dt, time) {
      if (!beast) {
        beast = voyage.beast();
        beast.hide();
        beast.busy = true;
        age = 0;
        voyage.sound.play('kraken');
      }
      age += dt;
      motion.setLimit(1 + (FAST - 1) * Math.min(1, age / 1.4));
      ocean.lift = LIFT * Math.min(1, age / 1.1);
      const fx = -Math.sin(at.heading);
      const fz = -Math.cos(at.heading);
      HOLD.forEach(({ side, along }, i) => {
        const arm = beast.arms[i];
        const beat = Math.sin(time * 2.4 + i * 1.7);
        beast.raise(arm, {
          x: at.x + fx * (along + beat * 0.25) - fz * side * OUT,
          z: at.z + fz * (along + beat * 0.25) + fx * side * OUT,
          rise: 0.56 + beat * 0.02,
          sweep: 0.06,
          curl: 2.1,
          turn: Math.atan2(fx * side, fz * side),
          pace: 0.35,
        });
      });
      beast.raise(beast.arms[2], {
        x: at.x + fx * WAVE.along - fz * WAVE.side,
        z: at.z + fz * WAVE.along + fx * WAVE.side,
        rise: 0.62 + Math.sin(time * 1.3) * 0.05,
        sweep: Math.sin(time * 1.9) * 0.35,
        curl: 0.9,
        turn: Math.atan2(-fz, fx),
        pace: 0.4,
      });
      if (Math.random() < dt * 5)
        ocean.rings.add(at.x - fx * 3 + fz * 2.4, at.z - fz * 3 - fx * 2.4, {
          size: 2.4,
          life: 0.9,
        });
    },
    letGo() {
      ocean.lift = 0;
      beast.hide();
      beast.busy = false;
      beast = null;
    },
  };
};
