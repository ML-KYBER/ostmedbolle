import { clamp } from '../../assets/js/core/numbers.js';
import { moodAt } from './walker-moods.js';

const CYCLES_PER_SLOT = 1.5;
const WALK_HOLD_MS = 120;
const TURN_RATE = 12.5;
const TURN_AFTER = 0.06;
const BREATH_SECONDS = 2.8;
const BLINK_MS = 130;
const LONG_AGO = -1e9;
const BALL_FRAME = 'kugle';
const BALL_PIVOT = [0.01, 0.46];

export const createLook = ({ figure, motion, still }) => {
  const state = {
    facing: 1,
    turn: 1,
    drift: 0,
    phase: 0,
    movedAt: LONG_AGO,
    blinkUntil: 0,
    mood: null,
    puppet: null,
  };

  const isWalking = time => time - state.movedAt < WALK_HOLD_MS;

  const isCalm = time => !state.mood && state.turn === state.facing && time >= state.blinkUntil;

  const moved = (delta, time) => {
    state.movedAt = time;
    state.mood = null;
    state.phase += Math.abs(delta) * CYCLES_PER_SLOT;
    state.drift = Math.sign(delta) === Math.sign(state.drift) ? state.drift + delta : delta;
    if (Math.abs(state.drift) > TURN_AFTER) state.facing = Math.sign(state.drift);
  };

  const moodFrame = (time, pose) => {
    if (!state.mood) return null;
    const step = moodAt(state.mood.kind, (time - state.mood.start) / 1000, still);
    if (!step) {
      state.mood = null;
      return null;
    }
    const { frame, ...change } = step;
    Object.assign(pose, change);
    return frame;
  };

  const breathe = (time, pose) => {
    const breath = Math.sin((time / 1000) * ((Math.PI * 2) / BREATH_SECONDS));
    pose.sy = 1 + 0.017 * breath;
    pose.sx = 1 - 0.009 * breath;
  };

  const frameAt = (time, pose) => {
    if (isWalking(time)) return `gaa-${(Math.floor(state.phase * 6) % 6) + 1}`;
    const frame = moodFrame(time, pose);
    if (frame) return frame;
    if (still) return 'staa';
    breathe(time, pose);
    return time < state.blinkUntil ? 'blink' : 'staa';
  };

  const stretch = pose => {
    const give = clamp(motion.give, -0.6, 0.6);
    if (!give) return;
    pose.dx += give * 0.35;
    pose.tilt -= give * 0.5;
    pose.sx *= 1 + Math.abs(give) * 0.2;
    pose.sy *= 1 - Math.abs(give) * 0.2;
  };

  const turnBy = most => {
    const { facing, turn } = state;
    state.turn = still ? facing : turn + clamp(facing - turn, -most, most);
  };

  const show = (time, dt, opacity) => {
    const pose = { dx: 0, dy: 0, sx: 1, sy: 1, tilt: 0, pivot: null };
    if (state.puppet) {
      pose.tilt = state.puppet.tilt;
      pose.pivot = state.puppet.pivot;
      figure.show(state.puppet.frame);
    } else {
      figure.show(frameAt(time, pose));
      stretch(pose);
    }
    turnBy(TURN_RATE * dt);
    figure.place({ ...pose, turn: state.turn, opacity });
  };

  return {
    moved,
    show,
    isWalking,
    isCalm,
    hasRested: time => isCalm(time) && time - state.movedAt > WALK_HOLD_MS,
    hasMood: () => Boolean(state.mood),
    isBall: () => state.puppet?.frame === BALL_FRAME,
    setMood: (kind, start) => {
      state.mood = kind ? { kind, start } : null;
    },
    stand: () => {
      state.movedAt = LONG_AGO;
      state.mood = null;
    },
    blink: time => {
      state.blinkUntil = time + BLINK_MS;
    },
    face: sign => {
      state.facing = state.turn = sign < 0 ? -1 : 1;
    },
    pose: (frame, tilt = 0) => {
      state.puppet = frame ? { frame, tilt, pivot: null } : null;
    },
    ball: (on, tilt = 0) => {
      state.puppet = on ? { frame: BALL_FRAME, tilt, pivot: BALL_PIVOT } : null;
    },
  };
};
