const RATE = 4;

export const createViewShift = (camera, size, still) => {
  const shift = { x: 0, y: 0 };
  const goal = { x: 0, y: 0 };

  const moving = () => Math.abs(goal.x - shift.x) > 0.1 || Math.abs(goal.y - shift.y) > 0.1;

  const apply = () => {
    if (Math.abs(shift.x) < 0.5 && Math.abs(shift.y) < 0.5) camera.clearViewOffset();
    else camera.setViewOffset(size.width, size.height, shift.x, shift.y, size.width, size.height);
  };

  const update = dt => {
    if (!moving()) return;
    const mix = still ? 1 : 1 - Math.exp(-dt * RATE);
    shift.x += (goal.x - shift.x) * mix;
    shift.y += (goal.y - shift.y) * mix;
    apply();
  };

  const set = (x, y) => {
    goal.x = x;
    goal.y = y;
  };

  return { set, apply, update, moving };
};
