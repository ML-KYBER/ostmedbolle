import { mergeVertices } from '../../../assets/three/BufferGeometryUtils.js';
import { THREE, materials } from './materials.js';

export const matrixOf = ({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')),
    Array.isArray(scale) ? new THREE.Vector3(...scale) : new THREE.Vector3(scale, scale, scale),
  );

const faceMiddle = (list, get, i) => (list[get](i) + list[get](i + 1) + list[get](i + 2)) / 3;
const AXES = ['getX', 'getY', 'getZ'];

const tonesFor = (shape, tone) => {
  const at = shape.attributes.position;
  const facing = shape.attributes.normal;
  const out = new Float32Array(at.count * 3);
  const colour = new THREE.Color();
  if (typeof tone === 'string') colour.set(tone);
  for (let i = 0; i < at.count; i += 3) {
    if (typeof tone === 'function')
      colour.set(
        tone(
          ...AXES.map(get => faceMiddle(at, get, i)),
          ...AXES.map(get => faceMiddle(facing, get, i)),
        ),
      );
    for (let corner = 0; corner < 3; corner++) colour.toArray(out, (i + corner) * 3);
  }
  return out;
};

const weld = shape => {
  const bare = new THREE.BufferGeometry();
  bare.setAttribute('position', shape.attributes.position.clone());
  if (shape.index) bare.setIndex(shape.index.clone());
  const welded = mergeVertices(bare, 0.001);
  welded.computeVertexNormals();
  return welded;
};

const join = parts => {
  const count = parts.reduce((sum, part) => sum + part.position.length / 3, 0);
  const geometry = new THREE.BufferGeometry();
  for (const name of Object.keys(parts[0])) {
    if (name === 'index') continue;
    const size = name === 'line' ? 1 : 3;
    const all = new Float32Array(count * size);
    let from = 0;
    for (const part of parts) {
      all.set(part[name], from);
      from += part[name].length;
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  if (parts[0].index) {
    const index = [];
    let from = 0;
    for (const part of parts) {
      for (const value of part.index) index.push(value + from);
      from += part.position.length / 3;
    }
    geometry.setIndex(index);
  }
  return geometry;
};

const createPool = (geometries, count) => {
  const group = new THREE.Group();
  const meshes = Object.entries(geometries)
    .filter(([, geometry]) => geometry)
    .map(([name, geometry]) => new THREE.InstancedMesh(geometry, materials[name], count));
  const matrix = new THREE.Matrix4();
  const gone = new THREE.Matrix4().makeScale(0, 0, 0);
  const turning = new THREE.Quaternion();
  const angles = new THREE.Euler(0, 0, 0, 'YXZ');
  const spot = new THREE.Vector3();
  const size = new THREE.Vector3();
  for (const mesh of meshes) {
    mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, gone);
    group.add(mesh);
  }
  const write = (index, value) => {
    for (const mesh of meshes) {
      mesh.setMatrixAt(index, value);
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  return {
    group,
    count,
    // eslint-disable-next-line max-params -- called every frame for every instance: an options object would be allocated each time
    set(index, x, y, z, turn = 0, tilt = 0, scale = 1) {
      angles.set(tilt, turn, 0);
      matrix.compose(
        spot.set(x, y, z),
        turning.setFromEuler(angles),
        size.set(scale, scale, scale),
      );
      write(index, matrix);
    },
    hide: index => write(index, gone),
  };
};

export const createModel = () => {
  const lit = [];
  const lamp = [];
  const ink = [];

  const add = (shape, tone, { line = 2, lamp: glowing = false, ...place } = {}) => {
    const matrix = matrixOf(place);
    const open = shape.index ? shape.toNonIndexed() : shape.clone();
    if (!open.attributes.normal) open.computeVertexNormals();
    const colour = tonesFor(open, tone);
    open.applyMatrix4(matrix);
    (glowing ? lamp : lit).push({
      position: open.attributes.position.array,
      normal: open.attributes.normal.array,
      color: colour,
    });
    if (line) {
      const hull = weld(shape);
      hull.applyMatrix4(matrix);
      ink.push({
        position: hull.attributes.position.array,
        normal: hull.attributes.normal.array,
        line: new Float32Array(hull.attributes.position.count).fill(line),
        index: hull.index.array,
      });
    }
    return api;
  };

  const geometries = () => ({
    ink: ink.length ? join(ink) : null,
    lit: lit.length ? join(lit) : null,
    lamp: lamp.length ? join(lamp) : null,
  });

  const build = () => {
    const group = new THREE.Group();
    for (const [name, geometry] of Object.entries(geometries()))
      if (geometry) group.add(new THREE.Mesh(geometry, materials[name]));
    return group;
  };

  const instances = count => createPool(geometries(), count);

  const api = { add, build, instances };
  return api;
};
