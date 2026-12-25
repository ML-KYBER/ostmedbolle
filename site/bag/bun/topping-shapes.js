import * as THREE from '../../assets/three/three.module.min.js';
import { PEPPER_COLOUR, SALT_COLOUR } from './colours.js';

export const GRAINS = {
  peber: {
    colour: PEPPER_COLOUR,
    squash: 0.7,
    shape: () => new THREE.IcosahedronGeometry(0.024, 0),
  },
  salt: {
    colour: SALT_COLOUR,
    squash: 0.8,
    shape: () => new THREE.BoxGeometry(0.044, 0.044, 0.044),
  },
};

export const jamShape = () => {
  const geometry = new THREE.SphereGeometry(0.3, 20, 12);
  const spot = geometry.attributes.position;
  for (let i = 0; i < spot.count; i++) {
    const x = spot.getX(i);
    const y = spot.getY(i);
    const z = spot.getZ(i);
    const lump = 1 + 0.16 * Math.sin(x * 11 + 1) * Math.sin(z * 9 + 2);
    spot.setXYZ(i, x * lump, Math.max(y, 0) * 0.42, z * lump);
  }
  geometry.computeVertexNormals();
  return geometry;
};

export const berryShape = () => new THREE.SphereGeometry(0.055, 10, 8);
