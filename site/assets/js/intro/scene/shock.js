import * as THREE from '../../../three/three.module.min.js';
import { TAN_HALF_VIEW, visibleSpan } from './measures.js';
import { RIPPLE_MS } from './ripples.js';

export const createShock = ({ camera, holder, aim, ripples, knocks, still }) => {
  const forward = new THREE.Vector3();
  const away = new THREE.Vector3();
  const spot = new THREE.Vector3();

  const pointBesideFigure = ({ origin, direction }) => {
    camera.getWorldDirection(forward);
    const depth = forward.dot(away.copy(holder.position).sub(origin));
    spot.copy(origin).addScaledVector(direction, depth / forward.dot(direction));
    return depth;
  };

  const addRipples = (x, y, radius, now) => {
    for (let i = 0; i < 2; i++)
      ripples.add({
        at: now + i * 140,
        x: x / innerWidth,
        y: 1 - y / innerHeight,
        radius: radius * (1 - i * 0.3),
        strength: (still ? 0.5 : 1) * (1 - i * 0.55),
      });
  };

  const hitFigure = (reach, span, now) => {
    away.copy(holder.position).sub(spot);
    const distance = away.length();
    const force = (still ? 0.4 : 1) * Math.max(0.3, 1 - distance / (reach * 1.4));
    if (distance > 0.25) away.divideScalar(distance);
    else away.set(0, 0, 0);
    away.addScaledVector(forward, 0.5).normalize();
    knocks.hitLater({
      at: now + RIPPLE_MS * Math.min(0.45, 1 - Math.cbrt(Math.max(0, 1 - distance / reach))),
      shove: away.clone().multiplyScalar(Math.max(span, 1.5) * 2.6 * force),
      twist: new THREE.Vector3(-away.y * 2.4, away.x * 1.6, -away.x * 3).multiplyScalar(force),
    });
  };

  return (x, y) => {
    const depth = pointBesideFigure(aim(x, y).ray);
    const span = visibleSpan(camera.aspect);
    const now = performance.now();
    const reach = span * 0.5;
    addRipples(x, y, reach / (2 * Math.max(depth, 1) * TAN_HALF_VIEW), now);
    hitFigure(reach, span, now);
  };
};
