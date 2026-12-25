import * as THREE from '../../assets/three/three.module.min.js';
import { mergeVertices } from '../../assets/three/BufferGeometryUtils.js';
import { gradientMap } from '../../taarnet/scene/toon-kit.js';

export { THREE };

export const INK = '#2b1d14';
const NIGHT_TINT = '#7f86bd';

const inkUniforms = THREE.UniformsUtils.merge([
  THREE.UniformsLib.fog,
  { uViewport: { value: new THREE.Vector2(1, 1) }, uColour: { value: new THREE.Color(INK) } },
]);

const INK_VERTEX = `
attribute float line;
uniform vec2 uViewport;
#include <common>
#include <fog_pars_vertex>
void main() {
  vec3 transformed = position;
  #ifdef USE_INSTANCING
    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(transformed, 1.0);
    vec3 facing = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  #else
    vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
    vec3 facing = normalize(normalMatrix * normal);
  #endif
  gl_Position = projectionMatrix * mvPosition;
  vec4 tip = projectionMatrix * vec4(mvPosition.xyz + facing * 0.05, 1.0);
  vec2 lean = (tip.xy / tip.w - gl_Position.xy / gl_Position.w) * uViewport;
  float reach = length(lean);
  float thin = clamp(120.0 / max(-mvPosition.z, 1.0), 0.45, 1.0);
  if (reach > 0.00001) gl_Position.xy += (lean / reach) * (2.0 * line * thin / uViewport) * gl_Position.w;
  #include <fog_vertex>
}`;

