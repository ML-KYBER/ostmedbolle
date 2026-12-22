const QUIET_AFTER = 40;
const CLOSER = 22;
const AGAIN = 60;
const LEFT_ALONE = 180;

export const createHelp = ({ onNudge, onOffer }) => {
  let best = Infinity,
    goalId = null,
    idle = 0,
    level = 0,
    rest = 0,
    paused = false;

  const calm = () => {
    idle = 0;
    level = 0;
  };

  return {
    get level() {
      return level;
    },
    get waiting() {
      return idle;
    },
    event: calm,
    leaveAlone() {
      calm();
      rest = LEFT_ALONE;
    },
    pause(on) {
      paused = on;
    },
    update(dt, goal, position) {
      if (paused || goal.x === null) return;
      if (goal.id !== goalId) {
        goalId = goal.id;
        best = Infinity;
        calm();
      }
      const away = Math.hypot(goal.x - position.x, goal.z - position.z);
      if (away < best - CLOSER) {
        best = away;
        calm();
        return;
      }
      if (rest > 0) {
        rest -= dt;
        return;
      }
      idle += dt;
      if (idle < QUIET_AFTER) return;
      idle = 0;
      level += 1;
      if (level === 1) onNudge(goal, 1);
      else if (level === 2) onOffer(goal);
      else {
        onNudge(goal, 2);
        level = 1;
        rest = AGAIN;
      }
    },
  };
};

export const createTries = () => {
  const failed = new Map();
  return {
    fail(id) {
      failed.set(id, (failed.get(id) ?? 0) + 1);
      return failed.get(id);
    },
    count: id => failed.get(id) ?? 0,
    easy: id => Math.min(3, failed.get(id) ?? 0),
    clear: id => failed.delete(id),
  };
};
