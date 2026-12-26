import { distance } from '../game/places.js';
import { glow } from '../models/kit.js';

const SECONDS = 3.8;
const AHEAD = 25;

export const createAnswerLight = ({ at }) => {
  const sprite = glow(34, '#ffd27a', 0);
  let left = 0;
  let way = null;
  sprite.material.blending = 1;
  sprite.renderOrder = 6;

  return {
    sprite,
    get left() {
      return left;
    },
    shine(towards) {
      way = towards;
      left = SECONDS;
    },
    update(dt, on) {
      left = Math.max(0, left - dt);
      const strength = on ? Math.sin(Math.min(1, left / SECONDS) * Math.PI) ** 0.7 : 0;
      sprite.visible = strength > 0.01;
      sprite.material.opacity = strength * 0.92;
      if (!way || !sprite.visible) return;
      const far = distance(way, at) || 1;
      const out = Math.min(far, AHEAD);
      sprite.position.set(
        at.x + ((way.x - at.x) / far) * out,
        3.6,
        at.z + ((way.z - at.z) / far) * out,
      );
    },
  };
};
