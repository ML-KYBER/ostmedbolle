import { THREE } from './materials.js';

export const waterline = (angle, seed = 0) =>
  1 + 0.08 * Math.sin(angle * 3 + seed) + 0.05 * Math.sin(angle * 5);

export const rock = (size, squash = 0.7, seed = 0) => {
  const body = new THREE.IcosahedronGeometry(size, 1);
  const at = body.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const wobble =
      1 + 0.13 * Math.sin((at.getX(i) * 5 + at.getZ(i) * 4 + at.getY(i) * 3) / size + seed);
    at.setXYZ(i, at.getX(i) * wobble, at.getY(i) * squash * wobble, at.getZ(i) * wobble);
  }
  body.computeVertexNormals();
  return body;
};
