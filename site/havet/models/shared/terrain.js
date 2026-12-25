import { THREE } from './materials.js';

export const waterline = (angle, seed = 0) =>
  1 + 0.08 * Math.sin(angle * 3 + seed) + 0.05 * Math.sin(angle * 5);

export const rock = (size, squash = 0.7, seed = 0) => {
  const body = new THREE.IcosahedronGeometry(size, 1),
    at = body.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const wobble =
      1 + 0.13 * Math.sin((at.getX(i) * 5 + at.getZ(i) * 4 + at.getY(i) * 3) / size + seed);
    at.setXYZ(i, at.getX(i) * wobble, at.getY(i) * squash * wobble, at.getZ(i) * wobble);
  }
  body.computeVertexNormals();
  return body;
};

export const mound = (radius, height, { seed = 0, rings = 16, spokes = 46, sink = 1.2 } = {}) => {
  const position = [0, height, 0],
    index = [],
    vertex = (ring, spoke) => 1 + (ring - 1) * spokes + (spoke % spokes);
  for (let ring = 1; ring <= rings; ring++)
    for (let spoke = 0; spoke < spokes; spoke++) {
      const angle = (spoke / spokes) * Math.PI * 2,
        part = ring / rings,
        reach = radius * part * waterline(angle, seed);
      position.push(
        Math.cos(angle) * reach,
        height * (1 - Math.pow(part, 1.8)) -
          sink * Math.pow(part, 8) +
          0.27 * height * Math.sin(angle * 4 + part * 7 + seed) * part * (1 - part),
        Math.sin(angle) * reach,
      );
    }
  for (let spoke = 0; spoke < spokes; spoke++)
    index.push(0, vertex(1, spoke + 1), vertex(1, spoke));
  for (let ring = 1; ring < rings; ring++)
    for (let spoke = 0; spoke < spokes; spoke++)
      index.push(
        vertex(ring, spoke),
        vertex(ring, spoke + 1),
        vertex(ring + 1, spoke),
        vertex(ring + 1, spoke),
        vertex(ring, spoke + 1),
        vertex(ring + 1, spoke + 1),
      );
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  body.setIndex(index);
  body.computeVertexNormals();
  return body;
};
