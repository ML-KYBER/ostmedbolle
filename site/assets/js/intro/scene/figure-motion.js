import * as THREE from '../../../three/three.module.min.js';
import { clamp } from '../../core/numbers.js';
import { visibleSpan } from './measures.js';
import { moveLimbs, swimStrength } from './swim.js';

const FACING_US = 3.83;

export const createFigureMotion = ({ holder, limbs }, knocks, camera, still) => {
  const calm = still ? 0.35 : 1;
  const velocity = new THREE.Vector3();
  const previous = new THREE.Vector3();
  const step = new THREE.Vector3();
  const turned = { yaw: 0, pitch: 0 };
  let hasPrevious = false;

  const float = (t, span, delta) => {
    holder.position.set(
      (Math.sin(t * 0.21) * 0.75 + Math.sin(t * 0.13 + 1.2) * 0.25) * span * 0.55 * calm,
      (Math.sin(t * 0.17 + 0.8) * 0.7 + Math.sin(t * 0.09) * 0.3) * 0.75 * calm,
      (Math.sin(t * 0.11 + 2.0) * 1.1 - 0.4) * calm,
    );
    if (hasPrevious)
      velocity.lerp(
        step.copy(holder.position).sub(previous).divideScalar(delta),
        Math.min(1, delta * 2),
      );
    previous.copy(holder.position);
    hasPrevious = true;
  };

  const rotate = t => {
    const { spin, twist } = knocks;
    holder.rotation.set(
      Math.sin(t * 0.12 + 0.7) * 0.16 + Math.cos(t * 0.2) * 0.05 - velocity.y * 0.25 + turned.pitch,
      FACING_US +
        Math.sin(t * 0.16) * 0.3 +
        Math.sin(t * 0.093 + 1.3) * 0.12 +
        velocity.x * 0.35 +
        turned.yaw,
      Math.sin(t * 0.1 + 2.0) * 0.1 - velocity.x * 0.22 + spin,
    );
    holder.rotation.x += spin * 0.7 + twist.x;
    holder.rotation.y += twist.y;
    holder.rotation.z += twist.z;
  };

  return {
    move: (time, isHeld) => {
      const { delta, drift: t } = time;
      const span = visibleSpan(camera.aspect);
      float(t, span, delta);
      knocks.move(holder.position, time, span);
      if (!isHeld) {
        turned.yaw += (0 - turned.yaw) * Math.min(1, delta * 0.8);
        turned.pitch += (0 - turned.pitch) * Math.min(1, delta * 0.8);
      }
      rotate(t);
      holder.scale.setScalar(0.78 * Math.min(1, 0.62 + camera.aspect * 0.45));
      if (limbs.shoulder)
        moveLimbs(limbs, t, swimStrength(velocity.length(), knocks.shoveSpeed()) * calm);
    },
    turn: (dx, dy) => {
      turned.yaw += dx * 0.006;
      turned.pitch = clamp(turned.pitch + dy * 0.004, -1.1, 1.1);
    },
    reset: () => {
      hasPrevious = false;
      velocity.set(0, 0, 0);
    },
  };
};
