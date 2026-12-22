import * as THREE from '../assets/three/three.module.min.js';
import { BUTTER_COLOUR, CHEESE_COLOURS, MELTED_COLOUR, shade } from './bun-colours.js';
import { createButterPaint } from './bun-butter-paint.js';
import { domeHeightAt, seededRandom } from './bun-shape.js';
import { colour } from './toon-kit.js';

const GRID = 16;
const SLICE_REACH = 0.76;
const DROOP_FROM = 0.9;
export const sliceHeight = mm => 0.008 + mm * 0.0235;
export const SLAB_HEIGHT = 0.1;

export const CHEESE_LOOK = {
  mild: {
    round: 0.22,
    holes: [
      [-0.35, 0.2, 0.09],
      [0.3, -0.3, 0.07],
      [0.1, 0.44, 0.06],
    ],
    crystals: 0,
    rind: 0.84,
  },
  lagret: {
    round: 0.22,
    holes: [
      [-0.4, -0.35, 0.13],
      [0.36, 0.3, 0.15],
      [-0.2, 0.36, 0.09],
      [0.42, -0.32, 0.1],
      [0, -0.04, 0.11],
      [-0.58, 0.08, 0.06],
    ],
    crystals: 0,
    rind: 0.8,
  },
  ekstra: {
    round: 0.2,
    holes: [
      [-0.3, 0.3, 0.11],
      [0.36, -0.2, 0.12],
      [0.04, -0.5, 0.07],
      [0.46, 0.46, 0.06],
    ],
    crystals: 0.7,
    rind: 0.76,
  },
  gammel: { round: 0.14, holes: [], crystals: 1, rind: 0.62, crumbly: 0.035 },
  vegansk: { round: 0.6, holes: [], crystals: 0, rind: 0.9 },
};

const PARS = `
uniform vec3 uCheese, uRind, uHoleColour, uHoleWall, uCrystal;
uniform vec3 uHoles[8];
uniform float uCrystals, uWall;
vec3 cheeseColour() {
  if (vMark.w > 0.02) return uRind;
  vec2 p = vMark.xy;
  vec3 c = uCheese;
  for (int i = 0; i < 8; i++) {
    vec3 hole = uHoles[i];
    float inside = (1.0 - edge(hole.z, length(p - hole.xy))) * step(0.001, hole.z);
    float wall = edge(hole.z, length(p - hole.xy + vec2(0.35, 0.5) * hole.z * uWall));
    c = mix(c, mix(uHoleColour, uHoleWall, wall), inside);
  }
  return mix(c, uCrystal, uCrystals * dots(p, 5.0, 0.07, 0.5));
}`;

const perimeter = () => {
  const half = GRID / 2,
    at = (i, j) => j * (GRID + 1) + i,
    list = [];
  for (let j = half; j < GRID; j++) list.push(at(GRID, j));
  for (let i = GRID; i > 0; i--) list.push(at(i, GRID));
  for (let j = GRID; j > 0; j--) list.push(at(0, j));
  for (let i = 0; i < GRID; i++) list.push(at(i, 0));
  for (let j = 0; j < half; j++) list.push(at(GRID, j));
  return list;
};

