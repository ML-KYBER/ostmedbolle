import { clamp } from '../../core/numbers.js';
import { smooth } from '../../core/easing.js';
import * as THREE from '../../../three/three.module.min.js';
import { CAMERA_DISTANCE } from './measures.js';

export const createCameraPath = (camera, still) => {
  const calm = still ? 0.35 : 1;
  const target = new THREE.Vector3();
  const goal = new THREE.Vector3();

  const orbit = (t, seconds) => {
    const reach = 0.265 * Math.min(1, camera.aspect) * calm;
    const azimuth = (Math.sin(t * 0.13) * 0.55 + Math.sin(t * 0.071 + 1.0) * 0.28) * reach;
    const elevation = Math.sin(t * 0.09 + 0.5) * 0.08 * calm;
    const radius = CAMERA_DISTANCE + 4 * (1 - smooth(clamp(seconds / 5)));
    camera.position.set(
      Math.sin(azimuth) * Math.cos(elevation) * radius,
      Math.sin(elevation) * radius,
      Math.cos(azimuth) * Math.cos(elevation) * radius,
    );
  };

  const sway = t => {
    camera.position.x += Math.sin(t * 0.83) * 0.018 + Math.sin(t * 2.1 + 1.0) * 0.006;
    camera.position.y += Math.sin(t * 0.67 + 2.0) * 0.014 + Math.sin(t * 1.7) * 0.005;
  };

  const shake = (seconds, sinceImpact) => {
    const strength = Math.max(0, 1 - sinceImpact / 1.2) ** 2 * 0.2;
    camera.position.x += Math.sin(seconds * 71) * strength;
    camera.position.y += Math.cos(seconds * 83) * strength;
  };

  return {
    move: ({ seconds, delta, drift: t }, subject, sinceImpact) => {
      orbit(t, seconds);
      if (!still) sway(t);
      if (!still && sinceImpact !== null) shake(seconds, sinceImpact);
      target.lerp(goal.copy(subject).multiplyScalar(0.2), Math.min(1, delta * 1.5));
      camera.lookAt(target);
      if (still) return;
      camera.rotateX(-0.5 * (1 - smooth(clamp(seconds / 4.4))));
      camera.rotateZ(Math.sin(t * 0.23) * 0.012);
    },
    reset: () => target.set(0, 0, 0),
  };
};
