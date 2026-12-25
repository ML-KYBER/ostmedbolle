import * as THREE from '../../assets/three/three.module.min.js';
import { INK, LAYERS } from '../stage/toon-kit.js';

const COUNT = 60;
const SPACING = 0.075;

export const createTrail = (stage, parent) => {
  const geometry = new THREE.CircleGeometry(0.02, 10);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: INK,
    transparent: true,
    opacity: 0.8,
    depthTest: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, COUNT);
  mesh.frustumCulled = false;
  mesh.count = 0;
  stage.kit.layer(mesh, LAYERS.top);
  mesh.renderOrder = LAYERS.top * 2;
  parent.add(mesh);
  const dummy = new THREE.Object3D();
  let last = null;

  const add = (x, z) => {
    if (mesh.count >= COUNT) return;
    if (last && Math.hypot(x - last.x, z - last.z) < SPACING) return;
    last = { x, z };
    dummy.position.set(x, 0.09, z);
    dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count++, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  };

  return {
    add,
    clear: () => {
      mesh.count = 0;
      last = null;
    },
    fade: amount => {
      material.opacity = 0.8 * amount;
    },
    dispose: () => {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
};
