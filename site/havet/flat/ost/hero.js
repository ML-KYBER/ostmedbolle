import { clamp } from '../../../assets/js/core/numbers.js';
import { near } from '../draw.js';
import { walkFrame } from '../walker.js';
import { START, keepInside, openingNear } from './level.js';

const PACE = 224;
const BLOW = 0.45;
export const TALL = 42;

export const createHero = ({ input, still, sound, particles }) => {
  const pace = PACE * (still ? 0.92 : 1),
    hero = {
      x: START[0],
      y: START[1],
      vx: 0,
      vy: 0,
      walked: 0,
      flip: false,
      pose: 'staa',
      turn: 0,
      horn: 0,
    };

  const move = dt => {
    const [stickX, stickY] = input.stick;
    hero.vx = near(hero.vx, stickX * pace, 11, dt);
    hero.vy = near(hero.vy, stickY * pace, 11, dt);
    const { x: fromX, y: fromY } = hero;
    let blocked;
    [hero.x, hero.y, blocked] = keepInside(hero.x + hero.vx * dt, hero.y + hero.vy * dt);
    const opening =
      blocked && (stickX || stickY) ? openingNear(hero.x, hero.y, stickX, stickY) : null;
    if (opening) {
      const help = pace * 0.7 * dt;
      [hero.x, hero.y] = keepInside(hero.x + opening.dx * help, hero.y + opening.dy * help);
    }
    return Math.hypot(hero.x - fromX, hero.y - fromY);
  };

  const tread = moved => {
    if (Math.floor((hero.walked + moved) / 46) <= Math.floor(hero.walked / 46)) return;
    sound('step', { volume: 0.4 });
    if (hero.x <= 60) return;
    particles.add({
      kind: 'crumb',
      x: hero.x,
      y: hero.y + TALL,
      vx: -hero.vx * 0.2,
      vy: -50,
      g: 420,
      size: 5,
      life: 0.4,
      spin: 6,
      color: '#ffd27a',
    });
  };

  const poseAt = (speed, clock) => {
    if (hero.horn) return 'op';
    if (speed > 26) return walkFrame(hero.walked);
    return clock % 3.4 < 0.13 ? 'blink' : 'staa';
  };

  return Object.assign(hero, {
    liftHorn() {
      hero.horn = BLOW;
    },
    walk(dt, clock) {
      const moved = move(dt);
      tread(moved);
      hero.walked += moved;
      if (Math.abs(hero.vx) > 18) hero.flip = hero.vx < 0;
      const lean = clamp(hero.vx / 1500 + (hero.flip ? -1 : 1) * (hero.vy / 900));
      hero.turn = near(hero.turn, lean, 9, dt);
      hero.horn = Math.max(0, hero.horn - dt);
      hero.pose = poseAt(moved / dt, clock);
    },
  });
};
