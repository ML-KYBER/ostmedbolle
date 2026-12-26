import { dialogueOpen } from '../../assets/js/town/dialogue.js';
import { smooth } from '../../assets/js/core/easing.js';
import { WATERLINE } from './set.js';

const EASE = 5;
const LEAD = 0.31;
const TALK_X = 1640;

export const createCamera = view => {
  let glide = null;
  let box = null;

  document.addEventListener('dialogue:open', event => (box = event.detail.element));
  document.addEventListener('dialogue:close', () => (box = null));

  const follow = hero => view.clamp(hero.x + hero.facing * Math.min(240, view.width * LEAD));

  const lift = () => {
    if (!box?.isConnected || !dialogueOpen()) return 0;
    const roof = box.offsetTop - 40;
    const water = (WATERLINE - view.top) * view.scale;
    const head = (560 - view.top) * view.scale;
    return Math.max(0, Math.min(water - roof, head - 8));
  };

  return {
    jump(hero) {
      glide = null;
      view.shift = 0;
      view.x = follow(hero);
      view.draw();
    },

    toFrame(seconds) {
      if (!seconds) return this.cut();
      glide = { time: 0, length: seconds, x: view.x, shift: view.shift };
    },

    cut() {
      glide = null;
      view.x = view.frame.x;
      view.shift = 0;
      view.draw();
    },

    update(dt, { hero, talking, focus, locked, quiet }) {
      let x;
      let shift;
      if (locked) {
        if (!glide) return;
        glide.time = Math.min(glide.length, glide.time + dt);
        const t = glide.time / glide.length;
        const eased = smooth(t);
        view.x = glide.x + (view.frame.x - glide.x) * eased;
        view.shift = glide.shift * (1 - eased);
        view.draw();
        return;
      }
      if (talking) {
        x = view.width < 900 ? view.clamp(TALK_X) : view.frame.x;
        shift = lift();
      } else {
        x = focus ? view.clamp(focus.x + focus.width / 2) : follow(hero);
        shift = 0;
      }
      const part = quiet ? 1 : 1 - Math.exp(-dt * EASE);
      const nextX = view.x + (x - view.x) * part;
      const nextShift = view.shift + (shift - view.shift) * part;
      if (Math.abs(nextX - view.x) < 0.02 && Math.abs(nextShift - view.shift) < 0.02) return;
      view.x = nextX;
      view.shift = nextShift;
      view.draw();
    },
  };
};
