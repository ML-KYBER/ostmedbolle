import * as THREE from '../../assets/three/three.module.min.js';
import { SPOTS, UNIT } from './set-plan.js';

export const createAnchors = scene => {
  const anchors = {};
  for (const [name, spot] of Object.entries(SPOTS)) {
    const anchor = new THREE.Object3D();
    anchor.name = name;
    anchor.position.set(spot.x / UNIT, -spot.y / UNIT, 0);
    anchor.rotation.x = THREE.MathUtils.degToRad(spot.pitch);
    scene.add(anchor);
    anchors[name] = anchor;
  }
  return anchors;
};

export const createSeats = (anchors, carrier, lift) => {
  let taken = 'table';

  const at = name => {
    const { position, rotation } = anchors[name];
    const up = new THREE.Vector3(0, lift[name] ?? 0, 0).applyEuler(rotation);
    return { position: position.clone().add(up), pitch: rotation.x };
  };

  return {
    get taken() {
      return taken;
    },
    at,
    sit: name => {
      const { position, pitch } = at(name);
      carrier.position.copy(position);
      carrier.rotation.x = pitch;
      taken = name;
    },
  };
};