export const createCheese = kit => {
  const top = (GRID + 1) ** 2,
    edge = perimeter(),
    centre = top + edge.length,
    count = centre + 1,
    position = new Float32Array(count * 3),
    mark = new Float32Array(count * 4),
    index = [];
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) {
      const p = j * (GRID + 1) + i;
      index.push(p, p + GRID + 1, p + 1, p + 1, p + GRID + 1, p + GRID + 2);
    }
  edge.forEach((p, k) => {
    const next = edge[(k + 1) % edge.length],
      low = top + k,
      lowNext = top + ((k + 1) % edge.length);
    index.push(p, next, low, next, lowNext, low, low, lowNext, centre);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('mark', new THREE.BufferAttribute(mark, 4));
  geometry.setIndex(index);
  const uniforms = {
    uCheese: { value: new THREE.Color() },
    uRind: { value: new THREE.Color() },
    uHoleColour: { value: new THREE.Color() },
    uHoleWall: { value: new THREE.Color() },
    uCrystal: { value: new THREE.Color(0xfff9ee) },
    uHoles: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
    uCrystals: { value: 0 },
    uWall: { value: 0.5 },
  };
  const material = kit.marked(uniforms, PARS, 'diffuseColor.rgb = cheeseColour();', 'bun-cheese');
  const mesh = kit.outline(new THREE.Mesh(geometry, material));
  mesh.name = 'cheese';
  mesh.frustumCulled = false;
  kit.track(geometry);
  let shownId = null;

  const flat = (s, t, round, out) => {
    const dx = s * Math.sqrt(1 - (t * t) / 2),
      dz = t * Math.sqrt(1 - (s * s) / 2);
    out[0] = s + (dx * 1.16 - s) * round;
    out[1] = t + (dz * 1.16 - t) * round;
    return out;
  };

  const shape = ({ cheeseId, mm, radius, base, form }) => {
    const spec = CHEESE_LOOK[cheeseId],
      height = sliceHeight(mm),
      limp = Math.pow(1 - (mm - 1) / 7, 1.5),
      reach = radius * SLICE_REACH,
      plane = [0, 0];
    if (cheeseId !== shownId) {
      shownId = cheeseId;
      const tone = CHEESE_COLOURS[cheeseId];
      colour(tone, uniforms.uCheese.value);
      colour(shade(tone, spec.rind), uniforms.uRind.value);
      colour(shade(tone, 0.8), uniforms.uHoleColour.value);
      colour(shade(tone, 0.66), uniforms.uHoleWall.value);
      uniforms.uHoles.value.forEach((hole, i) => hole.set(...(spec.holes[i] ?? [0, 0, 0])));
      uniforms.uCrystals.value = spec.crystals;
    }
    uniforms.uWall.value = 0.25 + mm * 0.09;
    for (let j = 0; j <= GRID; j++)
      for (let i = 0; i <= GRID; i++) {
        const p = j * (GRID + 1) + i,
          s = (i / GRID) * 2 - 1,
          t = (j / GRID) * 2 - 1;
        flat(s, t, spec.round, plane);
        const rim = Math.max(Math.abs(s), Math.abs(t)) > 0.99,
          crumble = rim && spec.crumbly ? 1 + spec.crumbly * Math.sin(p * 2.7) : 1,
          x = plane[0] * reach * crumble,
          z = plane[1] * reach * crumble,
          out = Math.hypot(x, z),
          over = Math.max(0, out - radius * DROOP_FROM),
          level = form
            ? domeHeightAt(form, Math.min(out, radius * 0.98)) -
              Math.max(0, out - radius * 0.98) * 1.2
            : base - over * over * 14 * (0.15 + 0.85 * limp);
        position[p * 3] = x;
        position[p * 3 + 1] = level + height;
        position[p * 3 + 2] = z;
        mark[p * 4] = s;
        mark[p * 4 + 1] = t;
        mark[p * 4 + 3] = 0;
      }
    edge.forEach((p, k) => {
      const low = top + k;
      position[low * 3] = position[p * 3];
      position[low * 3 + 1] = position[p * 3 + 1] - height;
      position[low * 3 + 2] = position[p * 3 + 2];
      mark[low * 4] = mark[p * 4];
      mark[low * 4 + 1] = mark[p * 4 + 1];
      mark[low * 4 + 3] = 1;
    });
    const middle = (GRID + 1) * (GRID / 2) + GRID / 2;
    position[centre * 3] = position[middle * 3];
    position[centre * 3 + 1] = position[middle * 3 + 1] - height;
    position[centre * 3 + 2] = position[middle * 3 + 2];
    mark[centre * 4 + 3] = 1;
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.mark.needsUpdate = true;
    geometry.computeVertexNormals();
    return height;
  };

  return { mesh, shape };
};

export const createButter = kit => {
  const profile = [
    [0, 0],
    [0.97, 0],
    [0.93, 0.62],
    [0.78, 0.98],
    [0.45, 1.06],
    [0, 1],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const slabGeometry = new THREE.LatheGeometry(profile, 30);
  const spot = slabGeometry.attributes.position;
  for (let i = 0; i < spot.count; i++) {
    const x = spot.getX(i),
      z = spot.getZ(i),
      turn = Math.atan2(z, x),
      lump = 1 + 0.045 * Math.sin(turn * 5 + 0.6) + 0.03 * Math.sin(turn * 9);
    spot.setXYZ(
      i,
      x * lump,
      spot.getY(i) * (1 + 0.1 * Math.sin(x * 7) * Math.cos(z * 6)),
      z * lump,
    );
  }
  slabGeometry.computeVertexNormals();
  const slabNormal = slabGeometry.attributes.normal;
  for (let i = 0; i < spot.count; i++)
    if (Math.hypot(spot.getX(i), spot.getZ(i)) < 0.001)
      slabNormal.setXYZ(i, 0, spot.getY(i) > 0.5 ? 1 : -1, 0);
  const solid = kit.toon(BUTTER_COLOUR);
  const slab = kit.outline(new THREE.Mesh(slabGeometry, solid));
  slab.name = 'butter';
  const patGeometry = new THREE.SphereGeometry(1, 14, 8);
  const pat = kit.outline(new THREE.Mesh(patGeometry, solid));
  pat.name = 'butter-pat';
  const dripGeometry = new THREE.SphereGeometry(1, 10, 8);
  const drips = new THREE.InstancedMesh(dripGeometry, kit.toon(MELTED_COLOUR), 3);
  drips.name = 'butter-drips';
  drips.frustumCulled = false;
  kit.track(slabGeometry, patGeometry, dripGeometry);
  const paint = createButterPaint(kit);
  const group = new THREE.Group();
  group.add(slab, pat, drips, paint.mesh);
  const dummy = new THREE.Object3D();
  const frame = { y: 0, radius: 1, whole: false };
  group.userData.hand = { paint, frame };

  const shape = ({ butterId, amount, radius, base, form, soak = 0 }) => {
    const whole = Boolean(form);
    frame.y = base + paint.paintY;
    frame.radius = radius;
    frame.whole = whole;
    paint.soak = soak;
    if (paint.strokes && (whole || !paint.owns(butterId))) paint.clear();
    paint.mesh.visible = !whole && (paint.live || (paint.owns(butterId) && amount > 0.01));
    paint.mesh.position.y = base + paint.paintY;
    paint.mesh.scale.set(radius, 1, radius);
    slab.visible = butterId === 'tykt' && !whole && amount > 0.01;
    pat.visible = butterId === 'tykt' && whole && amount > 0.01;
    drips.visible = butterId === 'smeltet' && amount > 0.01;
    slab.position.y = base;
    slab.scale.set(radius * 0.9, SLAB_HEIGHT * amount, radius * 0.9);
    if (pat.visible) {
      pat.position.y = form.height - 0.01;
      pat.scale.set(0.2 * amount, 0.09 * amount, 0.16 * amount);
    }
    if (drips.visible) {
      [1.05, 1.9, 2.75].forEach((turn, i) => {
        const long = (0.09 + 0.05 * ((i * 7) % 3)) * amount * (1 - 0.7 * soak),
          reach = whole ? form.radius * 0.8 : radius * 1.0,
          top = whole ? domeHeightAt(form, reach) : base;
        dummy.position.set(Math.cos(turn) * reach, top - long * 0.7, Math.sin(turn) * reach);
        dummy.scale.set(0.06, long, 0.06);
        dummy.updateMatrix();
        drips.setMatrixAt(i, dummy.matrix);
      });
      drips.instanceMatrix.needsUpdate = true;
    }
    return butterId === 'tykt' && !whole ? SLAB_HEIGHT * amount : 0;
  };

  return { group, shape, owns: (butterId, whole) => !whole && paint.owns(butterId) };
};

export const scatterSpots = (count, seed, reach) => {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => {
    const turn = random() * Math.PI * 2,
      out = Math.sqrt(random()) * reach;
    return {
      x: Math.cos(turn) * out,
      z: Math.sin(turn) * out,
      spin: random() * 6,
      size: 0.7 + random() * 0.6,
    };
  });
};
