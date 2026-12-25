import * as THREE from '../../assets/three/three.module.min.js';
import { SEGMENTS, bottomAngle, cutAngle, domePoint, faceOf } from './shape.js';

const SIDE_RINGS = { whole: 20, bottom: 7, lid: 13 };
const FACE_RINGS = [0.94, 0.62, 0.3, 0];
const ACROSS = SEGMENTS + 1;
const FULL_TURN = Math.PI * 2;
const STEP = 0.02;
export const TOP = Math.PI / 2;
const FLAT_FROM = TOP - 0.03;

const sideRings = kind => {
  const count = SIDE_RINGS[kind];
  const rim = { whole: -1, bottom: count, lid: 0 }[kind];
  const foot = kind === 'lid' ? -1 : 0;
  return Array.from({ length: count + 1 }, (_, i) => ({
    part: 'side',
    share: i / count,
    isRim: i === rim,
    isFoot: i === foot,
  }));
};

const ringsOf = kind => {
  const cap = { part: 'cap', share: 0 };
  const side = sideRings(kind);
  const face = FACE_RINGS.map(reach => ({ part: 'face', reach }));
  if (kind === 'whole') return [cap, ...side];
  return kind === 'bottom' ? [cap, ...side, ...face] : [...face.reverse(), ...side];
};

const indexFor = ringCount => {
  const index = [];
  for (let i = 0; i < ringCount - 1; i++)
    for (let j = 0; j < SEGMENTS; j++) {
      const p = i * ACROSS + j;
      const q = p + ACROSS;
      index.push(p, q, p + 1, p + 1, q, q + 1);
    }
  return index;
};

const set = (out, x, y, z) => {
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
};

const below = [0, 0, 0];
const above = [0, 0, 0];
const before = [0, 0, 0];
const after = [0, 0, 0];

export const sideNormal = (form, u, phi, out) => {
  const low = Math.max(phi - STEP, -TOP + 0.01);
  const high = Math.min(phi + STEP, TOP);
  domePoint(form, u, low, below);
  domePoint(form, u, high, above);
  domePoint(form, u - STEP, phi, before);
  domePoint(form, u + STEP, phi, after);
  const px = above[0] - below[0];
  const py = above[1] - below[1];
  const pz = above[2] - below[2];
  const ux = after[0] - before[0];
  const uy = after[1] - before[1];
  const uz = after[2] - before[2];
  const x = py * uz - pz * uy;
  const y = pz * ux - px * uz;
  const z = px * uy - py * ux;
  const length = Math.hypot(x, y, z);
  if (length < 1e-7 || phi > FLAT_FROM) return set(out, 0, 1, 0);
  return set(out, x / length, y / length, z / length);
};

const tipNormal = (normal, up) => {
  normal[1] += up;
  const length = Math.hypot(normal[0], normal[1], normal[2]) || 1;
  set(normal, normal[0] / length, normal[1] / length, normal[2] / length);
};

export const createDome = (kind, material) => {
  const rings = ringsOf(kind);
  const count = rings.length * ACROSS;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const mark = new Float32Array(count * 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('mark', new THREE.BufferAttribute(mark, 4));
  geometry.setIndex(indexFor(rings.length));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = kind;
  mesh.frustumCulled = false;
  const faceUp = kind === 'bottom' ? 1 : -1;
  const point = [0, 0, 0];
  const out = [0, 0, 0];

  const write = (at, drop, isFace) => {
    position[at * 3] = point[0];
    position[at * 3 + 1] = point[1] - drop;
    position[at * 3 + 2] = point[2];
    normal[at * 3] = out[0];
    normal[at * 3 + 1] = out[1];
    normal[at * 3 + 2] = out[2];
    mark[at * 4 + 3] = isFace ? 1 : 0;
  };

  const writeMark = (at, x, y, z) => {
    mark[at * 4] = x;
    mark[at * 4 + 1] = y;
    mark[at * 4 + 2] = z;
  };

  const shapeFace = (ring, faceY) => {
    set(point, point[0] * ring.reach, faceY, point[2] * ring.reach);
    set(out, 0, faceUp, 0);
  };

  const shapeSide = (ring, u, phi, form, faceY) => {
    if (ring.part === 'cap') {
      set(point, 0, point[1], 0);
      set(out, 0, -1, 0);
      return;
    }
    sideNormal(form, u, phi, out);
    if (ring.isRim) {
      point[1] = faceY;
      tipNormal(out, faceUp);
    } else if (ring.isFoot) tipNormal(out, -1);
  };

  const shape = form => {
    const cut = cutAngle(form);
    const from = kind === 'lid' ? cut : bottomAngle(form);
    const to = kind === 'bottom' ? cut : TOP;
    const faceY = faceOf(form).y;
    const drop = kind === 'lid' ? faceY : 0;
    rings.forEach((ring, i) => {
      const isFace = ring.part === 'face';
      const phi = isFace ? cut : from + (to - from) * ring.share;
      for (let j = 0; j <= SEGMENTS; j++) {
        const u = (j / SEGMENTS) * FULL_TURN;
        const at = i * ACROSS + j;
        domePoint(form, u, phi, point);
        if (isFace) {
          shapeFace(ring, faceY);
          writeMark(at, Math.cos(u) * ring.reach, 0, Math.sin(u) * ring.reach);
        } else {
          shapeSide(ring, u, phi, form, faceY);
          writeMark(at, Math.cos(phi) * Math.cos(u), Math.sin(phi), Math.cos(phi) * Math.sin(u));
        }
        write(at, drop, isFace);
      }
    });
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.normal.needsUpdate = true;
    geometry.attributes.mark.needsUpdate = true;
  };

  return { mesh, shape, dispose: () => geometry.dispose() };
};
