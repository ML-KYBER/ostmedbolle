import { smooth } from './motion.js';

export const createTray = (stage, depth) => {
  const { THREE } = stage.three,
    mesh = stage.anchors.tray.getObjectByName('tray-mesh'),
    bun = stage.bun,
    shift = new THREE.Vector3(0, -depth, 0).applyAxisAngle(
      new THREE.Vector3(1, 0, 0),
      -stage.anchors.tray.rotation.x,
    );
  let out = 1;

  const set = amount => {
    out = Math.min(1, Math.max(0, amount));
    mesh.position.copy(shift).multiplyScalar(out);
    bun.position.copy(shift).multiplyScalar(out);
  };

  return {
    set,
    get out() {
      return out;
    },
    shift,
    restore: () => {
      mesh.position.set(0, 0, 0);
      bun.position.set(0, 0, 0);
    },
    glide: (motion, from, to, seconds, done) =>
      motion.tween(seconds, part => set(from + (to - from) * part), { ease: smooth, done }),
  };
};
