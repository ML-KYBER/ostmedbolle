import { BOUNDS } from './set.js';

const SPEED = 430;
const JUMP = 620;
const GRAVITY = 1900;
const STEP = 0.29;

export const createWalking = ({ sound, onArrive }) => {
  const hero = { x: 1180, up: 0, rise: 0, facing: 1, moving: false };
  let target = null;
  let pace = SPEED;
  let waiting = null;
  let stepIn = 0;

  const clamp = x => Math.min(BOUNDS.walkTo, Math.max(BOUNDS.walkFrom, x));

  return {
    hero,

    get waiting() {
      return waiting;
    },

    go(x, then = null) {
      target = clamp(x);
      pace = Math.max(SPEED, Math.abs(target - hero.x) / 1.5);
      waiting = then;
    },

    stop() {
      target = null;
      waiting = null;
    },

    put(x) {
      hero.x = clamp(x);
      hero.up = 0;
      hero.rise = 0;
      hero.moving = false;
      target = null;
      waiting = null;
    },

    jump() {
      if (hero.up > 0) return;
      hero.rise = JUMP;
      sound('land');
    },

    update(dt, push) {
      let step = 0;
      if (push) {
        target = null;
        waiting = null;
        step = push * SPEED * dt;
      } else if (target !== null) {
        const away = target - hero.x;
        step = Math.sign(away) * Math.min(Math.abs(away), pace * dt);
      }
      const before = hero.x;
      hero.x = clamp(hero.x + step);
      hero.moving = Math.abs(hero.x - before) > 0.2;
      if (hero.moving) hero.facing = Math.sign(hero.x - before);
      if (hero.rise || hero.up > 0) {
        hero.rise -= GRAVITY * dt;
        hero.up = Math.max(0, hero.up + hero.rise * dt);
        if (hero.up === 0) hero.rise = 0;
      }
      stepIn -= dt;
      if (hero.moving && !hero.up && stepIn <= 0) {
        stepIn = STEP;
        sound('step');
      }
      if (target !== null && Math.abs(target - hero.x) < 0.5) {
        const then = waiting;
        target = null;
        waiting = null;
        if (then) onArrive(then);
      }
    },
  };
};
