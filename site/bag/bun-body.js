import * as THREE from '../assets/three/three.module.min.js';
import { SEGMENTS, bottomAngle, cutAngle, domePoint, faceOf } from './bun-shape.js';

const SIDE_RINGS = { whole: 20, bottom: 7, lid: 13 };
const FACE_RINGS = [0.94, 0.62, 0.3, 0];
const STEP = 0.02;
const TOP = Math.PI / 2;

const ringsOf = kind => {
  const side = count => Array.from({ length: count + 1 }, (_, i) => ({ side: i / count }));
  const face = FACE_RINGS.map(reach => ({ face: reach }));
  if (kind === 'whole') return [{ cap: true }, ...side(SIDE_RINGS.whole)];
  return kind === 'bottom'
    ? [{ cap: true }, ...side(SIDE_RINGS.bottom), ...face]
    : [...face.reverse(), ...side(SIDE_RINGS.lid)];
};

const a = [0, 0, 0],
  b = [0, 0, 0],
  c = [0, 0, 0],
  d = [0, 0, 0];

const sideNormal = (form, u, phi, out) => {
  const low = Math.max(phi - STEP, -TOP + 0.01),
    high = Math.min(phi + STEP, TOP);
  domePoint(form, u, low, a);
  domePoint(form, u, high, b);
  domePoint(form, u - STEP, phi, c);
  domePoint(form, u + STEP, phi, d);
  const px = b[0] - a[0],
    py = b[1] - a[1],
    pz = b[2] - a[2],
    ux = d[0] - c[0],
    uy = d[1] - c[1],
    uz = d[2] - c[2];
  let x = py * uz - pz * uy,
    y = pz * ux - px * uz,
    z = px * uy - py * ux;
  const length = Math.hypot(x, y, z);
  if (length < 1e-7 || phi > TOP - 0.03) {
    x = 0;
    y = 1;
    z = 0;
  } else {
    x /= length;
    y /= length;
    z /= length;
  }
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
};

export const createDome = (kind, material) => {
  const rings = ringsOf(kind),
    across = SEGMENTS + 1,
    count = rings.length * across,
    position = new Float32Array(count * 3),
    normal = new Float32Array(count * 3),
    mark = new Float32Array(count * 4),
    index = [];
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < SEGMENTS; j++) {
      const p = i * across + j,
        q = p + across;
      index.push(p, q, p + 1, p + 1, q, q + 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('mark', new THREE.BufferAttribute(mark, 4));
  geometry.setIndex(index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = kind;
  mesh.frustumCulled = false;
  const point = [0, 0, 0],
    out = [0, 0, 0];

  const shape = form => {
    const from = kind === 'lid' ? cutAngle(form) : bottomAngle(form),
      to = kind === 'bottom' ? cutAngle(form) : TOP,
      face = faceOf(form),
      faceUp = kind === 'bottom' ? 1 : -1,
      drop = kind === 'lid' ? face.y : 0;
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i],
        isFace = ring.face !== undefined,
        isCap = ring.cap === true,
        isRim = !isFace && kind !== 'whole' && ring.side === (kind === 'bottom' ? 1 : 0),
        isFoot = kind !== 'lid' && ring.side === 0,
        phi = isFace ? cutAngle(form) : isCap ? from : from + (to - from) * ring.side;
      for (let j = 0; j <= SEGMENTS; j++) {
        const u = (j / SEGMENTS) * Math.PI * 2,
          at = i * across + j;
        domePoint(form, u, phi, point);
        if (isFace) {
          position[at * 3] = point[0] * ring.face;
          position[at * 3 + 1] = face.y - drop;
          position[at * 3 + 2] = point[2] * ring.face;
          normal[at * 3] = 0;
          normal[at * 3 + 1] = faceUp;
          normal[at * 3 + 2] = 0;
          mark[at * 4] = Math.cos(u) * ring.face;
          mark[at * 4 + 1] = 0;
          mark[at * 4 + 2] = Math.sin(u) * ring.face;
          mark[at * 4 + 3] = 1;
          continue;
        }
        sideNormal(form, u, phi, out);
        if (isCap) {
          point[0] = 0;
          point[2] = 0;
          out[0] = 0;
          out[1] = -1;
          out[2] = 0;
        }
        if (isRim || isFoot) {
          if (isRim) point[1] = face.y;
          out[1] += isRim ? faceUp : -1;
          const length = Math.hypot(out[0], out[1], out[2]) || 1;
          out[0] /= length;
          out[1] /= length;
          out[2] /= length;
        }
        position[at * 3] = point[0];
        position[at * 3 + 1] = point[1] - drop;
        position[at * 3 + 2] = point[2];
        normal[at * 3] = out[0];
        normal[at * 3 + 1] = out[1];
        normal[at * 3 + 2] = out[2];
        mark[at * 4] = Math.cos(phi) * Math.cos(u);
        mark[at * 4 + 1] = Math.sin(phi);
        mark[at * 4 + 2] = Math.cos(phi) * Math.sin(u);
        mark[at * 4 + 3] = 0;
      }
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.normal.needsUpdate = true;
    geometry.attributes.mark.needsUpdate = true;
  };

  return { mesh, shape, dispose: () => geometry.dispose() };
};

const SEED_SPOTS = Array.from({ length: 34 }, (_, i) => {
  const turn = i * 2.39996,
    rise = 0.18 + 0.8 * Math.sqrt((i + 0.5) / 34);
  return { u: turn, share: rise, spin: i * 1.7, flake: i % 3 === 0 };
});

export const createSeeds = (kit, seedColour, flakeColour) => {
  const geometry = new THREE.SphereGeometry(1, 7, 5);
  const material = kit.toon(null);
  const mesh = new THREE.InstancedMesh(geometry, material, SEED_SPOTS.length);
  mesh.name = 'seeds';
  mesh.frustumCulled = false;
  kit.track(geometry);
  const dummy = new THREE.Object3D(),
    tint = new THREE.Color(),
    point = [0, 0, 0],
    out = [0, 0, 0],
    up = new THREE.Vector3(0, 1, 0),
    facing = new THREE.Vector3();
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
