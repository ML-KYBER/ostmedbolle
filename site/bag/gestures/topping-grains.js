import { gap } from './pointer-input.js';

const MILL_HEIGHT = 0.34;
const PEPPER_PER_TAP = 13;
const SHAKER_HEIGHT = 0.4;
const SHAKER_TILT = -0.5;
const SALT_EVERY = 12;
const SALT_PER_SHAKE = 3;

export const createPepper = ({ ctx, motion, face, tools, mill, fall, commit }) => {
  const show = at => tools.show('peber', at, MILL_HEIGHT);

  return {
    press: at => {
      if (!at.isInside) return;
      commit('peber');
      show(at);
      ctx.cue('grinder-turn', 1);
      if (!motion.still) motion.tween(0.3, part => (mill.rotation.y = part * 1.2));
      fall.spawn('peber', at, {
        floor: face.floor,
        height: face.level + 0.5,
        spread: face.radius() * 0.5,
        count: PEPPER_PER_TAP,
      });
      tools.putAway('peber', 700);
    },
    move: show,
    release: () => tools.putAway('peber', 500),
  };
};

export const createSalt = ({ ctx, motion, face, tools, shaker, fall, commit }) => {
  let isShaking = false;
  let stopShaking = null;
  let travelled = 0;
  let last = null;

  const show = at => tools.show('salt', at, SHAKER_HEIGHT);

  const sprinkle = (at, speed) => {
    commit('salt');
    show(at);
    shaker.rotation.z = SHAKER_TILT;
    if (at.isInside)
      fall.spawn('salt', at, {
        floor: face.floor,
        height: face.level + 0.42,
        spread: face.radius() * 0.18,
        count: SALT_PER_SHAKE,
      });
    ctx.cue('salt-shake', Math.min(1, speed));
  };

  const shake = () => {
    const began = performance.now();
    stopShaking?.();
    isShaking = true;
    stopShaking = motion.run(() => {
      const passed = performance.now() - began;
      shaker.rotation.z = SHAKER_TILT + Math.sin(passed / 40) * 0.12;
      return isShaking;
    });
  };

  return {
    press: (at, point) => {
      last = point;
      travelled = 0;
      sprinkle(at, 0);
      shake();
    },
    move: (at, point) => {
      const step = gap(point, last);
      last = point;
      travelled += step;
      show(at);
      if (travelled < SALT_EVERY) return;
      travelled = 0;
      sprinkle(at, step / 20);
    },
    release: () => {
      stopShaking();
      tools.putAway('salt', 200);
    },
    cancel: () => {
      isShaking = false;
    },
  };
};
