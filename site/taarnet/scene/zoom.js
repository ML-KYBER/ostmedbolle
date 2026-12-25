const RATE = 6.5;
const NEAR = 0.004;

export const createZoom = ({ still, apply, wake }) => {
  let value = 0;
  let goal = 0;
  let onDone = null;

  const set = next => {
    value = next;
    apply(value);
  };

  const step = dt => {
    if (value === goal) return false;
    const next = value + (goal - value) * (still ? 1 : 1 - Math.exp(-dt * RATE));
    set(Math.abs(goal - next) < NEAR ? goal : next);
    if (value !== goal) return true;
    onDone?.(value);
    return false;
  };

  const setCloseUp = (on, { instant = false, done = null } = {}) => {
    goal = on ? 1 : 0;
    onDone = done;
    if (instant || still || value === goal) {
      set(goal);
      done?.(value);
    }
    wake();
  };

  return {
    step,
    setCloseUp,
    get value() {
      return value;
    },
  };
};
