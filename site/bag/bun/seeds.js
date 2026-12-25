import * as THREE from '../../assets/three/three.module.min.js';
import { TOP, sideNormal } from './body.js';
import { bottomAngle, cutAngle, domePoint, faceOf } from './shape.js';

const SEED_SPOTS = Array.from({ length: 34 }, (_, i) => {
  const turn = i * 2.39996;
  const rise = 0.18 + 0.8 * Math.sqrt((i + 0.5) / 34);
  return { u: turn, share: rise, spin: i * 1.7, flake: i % 3 === 0 };
});

export const createSeeds = (kit, seedColour, flakeColour) => {
  const geometry = new THREE.SphereGeometry(1, 7, 5);
  const material = kit.toon(null);
  const mesh = new THREE.InstancedMesh(geometry, material, SEED_SPOTS.length);
  mesh.name = 'seeds';
  mesh.frustumCulled = false;
  kit.track(geometry);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const point = [0, 0, 0];
  const out = [0, 0, 0];
  const up = new THREE.Vector3(0, 1, 0);
  const facing = new THREE.Vector3();
  SEED_SPOTS.forEach((spot, i) =>
    mesh.setColorAt(i, tint.copy(spot.flake ? flakeColour : seedColour)),
  );
  const place = (form, upper) => {
    const from = upper ? cutAngle(form) : bottomAngle(form);
    SEED_SPOTS.forEach((spot, i) => {
      const phi = Math.max(from + 0.08, TOP * (1 - spot.share) * 0.96 + 0.04);
      domePoint(form, spot.u, phi, point);
      sideNormal(form, spot.u, phi, out);
      dummy.position.set(point[0], point[1] - (upper ? faceOf(form).y : 0), point[2]);
      dummy.quaternion.setFromUnitVectors(up, facing.set(out[0], out[1], out[2]));
      dummy.rotateY(spot.spin);
      dummy.scale.set(spot.flake ? 0.05 : 0.036, 0.014, spot.flake ? 0.03 : 0.02);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  return { mesh, place };
};
