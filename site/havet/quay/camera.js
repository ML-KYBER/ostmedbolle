import { dialogueOpen } from '../../assets/js/town/dialogue.js';
import { smooth, smoothstep } from '../../assets/js/core/easing.js';
import { topOf } from './framing.js';
import { BOUNDS, HORIZON, SKY, WATERLINE } from './set.js';

const EASE = 5;
const PLACE = { mid: 0.5, ahead: 0.3 };
const TURN = { from: 960, to: 1340 };
const KNEE = 120;

/** Stops at the limit like a foot on a brake: `side` is 1 for an upper limit, -1 for a lower one. */
const softly = (value, limit, side, knee) => {
  const over = (value - limit) * side + knee;
  if (over <= 0) return value;
  if (over >= 2 * knee) return limit;
  return value - (side * over * over) / (4 * knee);
};

/**
 * Where the camera is when the hero is at `x`. He keeps his place on the screen: in the middle on
 * a phone, and further to the left as he nears the boat, so there is room for it.
 */
export const cameraAt = (x, { width, tall, frame }) => {
  const near = tall ? smoothstep(TURN.from, TURN.to, x) : 1;
  const place = PLACE.mid + (PLACE.ahead - PLACE.mid) * near;
  const most = frame.x;
  const least = Math.min(most, BOUNDS.camera + width / 2);
  const knee = Math.min(KNEE, (most - least) / 2);
  const wanted = x + (0.5 - place) * width;
  return softly(softly(wanted, least, -1, knee / 2), most, 1, knee);
};

export const createCamera = view => {
  let glide = null;
  let box = null;

  document.addEventListener('dialogue:open', event => (box = event.detail.element));
  document.addEventListener('dialogue:close', () => (box = null));

  /** How far the quay has to rise over the captain's words, and stay under the sun he speaks of. */
  const lift = skyward => {
    if (!box?.isConnected || !dialogueOpen()) return view.shift;
    const roof = box.offsetTop - 40;
    const water = (WATERLINE - view.top) * view.scale;
    const head = (560 - view.top) * view.scale;
    const under = (HORIZON - topOf(SKY, view) - SKY.height) * view.scale;
    return Math.max(0, Math.min(water - roof, head - 8, skyward ? under - 8 : Infinity));
  };

  const glideOn = dt => {
    glide.time = Math.min(glide.length, glide.time + dt);
    const eased = smooth(glide.time / glide.length);
    view.x = glide.x + (glide.to() - glide.x) * eased;
    view.shift = glide.shift * (1 - eased);
    view.draw();
  };

  const glideTo = (to, seconds) =>
    (glide = { time: 0, length: seconds, x: view.x, shift: view.shift, to });

  return {
    jump(x) {
      glide = null;
      view.shift = 0;
      view.x = cameraAt(x, view);
      view.draw();
    },

    toFrame(seconds) {
      if (!seconds) return this.cut();
      glideTo(() => view.frame.x, seconds);
    },

    toHero(x, seconds) {
      glideTo(() => cameraAt(x, view), seconds);
    },

    cut() {
      glide = null;
      view.x = view.frame.x;
      view.shift = 0;
      view.draw();
    },

    update(dt, { x, talking, skyward, locked, quiet }) {
      if (glide) {
        glideOn(dt);
        if (!locked && glide.time === glide.length) glide = null;
        return;
      }
      if (locked) return;
      const nextX = cameraAt(x, view);
      const shift = talking ? lift(skyward) : 0;
      const part = quiet ? 1 : 1 - Math.exp(-dt * EASE);
      const nextShift = view.shift + (shift - view.shift) * part;
      if (Math.abs(nextX - view.x) < 0.02 && Math.abs(nextShift - view.shift) < 0.02) return;
      view.x = nextX;
      view.shift = nextShift;
      view.draw();
    },
  };
};
