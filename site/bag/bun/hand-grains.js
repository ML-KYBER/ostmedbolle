import * as THREE from '../../assets/three/three.module.min.js';
import { GRAINS } from './topping-shapes.js';

const MOST = { peber: 140, salt: 110 };
const LAY_FLAT = 0.018;

export const createHandGrains = (kit, kind, addToGroup) => {
  const { shape, colour, squash } = GRAINS[kind];
  const geometry = shape();
  const mesh = new THREE.InstancedMesh(geometry, kit.toon(colour), MOST[kind]);
  mesh.count = 0;
  mesh.frustumCulled = false;
  kit.track(geometry);
  addToGroup(mesh);
  const dummy = new THREE.Object3D();

  return {
    get count() {
      return mesh.count;
    },
    clear: () => {
      mesh.count = 0;
    },
    add: (x, z) => {
      if (mesh.count >= MOST[kind]) return;
      const spin = (mesh.count * 2.399) % 6.28;
      dummy.position.set(x, LAY_FLAT, z);
      dummy.rotation.set(spin, spin * 2, spin * 3);
      dummy.scale.set(1, squash, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count, dummy.matrix);
      mesh.count += 1;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
};
