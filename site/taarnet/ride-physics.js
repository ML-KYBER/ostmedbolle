import { courseOf, hits } from './ride-course.js';

export const PACE = { ramp: 5.9, flat: 2.7, near: 0.68, lookFlat: 2.2, lookNear: 3.6 };
const START_SECONDS = 1.5;
const SPEED_EASE = 2.4;
const BUMP_SLOW = 0.62;
const BUMP_SECONDS = 0.9;
const LANE_EASE = 9;
const LANE_SPEED = 3.4;
const KICK = 0.22;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export const createRidePhysics = (layout, course = courseOf(layout)) => {
  const top = layout.topSlot,
    state = { slot: top, speed: 0, across: 0, time: 0, bumps: 0, slow: 0, done: false },
    hit = new Set();

  const target = () => {
    const flat = layout.onFlat(Math.max(0, state.slot - PACE.lookFlat)),
      near = course.some(
        item => item.slot < state.slot && item.slot > state.slot - PACE.lookNear && !hit.has(item),
      );
    return (flat ? PACE.flat : PACE.ramp) * (near ? PACE.near : 1);
  };

  const step = (dt, goal) => {
    if (state.done) return [];
    const events = [];
    state.time += dt;
    state.slow = Math.max(0, state.slow - dt / BUMP_SECONDS);
    const start = clamp(state.time / START_SECONDS, 0, 1),
      aim = target() * (1 - BUMP_SLOW * state.slow) * start * start * (3 - 2 * start) || 0;
    state.speed += (aim - state.speed) * (1 - Math.exp(-dt * SPEED_EASE));
    state.slot = Math.max(0, state.slot - state.speed * dt);
    const want = clamp(goal, -1, 1),
      change = clamp(
        (want - state.across) * (1 - Math.exp(-dt * LANE_EASE)),
        -LANE_SPEED * dt,
        LANE_SPEED * dt,
      );
    state.across = clamp(state.across + change, -1, 1);
    for (const item of course)
      if (!hit.has(item) && hits(item, state.slot, state.across)) {
        hit.add(item);
        state.bumps++;
        state.slow = 1;
        state.across = clamp(
          state.across + Math.sign(state.across - item.across || 1) * KICK,
          -1,
          1,
        );
        events.push({ type: 'bump', item });
      }
    if (state.slot <= 0) {
      state.done = true;
      events.push({ type: 'done' });
    }
    return events;
  };

  return { state, course, step };
};
