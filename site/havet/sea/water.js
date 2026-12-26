import * as THREE from '../../assets/three/three.module.min.js';
import { SEA } from '../game/places.js';
import { PATCHES, RINGS, TRAIL, WATER_FRAGMENT, WATER_VERTEX } from './water-shader.js';
import { FLAT_EDGE, roller, setSwell, SHELTER, waves } from './waves.js';

const PALETTES = {
  day: {
    uTones: ['#2f86c4', '#4aa4dc', '#74c3ef', '#a8def8'],
    uShallow: '#8fe0dc',
    uFoam: '#fffdf6',
    uLine: '#1f6ba6',
    uInk: '#2b1d14',
    uGlow: '#fffdf6',
    uPaper: '#f4e8cb',
    uPrint: '#a98658',
    uDeep: '#174a78',
    uLampTone: '#000000',
    uSpark: 0,
  },
  night: {
    uTones: ['#141d44', '#1d2a5b', '#2a3c78', '#41589c'],
    uShallow: '#2f6d86',
    uFoam: '#b4c1f2',
    uLine: '#0d1535',
    uInk: '#0b0d22',
    uGlow: '#74f2df',
    uPaper: '#4d4a78',
    uPrint: '#8f8bc0',
    uDeep: '#080c22',
    uLampTone: '#ffdc8c',
    uSpark: 1,
  },
};
const COLOURS = ['uShallow', 'uFoam', 'uLine', 'uInk', 'uGlow', 'uPaper', 'uPrint', 'uDeep'];

const CELLS = 32;
const TEXELS = 512;

const noiseTexture = () => {
  const spots = new Float32Array(CELLS * CELLS);
  const data = new Uint8Array(TEXELS * TEXELS);
  const per = TEXELS / CELLS;
  let seed = 77123;
  for (let i = 0; i < spots.length; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    spots[i] = (seed >>> 8) / 0x7fffff;
  }
  const spot = (x, y) => spots[(y % CELLS) * CELLS + (x % CELLS)];
  for (let row = 0; row < TEXELS; row++)
    for (let column = 0; column < TEXELS; column++) {
      const x = (column + 0.5) / per;
      const y = (row + 0.5) / per;
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      const fx = (x - cx) ** 2 * (3 - 2 * (x - cx));
      const fy = (y - cy) ** 2 * (3 - 2 * (y - cy));
      data[row * TEXELS + column] =
        255 *
        ((spot(cx, cy) * (1 - fx) + spot(cx + 1, cy) * fx) * (1 - fy) +
          (spot(cx, cy + 1) * (1 - fx) + spot(cx + 1, cy + 1) * fx) * fy);
    }
  const texture = new THREE.DataTexture(
    data,
    TEXELS,
    TEXELS,
    THREE.RedFormat,
    THREE.UnsignedByteType,
    THREE.UVMapping,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
    THREE.LinearFilter,
    THREE.LinearMipmapLinearFilter,
  );
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
};

