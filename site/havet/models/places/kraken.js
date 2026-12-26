import { THREE } from '../kit.js';
import { buildArm } from './kraken-arm.js';
import { buildHead } from './kraken-head.js';

export const buildKraken = () => {
  const group = new THREE.Group();
  const head = buildHead();
  const arms = Array.from({ length: 6 }, (_, i) => buildArm(i));
  group.add(head.group, ...arms.map(arm => arm.group));
  return {
    group,
    parts: { head: head.set, arm: (i, wanted) => arms[i].set(wanted) },
    shore: 5,
    shape: () => 5,
    dock: { x: 0, z: 11 },
    height: 11,
    update(t, dt) {
      head.update(t, dt);
      for (let i = 0; i < arms.length; i++) arms[i].update(t);
    },
  };
};
