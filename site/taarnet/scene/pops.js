const RATE = 16;
const DONE = 0.01;

export const createPops = still => {
  const pops = new Map();
  let focused = -1;

  const focus = index => {
    focused = index;
    if (index >= 0 && !pops.has(index)) pops.set(index, still ? 1 : 0);
  };

  const step = dt => {
    const share = still ? 1 : 1 - Math.exp(-dt * RATE);
    let moving = false;
    for (const [index, value] of pops) {
      const goal = index === focused ? 1 : 0;
      const next = value + (goal - value) * share;
      if (Math.abs(goal - next) >= DONE) {
        pops.set(index, next);
        moving = true;
      } else if (goal) pops.set(index, 1);
      else pops.delete(index);
    }
    return moving;
  };

  return { focus, step, any: () => pops.size > 0, amount: index => pops.get(index) ?? 0 };
};
