const PICTURE = 12;
const LINE = 25;
const ROUND = 48;

export const createCoach = ({ picture, line } = {}) => {
  let idle = 0;
  let step = 0;
  return {
    progress() {
      idle = 0;
      step = 0;
    },
    update(dt) {
      idle += dt;
      if (step === 0 && idle > PICTURE) {
        step = 1;
        picture?.();
      } else if (step === 1 && idle > LINE) {
        step = 2;
        line?.();
      } else if (step === 2 && idle > ROUND) {
        idle = 0;
        step = 0;
      }
    },
  };
};
