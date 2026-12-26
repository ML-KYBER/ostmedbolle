import * as THREE from '../../assets/three/three.module.min.js';
import { clamp } from '../../assets/js/core/numbers.js';

export const createTray = (stage, motion, depth) => {
  const { bun, anchors } = stage;
  const mesh = anchors.tray.getObjectByName('tray-mesh');
  const shift = new THREE.Vector3(0, -depth, 0).applyAxisAngle(
    new THREE.Vector3(1, 0, 0),
    -anchors.tray.rotation.x,
  );
  let out = 1;

  const set = amount => {
    out = clamp(amount, 0, 1);
    mesh.position.copy(shift).multiplyScalar(out);
    bun.position.copy(shift).multiplyScalar(out);
  };

  return {
    set,
    get out() {
      return out;
    },
    glideTo: (target, seconds, done) => {
      const from = out;
      return motion.tween(seconds, part => set(from + (target - from) * part), { done });
    },
    restore: () => {
      mesh.position.set(0, 0, 0);
      bun.position.set(0, 0, 0);
    },
  };
};
