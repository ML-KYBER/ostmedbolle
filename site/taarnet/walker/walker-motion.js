export const MAX_FLICK = 5;
const FOLLOW_CAP = 10;
const FRICTION = 1.3;
const SNAP_BELOW = 1.1;
const GIVE = 0.4;
const BOUNCE = { omega: 12, zeta: 0.45 };
const REST_DISTANCE = 0.003;
const REST_SPEED = 0.05;
const MAX_STEP = 0.05;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

const smoothDamp = (x, target, speed, smooth, maxSpeed, dt) => {
  const omega = 2 / smooth,
    k = omega * dt,
    decay = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k),
    reach = maxSpeed * smooth,
    change = clamp(x - target, -reach, reach),
    base = x - change,
    carry = (speed + omega * change) * dt;
  let next = base + (change + carry) * decay,
    after = (speed - omega * carry) * decay;
  if (target - x > 0 === next > target) {
    next = target;
    after = 0;
  }
  return [next, after];
};

export const createMotion = ({ top, stops }) => {
  let pos = 0,
    vel = 0,
    aim = 0,
    goal = 0,
    smooth = 0.12,
    cap = MAX_FLICK,
    mode = 'rest';

  const stopNear = slot =>
    stops.reduce((best, stop) => (Math.abs(stop - slot) < Math.abs(best - slot) ? stop : best), 0);
  const stopStep = (from, count) => {
    const at = stops.indexOf(stopNear(from));
    return stops[clamp(at + count, 0, stops.length - 1)];
  };
  const rubber = slot => {
    const inside = clamp(slot, 0, top),
      over = slot - inside;
    return inside + Math.sign(over) * GIVE * (1 - Math.exp(-Math.abs(over) / GIVE));
  };

  const settleTo = (slot, tau, speedCap) => {
    goal = slot;
    smooth = tau;
    cap = speedCap;
    mode = 'settle';
  };
  const settleNear = () =>
    settleTo(
      stopNear(pos + vel * 0.22),
      0.12 + 0.04 * Math.abs(stopNear(pos + vel * 0.22) - pos),
      Math.max(2.4, Math.abs(vel)),
    );

  const bounce = dt => {
    const { omega, zeta } = BOUNCE,
      end = pos < top / 2 ? 0 : top;
    vel += (-omega * omega * (pos - end) - 2 * zeta * omega * vel) * dt;
    pos += vel * dt;
    return end;
  };

  const advance = dt => {
    if (mode === 'drag') {
      const want = rubber(aim),
        change = clamp((want - pos) * (1 - Math.exp(-dt * 40)), -FOLLOW_CAP * dt, FOLLOW_CAP * dt);
      pos += change;
      vel += (change / dt - vel) * (1 - Math.exp(-dt * 18));
    } else if (mode === 'glide') {
      pos += vel * dt;
      vel *= Math.exp(-FRICTION * dt);
      if (pos < 0 || pos > top) mode = 'bounce';
      else if (Math.abs(vel) < SNAP_BELOW) settleNear();
    } else if (mode === 'bounce') {
      const end = bounce(dt);
      if (Math.abs(vel) < REST_SPEED && Math.abs(pos - end) < REST_DISTANCE) {
        pos = end;
        vel = 0;
        mode = 'rest';
        return true;
      }
    } else if (mode === 'settle') {
      [pos, vel] = smoothDamp(pos, goal, vel, smooth, cap, dt);
      if (Math.abs(pos - goal) < REST_DISTANCE && Math.abs(vel) < REST_SPEED) {
        pos = goal;
        vel = 0;
        mode = 'rest';
        return true;
      }
    }
    return false;
  };

  return {
    get pos() {
      return pos;
    },
    get shown() {
      return clamp(pos, 0, top);
    },
    get give() {
      return pos - clamp(pos, 0, top);
    },
    get speed() {
      return vel;
    },
    get mode() {
      return mode;
    },
    get resting() {
      return mode === 'rest';
    },
    get target() {
      return mode === 'settle' ? goal : stopNear(pos);
    },
    stopNear,
    stopStep,
    reset: slot => {
      pos = goal = aim = clamp(slot, 0, top);
      vel = 0;
      mode = 'rest';
    },
    grab: () => {
      aim = pos;
      mode = 'drag';
    },
    moveAim: slot => {
      aim = slot;
      if (mode !== 'drag') mode = 'drag';
    },
    shiftAim: by => {
      if (mode !== 'drag') {
        aim = pos;
        mode = 'drag';
      }
      aim += by;
    },
    release: speed => {
      vel = clamp(speed, -MAX_FLICK, MAX_FLICK);
      if (pos < 0 || pos > top) {
        mode = 'bounce';
      } else if (Math.abs(vel) < SNAP_BELOW) settleNear();
      else mode = 'glide';
    },
    goTo: slot => {
      const target = clamp(slot, 0, top),
        distance = Math.abs(target - pos),
        time = clamp(0.35 + 0.045 * distance, 0.35, 2.2);
      settleTo(target, time / 4, Math.max(5, (distance / time) * 1.6));
    },
    step: dt => {
      let rest = false,
        left = dt;
      while (left > 0) {
        const slice = Math.min(left, MAX_STEP);
        rest = advance(slice) || rest;
        left -= slice;
      }
      return rest;
    },
  };
};
