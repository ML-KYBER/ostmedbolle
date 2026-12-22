import { angleTo } from './motion.js';
import { roller } from './waves.js';

const smooth = value => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

export const createRoller = ({ ocean, sound }) => {
  let live = null;
  return {
    get live() {
      return live;
    },
    get spot() {
      return live && !live.hit ? { x: roller.x, z: roller.z } : null;
    },
    send({ from, away = 50, pace = 8.4, height = 1.25, onHit }) {
      const at = ocean.at,
        turn = at.heading + from;
      Object.assign(roller, {
        dx: Math.sin(turn),
        dz: Math.cos(turn),
        x: at.x - Math.sin(turn) * away,
        z: at.z - Math.cos(turn) * away,
      });
      live = { turn, pace, height, onHit, age: 0, hit: false, left: 3.6 };
    },
    stop() {
      roller.height = 0;
      live = null;
    },
    update(dt) {
      if (!live) return;
      const at = ocean.at;
      live.age += dt;
      roller.x += roller.dx * live.pace * dt;
      roller.z += roller.dz * live.pace * dt;
      const ox = at.x - roller.x,
        oz = at.z - roller.z,
        ahead = ox * roller.dx + oz * roller.dz,
        across = ox * roller.dz - oz * roller.dx,
        follow = across * (1 - Math.exp(-dt / 0.7));
      roller.x += roller.dz * follow;
      roller.z -= roller.dx * follow;
      if (!live.hit && ahead < 1) {
        live.hit = true;
        const off = angleTo(at.heading, live.turn);
        sound.play('plask', { size: 0.9 });
        ocean.rings.add(at.x, at.z, { size: 5, life: 1.2 });
        live.onHit?.(Math.abs(Math.sin(off)));
      }
      if (live.hit || live.age > 16) live.left -= dt;
      roller.height = live.height * smooth(live.age / 1.6) * smooth(live.left / 2.4);
      if (live.left > 0) return;
      roller.height = 0;
      live = null;
    },
  };
};