const discShape = (rings, spokes, reach) => {
  const position = [0, 0, 0];
  const index = [];
  const even = Math.floor(rings * 0.52);
  const step = 18 / even;
  const at = (ring, spoke) => 1 + ring * spokes + (spoke % spokes);
  for (let ring = 0; ring < rings; ring++) {
    const radius =
      ring < even
        ? step * (ring + 1)
        : 18 * Math.pow(reach / 18, (ring + 1 - even) / (rings - even));
    for (let spoke = 0; spoke < spokes; spoke++) {
      const angle = ((spoke + (ring % 2) / 2) / spokes) * Math.PI * 2;
      position.push(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
    }
  }
  for (let spoke = 0; spoke < spokes; spoke++) index.push(0, at(0, spoke), at(0, spoke + 1));
  for (let ring = 0; ring + 1 < rings; ring++)
    for (let spoke = 0; spoke < spokes; spoke++)
      index.push(
        at(ring, spoke),
        at(ring + 1, spoke),
        at(ring + 1, spoke + 1),
        at(ring, spoke),
        at(ring + 1, spoke + 1),
        at(ring, spoke + 1),
      );
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setIndex(index);
  return shape;
};

export const createWater = ({ shore, light = false }) => {
  const vectors = (count, make) => Array.from({ length: count }, make);
  const away = () => new THREE.Vector4(9999, 9999, 1, 0);
  const uniforms = {
    uTime: { value: 0 },
    uCentre: { value: new THREE.Vector2() },
    uWave: { value: waves.map(({ x, z, k, height }) => new THREE.Vector4(x, z, k, height)) },
    uSwing: { value: waves.map(({ speed, pinch }) => new THREE.Vector2(speed, pinch)) },
    uShore: { value: shore.texture },
    uShoreBox: { value: shore.box },
    uSea: { value: new THREE.Vector4(SEA.west, SEA.east, SEA.north, SEA.south) },
    uShelter: { value: new THREE.Vector2(SHELTER.near, SHELTER.reach) },
    uFlat: { value: FLAT_EDGE },
    uNoise: { value: noiseTexture() },
    uTones: { value: vectors(4, () => new THREE.Color()) },
    uHaze: { value: new THREE.Color() },
    uLampTone: { value: new THREE.Color() },
    uSpark: { value: 0 },
    uSunSide: { value: new THREE.Vector2(0.45, -0.9) },
    uFog: { value: new THREE.Vector2(110, 460) },
    uRing: { value: vectors(RINGS, away) },
    uTrail: { value: vectors(TRAIL, () => new THREE.Vector4(9999, 9999, 0, 0)) },
    uPatch: { value: vectors(PATCHES, away) },
    uLamp: { value: new THREE.Vector4(0, 0, 6, 0) },
    uBeam: { value: new THREE.Vector4(0, 0, 0, -1) },
    uBeamOn: { value: 0 },
    uHush: { value: new THREE.Vector4(0, 0, 10, 0) },
    uGrey: { value: 0 },
    uRoll: { value: new THREE.Vector4(0, 0, 0, 1) },
    uRollSize: { value: new THREE.Vector3(0, roller.width, roller.long) },
    ...Object.fromEntries(COLOURS.map(name => [name, { value: new THREE.Color() }])),
  };
  const mesh = new THREE.Mesh(
    discShape(light ? 84 : 112, light ? 104 : 144, 640),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
    }),
  );
  mesh.frustumCulled = false;

  let swell = 1;
  const applySwell = share => {
    swell = share;
    setSwell(share);
    waves.forEach((wave, i) => {
      uniforms.uWave.value[i].w = wave.height;
      uniforms.uSwing.value[i].y = wave.pinch;
    });
  };

  return {
    mesh,
    uniforms,
    get swell() {
      return swell;
    },
    setSwell: applySwell,
    setNight(on) {
      const palette = PALETTES[on ? 'night' : 'day'];
      palette.uTones.forEach((tone, i) => uniforms.uTones.value[i].set(tone));
      for (const name of [...COLOURS, 'uLampTone']) uniforms[name].value.set(palette[name]);
      uniforms.uSpark.value = palette.uSpark;
    },
    update(time, x, z) {
      uniforms.uTime.value = time;
      uniforms.uCentre.value.set(x, z);
      uniforms.uRoll.value.set(roller.x, roller.z, roller.dx, roller.dz);
      uniforms.uRollSize.value.set(roller.height, roller.width, roller.long);
    },
  };
};

const RING_LIFE = 1.5;

export const createRings = water => {
  const slots = water.uniforms.uRing.value;
  const live = slots.map(() => null);
  let next = 0;
  return {
    add(x, z, { size = 1.6, start = 0.3, strength = 1, life = RING_LIFE, single = false } = {}) {
      live[next] = { x, z, size, start, strength, life, single, age: 0 };
      next = (next + 1) % slots.length;
    },
    update(dt) {
      live.forEach((ring, i) => {
        if (!ring) return;
        ring.age += dt;
        const share = ring.age / ring.life;
        if (share >= 1) {
          live[i] = null;
          slots[i].w = 0;
          return;
        }
        slots[i].set(
          ring.x,
          ring.z,
          ring.start + (ring.size - ring.start) * (1 - (1 - share) ** 2),
          ring.strength * (1 - share) * (ring.single ? -1 : 1),
        );
      });
    },
  };
};

const TRAIL_STEP = 1.7;
const JUMPED = 6;

export const createTrail = water => {
  const slots = water.uniforms.uTrail.value;
  const path = [];
  return {
    update(dt, { x, z, heading, pace, half = 1.5 }) {
      const sin = -Math.sin(heading);
      const cos = -Math.cos(heading);
      const stern = { x: x - sin * 0.9, z: z - cos * 0.9 };
      const old = path[0];
      const moved = old ? Math.hypot(old.x - stern.x, old.z - stern.z) : 0;
      if (moved > JUMPED) path.length = 0;
      const last = path[0];
      for (const point of path) point.pace = Math.max(0, point.pace - dt * 0.16);
      if (!last || Math.hypot(last.x - stern.x, last.z - stern.z) >= TRAIL_STEP) {
        path.unshift({ ...stern, pace });
        if (path.length > slots.length - 2) path.length = slots.length - 2;
      }
      slots[0].set(x + sin * half, z + cos * half, -half, pace);
      slots[1].set(stern.x, stern.z, 0.9, pace);
      let along = 0.9;
      let from = stern;
      for (let i = 2; i < slots.length; i++) {
        const point = path[i - 2];
        if (point) {
          along += Math.hypot(point.x - from.x, point.z - from.z);
          slots[i].set(point.x, point.z, along, point.pace);
          from = point;
        } else slots[i].set(from.x, from.z, along, 0);
      }
    },
  };
};
