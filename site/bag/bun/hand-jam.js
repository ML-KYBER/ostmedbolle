import * as THREE from '../../assets/three/three.module.min.js';
import { BERRY_COLOUR, JAM_COLOUR } from './colours.js';
import { berryShape, jamShape } from './topping-shapes.js';

const MOST = 6;
const BIGGEST = 1.5;

const nearestTo = (drops, x, z) => {
  let nearest = drops[0];
  let gap = Infinity;
  for (const drop of drops) {
    const away = Math.hypot(drop.position.x - x, drop.position.z - z);
    if (away >= gap) continue;
    gap = away;
    nearest = drop;
  }
  return nearest;
};

export const createHandJam = (kit, addToGroup) => {
  const geometry = jamShape();
  const berryGeometry = berryShape();
  kit.track(geometry, berryGeometry);
  const material = kit.toon(JAM_COLOUR);
  const fruit = kit.toon(BERRY_COLOUR);
  const drops = [];

  const swell = drop => {
    drop.userData.size = Math.min(BIGGEST, drop.userData.size + 0.2);
    drop.scale.setScalar(drop.userData.size);
    return drop;
  };

  return {
    get count() {
      return drops.length;
    },
    clear: () => {
      for (const drop of drops) drop.removeFromParent();
      drops.length = 0;
    },
    add: (x, z, size) => {
      if (drops.length >= MOST) return swell(nearestTo(drops, x, z));
      const drop = new THREE.Group();
      drop.add(kit.outline(new THREE.Mesh(geometry, material)));
      const berry = new THREE.Mesh(berryGeometry, fruit);
      berry.position.set(0.04, 0.1, -0.03);
      drop.add(berry);
      drop.position.set(x, 0.002, z);
      drop.userData.size = size;
      drop.scale.setScalar(size);
      addToGroup(drop);
      drops.push(drop);
      return drop;
    },
  };
};
