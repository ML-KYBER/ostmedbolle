import { BOUNDS } from './set.js';
import { STOPS } from './stops.js';
import { createStride } from './stride.js';

const SPEED = 890;
const SLOWEST = 610;
const JUMP = 620;
const GRAVITY = 1900;
const STEP = 0.23;
const STANDS_STILL = 0.17;

export const createWalking = ({ sound, onArrive, onExit }) => {
  const stops = STOPS.map(stop => stop.at);
  const { exit, sign, walkTo } = BOUNDS;
  const way = { exit, sign, end: walkTo, stops, speed: SPEED };
  const stride = createStride(way);
  const hero = { x: walkTo, up: 0, rise: 0, facing: 1, moving: false };
  let waiting = null;
  let stepIn = 0;
  let told = walkTo;
  let still = STANDS_STILL;

  const fall = dt => {
    if (!hero.rise && hero.up <= 0) return;
    hero.rise -= GRAVITY * dt;
    hero.up = Math.max(0, hero.up + hero.rise * dt);
    if (hero.up > 0) return;
    hero.rise = 0;
    stepIn = STEP;
    sound('land');
  };

  /** As in the street, his legs go on for a moment, so they do not stutter behind a slow finger. */
  const pace = (dt, quiet) => {
    hero.x = stride.at;
    still += dt;
    const step = hero.x - told;
    if (Math.abs(step) > 0.2) {
      told = hero.x;
      still = 0;
      hero.facing = Math.sign(step);
    }
    hero.moving = !quiet && still < STANDS_STILL;
  };

  const tread = dt => {
    stepIn -= dt;
    if (!hero.moving || hero.up || stepIn > 0) return;
    stepIn = STEP;
    sound('step');
  };

  const arrive = () => {
    if (!stride.arrived()) return;
    hero.x = stride.at = stride.target;
    stride.speed = 0;
    const then = waiting;
    waiting = null;
    if (then) onArrive(then);
  };

  const settle = () => {
    if (stride.target === stride.at) return false;
    stride.at = stride.target;
    stride.speed = 0;
    return stride.at <= exit;
  };

  const pushed =
    push =>
    (...how) => {
      waiting = null;
      return push(...how);
    };

  const put = pushed(x => {
    stride.put(x);
    told = stride.at;
    still = STANDS_STILL;
    Object.assign(hero, { x: stride.at, up: 0, rise: 0, moving: false });
  });

  return {
    get waiting() {
      return waiting;
    },
    hero,
    put,
    hold: pushed(stride.hold),
    release: stride.release,
    step: pushed(stride.step),
    nudge: pushed(stride.nudge),
    grab: pushed(stride.grab),
    dragBy: stride.dragBy,
    letGo: stride.letGo,
    halt: pushed(stride.halt),
    leave: pushed(stride.leave),
    atSign: () => stride.atSign(),

    /** On a low screen the quay is small, and he walks as many pixels a second as in the street. */
    keepPace(scale) {
      way.speed = Math.max(SPEED, SLOWEST / scale);
    },

    go(x, then = null) {
      stride.go(x);
      waiting = then;
    },

    jump() {
      if (hero.up > 0) return;
      hero.rise = JUMP;
      sound('hop');
    },

    update(dt, quiet) {
      const out = quiet ? settle() : stride.update(dt);
      pace(dt, quiet);
      fall(dt);
      tread(dt);
      if (out) onExit();
      else arrive();
    },
  };
};
