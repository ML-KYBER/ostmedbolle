import * as THREE from '../../assets/three/three.module.min.js';
import { CHEESE_COLOURS, shade } from './colours.js';
import { domeHeightAt } from './shape.js';
import { colour } from '../stage/toon-kit.js';

const GRID = 16;
const SLICE_REACH = 0.76;
const DROOP_FROM = 0.9;

export const sliceHeight = mm => 0.008 + mm * 0.0235;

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
  const half = GRID / 2;
  const at = (i, j) => j * (GRID + 1) + i;
  const list = [];
  for (let j = half; j < GRID; j++) list.push(at(GRID, j));
  for (let i = GRID; i > 0; i--) list.push(at(i, GRID));
  for (let j = GRID; j > 0; j--) list.push(at(0, j));
  for (let i = 0; i < GRID; i++) list.push(at(i, 0));
  for (let j = 0; j < half; j++) list.push(at(GRID, j));
  return list;
};

const buildIndex = (edge, top, centre) => {
  const index = [];
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) {
      const p = j * (GRID + 1) + i;
      index.push(p, p + GRID + 1, p + 1, p + 1, p + GRID + 1, p + GRID + 2);
    }
  edge.forEach((p, k) => {
    const next = edge[(k + 1) % edge.length];
    const low = top + k;
    const lowNext = top + ((k + 1) % edge.length);
    index.push(p, next, low, next, lowNext, low, low, lowNext, centre);
  });
  return index;
};

const createUniforms = () => ({
  uCheese: { value: new THREE.Color() },
  uRind: { value: new THREE.Color() },
  uHoleColour: { value: new THREE.Color() },
  uHoleWall: { value: new THREE.Color() },
  uCrystal: { value: new THREE.Color(0xfff9ee) },
  uHoles: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
  uCrystals: { value: 0 },
  uWall: { value: 0.5 },
});

const colourCheese = (uniforms, cheeseId) => {
  const look = CHEESE_LOOK[cheeseId];
  const tone = CHEESE_COLOURS[cheeseId];
  colour(tone, uniforms.uCheese.value);
  colour(shade(tone, look.rind), uniforms.uRind.value);
  colour(shade(tone, 0.8), uniforms.uHoleColour.value);
  colour(shade(tone, 0.66), uniforms.uHoleWall.value);
  uniforms.uHoles.value.forEach((hole, i) => hole.set(...(look.holes[i] ?? [0, 0, 0])));
  uniforms.uCrystals.value = look.crystals;
};

const roundCorners = (s, t, round, out) => {
  const x = s * Math.sqrt(1 - (t * t) / 2) * 1.16;
  const z = t * Math.sqrt(1 - (s * s) / 2) * 1.16;
  out[0] = s + (x - s) * round;
  out[1] = t + (z - t) * round;
};

export const createCheese = kit => {
  const top = (GRID + 1) ** 2;
  const edge = perimeter();
  const centre = top + edge.length;
  const middle = (GRID + 1) * (GRID / 2) + GRID / 2;
  const position = new Float32Array((centre + 1) * 3);
  const mark = new Float32Array((centre + 1) * 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('mark', new THREE.BufferAttribute(mark, 4));
  geometry.setIndex(buildIndex(edge, top, centre));
  const uniforms = createUniforms();
  const material = kit.marked(uniforms, PARS, 'diffuseColor.rgb = cheeseColour();', 'bun-cheese');
  const mesh = kit.outline(new THREE.Mesh(geometry, material));
  mesh.name = 'cheese';
  mesh.frustumCulled = false;
  kit.track(geometry);
  const plane = [0, 0];
  let shownId = null;

  const shapeTop = ({ cheeseId, mm, radius, base, form }, height) => {
    const { round, crumbly } = CHEESE_LOOK[cheeseId];
    const limp = Math.pow(1 - (mm - 1) / 7, 1.5);
    const reach = radius * SLICE_REACH;
    const onDome = out =>
      domeHeightAt(form, Math.min(out, radius * 0.98)) - Math.max(0, out - radius * 0.98) * 1.2;
    const onFace = out => {
      const over = Math.max(0, out - radius * DROOP_FROM);
      return base - over * over * 14 * (0.15 + 0.85 * limp);
    };
    for (let p = 0; p < top; p++) {
      const s = ((p % (GRID + 1)) / GRID) * 2 - 1;
      const t = (Math.floor(p / (GRID + 1)) / GRID) * 2 - 1;
      roundCorners(s, t, round, plane);
      const isRim = Math.max(Math.abs(s), Math.abs(t)) > 0.99;
      const crumble = isRim && crumbly ? 1 + crumbly * Math.sin(p * 2.7) : 1;
      const x = plane[0] * reach * crumble;
      const z = plane[1] * reach * crumble;
      const out = Math.hypot(x, z);
      position[p * 3] = x;
      position[p * 3 + 1] = (form ? onDome(out) : onFace(out)) + height;
      position[p * 3 + 2] = z;
      mark[p * 4] = s;
      mark[p * 4 + 1] = t;
      mark[p * 4 + 3] = 0;
    }
  };

  const lower = (to, from, height) => {
    position[to * 3] = position[from * 3];
    position[to * 3 + 1] = position[from * 3 + 1] - height;
    position[to * 3 + 2] = position[from * 3 + 2];
    mark[to * 4 + 3] = 1;
  };

  const shapeUnderside = height => {
    edge.forEach((p, k) => {
      lower(top + k, p, height);
      mark[(top + k) * 4] = mark[p * 4];
      mark[(top + k) * 4 + 1] = mark[p * 4 + 1];
    });
    lower(centre, middle, height);
  };

  const shape = slice => {
    if (slice.cheeseId !== shownId) {
      shownId = slice.cheeseId;
      colourCheese(uniforms, shownId);
    }
    uniforms.uWall.value = 0.25 + slice.mm * 0.09;
    const height = sliceHeight(slice.mm);
    shapeTop(slice, height);
    shapeUnderside(height);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.mark.needsUpdate = true;
    geometry.computeVertexNormals();
  };

  return { mesh, shape };
};
