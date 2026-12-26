import { THREE } from './materials.js';
import { curveThrough } from './curves.js';

const bandFaces = (rows, count, { closed, loop }) => {
  const index = [];
  const last = loop ? rows : rows - 1;
  for (let row = 0; row < last; row++)
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const a = row * count + i;
      const b = row * count + ((i + 1) % count);
      const c = ((row + 1) % rows) * count + i;
      const d = ((row + 1) % rows) * count + ((i + 1) % count);
      index.push(a, b, c, b, d, c);
    }
  return index;
};

const addCaps = (rings, points, index) => {
  const count = rings[0].length;
  for (const [row, turned] of [
    [0, true],
    [rings.length - 1, false],
  ]) {
    const from = points.length;
    points.push(...rings[row]);
    for (let i = 1; i < count - 1; i++)
      index.push(...(turned ? [from, from + i + 1, from + i] : [from, from + i, from + i + 1]));
  }
};

const volumeOf = (points, index, middle) => {
  let volume = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const centre = new THREE.Vector3(...middle);
  for (let i = 0; i < index.length; i += 3) {
    a.set(...points[index[i]]).sub(centre);
    b.set(...points[index[i + 1]]).sub(centre);
    c.set(...points[index[i + 2]]).sub(centre);
    volume += a.dot(b.cross(c));
  }
  return volume;
};

export const loft = (rings, { inward = false, caps = false, closed = true, loop = false } = {}) => {
  const points = rings.flat();
  const middle = points.reduce((sum, p) => sum.map((v, i) => v + p[i] / points.length), [0, 0, 0]);
  const index = bandFaces(rings.length, rings[0].length, { closed, loop });
  if (caps) addCaps(rings, points, index);
  if (volumeOf(points, index, middle) < 0 !== inward)
    for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
};

export const body = (stops, { sides = 12, parts = 2 } = {}) => {
  const full = stops.map(([z, y, wide, up, down = up]) => [z, y, wide, up, down]);
  const [y, wide, up, down] = [1, 2, 3, 4].map(column => curveThrough(full, column));
  const size = (read, z) => Math.max(0.0005, read(z));
  const point = (z, angle) => {
    const s = Math.sin(angle);
    return [Math.cos(angle) * size(wide, z), y(z) + s * (s > 0 ? size(up, z) : size(down, z)), z];
  };
  const rows = full
    .slice(0, -1)
    .flatMap(([z], i) =>
      Array.from({ length: parts }, (_, k) => z + ((full[i + 1][0] - z) * k) / parts),
    )
    .concat(full.at(-1)[0]);
  const shape = loft(
    rows.map(z => Array.from({ length: sides }, (_, i) => point(z, (i / sides) * Math.PI * 2))),
  );
  const angle = (px, py, pz) => {
    const lift = py - y(pz);
    return Math.atan2(lift / size(lift > 0 ? up : down, pz), px / size(wide, pz));
  };
  const slope = (px, py, pz) => {
    const turn = angle(px, py, pz);
    return Math.asin(Math.sin(turn));
  };
  const normal = (z, turn) => {
    const at = new THREE.Vector3(...point(z, turn));
    const along = new THREE.Vector3(...point(z + 0.01, turn)).sub(at);
    const around = new THREE.Vector3(...point(z, turn + 0.05)).sub(at);
    return around.cross(along).normalize();
  };
  return { shape, point, slope, normal, height: y };
};

const UP = new THREE.Vector3(0, 0, 1);

export const stick = (shape, at, facing) => {
  const placed = shape.clone();
  placed.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, facing));
  placed.translate(...at);
  return placed;
};

export const patch = (radius, sides = 7, squash = 1) => {
  const shape = new THREE.CircleGeometry(radius, sides);
  shape.scale(1, squash, 1);
  shape.translate(0, 0, 0.004);
  return shape;
};