const INK_FRAGMENT = `
uniform vec3 uColour;
#include <common>
#include <fog_pars_fragment>
void main() {
  gl_FragColor = vec4(uColour, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const inkSide = side =>
  new THREE.ShaderMaterial({
    uniforms: inkUniforms,
    vertexShader: INK_VERTEX,
    fragmentShader: INK_FRAGMENT,
    side,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: 6,
    polygonOffsetUnits: 24,
  });

export const materials = {
  ink: inkSide(THREE.BackSide),
  lit: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap() }),
  lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
};

const glows = new Set();
const cards = new Set();
let night = false;

export const isNight = () => night;

export const setNight = on => {
  night = on;
  materials.lit.color.set(on ? NIGHT_TINT : '#ffffff');
  for (const glow of glows) glow.visible = on && glow.userData.wanted !== false;
  for (const card of cards) card.material.color.set(on ? '#aab0dc' : '#ffffff');
};

export const setInkSize = (width, height) => inkUniforms.uViewport.value.set(width, height);

const matrixOf = ({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')),
    Array.isArray(scale) ? new THREE.Vector3(...scale) : new THREE.Vector3(scale, scale, scale),
  );

const faceMiddle = (list, get, i) => (list[get](i) + list[get](i + 1) + list[get](i + 2)) / 3;
const AXES = ['getX', 'getY', 'getZ'];

const tonesFor = (shape, tone) => {
  const at = shape.attributes.position,
    facing = shape.attributes.normal,
    out = new Float32Array(at.count * 3),
    colour = new THREE.Color();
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
  const count = parts.reduce((sum, part) => sum + part.position.length / 3, 0),
    geometry = new THREE.BufferGeometry();
  for (const name of Object.keys(parts[0])) {
    if (name === 'index') continue;
    const size = name === 'line' ? 1 : 3,
      all = new Float32Array(count * size);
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

export const createModel = () => {
  const lit = [],
    lamp = [],
    ink = [];

  const add = (shape, tone, { line = 2, lamp: glowing = false, ...place } = {}) => {
    const matrix = matrixOf(place),
      open = shape.index ? shape.toNonIndexed() : shape.clone();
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

  const instances = count => {
    const group = new THREE.Group(),
      meshes = Object.entries(geometries())
        .filter(([, geometry]) => geometry)
        .map(([name, geometry]) => new THREE.InstancedMesh(geometry, materials[name], count)),
      matrix = new THREE.Matrix4(),
      gone = new THREE.Matrix4().makeScale(0, 0, 0),
      turning = new THREE.Quaternion(),
      angles = new THREE.Euler(0, 0, 0, 'YXZ'),
      spot = new THREE.Vector3(),
      size = new THREE.Vector3();
    for (const mesh of meshes) {
      mesh.frustumCulled = false;
      for (let i = 0; i < count; i++) mesh.setMatrixAt(i, gone);
      group.add(mesh);
    }
    const write = (i, value) => {
      for (const mesh of meshes) {
        mesh.setMatrixAt(i, value);
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
    return {
      group,
      count,
      set(i, x, y, z, turn = 0, tilt = 0, scale = 1) {
        angles.set(tilt, turn, 0);
        matrix.compose(
          spot.set(x, y, z),
          turning.setFromEuler(angles),
          size.set(scale, scale, scale),
        );
        write(i, matrix);
      },
      hide: i => write(i, gone),
    };
  };

  const api = { add, build, instances };
  return api;
};

export const box = (width, height, depth) => new THREE.BoxGeometry(width, height, depth);
export const ball = (radius, wide = 14, tall = 10) => new THREE.SphereGeometry(radius, wide, tall);
export const rod = (top, bottom, height, sides = 10) =>
  new THREE.CylinderGeometry(top, bottom, height, sides);
export const lathe = (points, spokes = 30) =>
  new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    spokes,
  );
export const tube = (points, radius, steps = 24, sides = 7, closed = false) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      points.map(point => new THREE.Vector3(...point)),
      closed,
    ),
    steps,
    radius,
    sides,
    closed,
  );

export const shapeFrom = (points, holes = []) => {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [x, y, radius] of holes) {
    const hole = new THREE.Path();
    hole.absarc(x, y, radius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return shape;
};

export const slab = (shape, depth, bevel = 0, curveSegments = 14) => {
  const body = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments,
  });
  body.translate(0, 0, -depth / 2);
  return body;
};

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
    at = (ring, spoke) => 1 + (ring - 1) * spokes + (spoke % spokes);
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
  for (let spoke = 0; spoke < spokes; spoke++) index.push(0, at(1, spoke + 1), at(1, spoke));
  for (let ring = 1; ring < rings; ring++)
    for (let spoke = 0; spoke < spokes; spoke++)
      index.push(
        at(ring, spoke),
        at(ring, spoke + 1),
        at(ring + 1, spoke),
        at(ring + 1, spoke),
        at(ring, spoke + 1),
        at(ring + 1, spoke + 1),
      );
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  body.setIndex(index);
  body.computeVertexNormals();
  return body;
};

export const waterline = (angle, seed = 0) =>
  1 + 0.08 * Math.sin(angle * 3 + seed) + 0.05 * Math.sin(angle * 5);

const HALO = 64;
let haloMap = null;
const softDisc = () => {
  if (haloMap) return haloMap;
  const data = new Uint8Array(HALO * HALO * 4).fill(255);
  for (let row = 0; row < HALO; row++)
    for (let column = 0; column < HALO; column++) {
      const away = Math.hypot(column + 0.5 - HALO / 2, row + 0.5 - HALO / 2) / (HALO / 2),
        light =
          away < 0.35 ? 1 - (away / 0.35) * 0.58 : 0.42 * Math.max(0, 1 - (away - 0.35) / 0.65);
      data[(row * HALO + column) * 4 + 3] = 255 * light;
    }
  haloMap = new THREE.DataTexture(data, HALO, HALO);
  haloMap.magFilter = haloMap.minFilter = THREE.LinearFilter;
  haloMap.needsUpdate = true;
  return haloMap;
};

export const glow = (size, tone = '#ffca6b', strength = 0.75) => {
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softDisc(),
      color: tone,
      transparent: true,
      opacity: strength,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.scale.setScalar(size);
  halo.visible = night;
  glows.add(halo);
  return halo;
};

export const ray = (length, near, far) => {
  const shape = new THREE.BufferGeometry(),
    points = [],
    tones = [],
    order = [],
    parts = 12;
  for (let i = 0; i <= parts; i++) {
    const at = i / parts,
      half = near + (far - near) * at;
    for (const [edge, share] of [
      [-1, 0],
      [0, 1],
      [1, 0],
    ]) {
      points.push(length * at, half * edge, 0);
      tones.push(1, 0.85, 0.5, 0.5 * Math.pow(1 - at, 1.4) * share);
    }
    if (i < parts)
      for (const j of [0, 1])
        order.push(
          i * 3 + j,
          i * 3 + j + 3,
          i * 3 + j + 1,
          i * 3 + j + 1,
          i * 3 + j + 3,
          i * 3 + j + 4,
        );
  }
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(tones, 4));
  shape.setIndex(order);
  return new THREE.Mesh(
    shape,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
};

export const card = (image, width, height, { lift = 0 } = {}) => {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const geometry = new THREE.PlaneGeometry(width, height);
  geometry.translate(0, height / 2 + lift, 0);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  mesh.material.color.set(night ? '#aab0dc' : '#ffffff');
  cards.add(mesh);
  return mesh;
};
