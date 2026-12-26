import * as THREE from '../../three/three.module.min.js';
import { makeCanvas } from './pictures.js';
import { textureOf } from './textures.js';

const WARM = [1, 0.86, 0.7];
const COLD = [0.76, 0.86, 1];
const WHITE = [1, 1, 1];

const VERTEX = `attribute float size;
attribute float seed;
attribute vec3 tint;
uniform float uTime;
uniform float uPx;
varying vec3 vT;
varying float vA;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vA = 0.62 + 0.38 * sin(uTime * (0.5 + fract(seed) * 1.6) + seed);
  vT = tint;
  gl_PointSize = size * uPx;
}`;

const FRAGMENT = `uniform float uFade;
varying vec3 vT;
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r);
  gl_FragColor = vec4(vT, a * a * vA * uFade);
}`;

const tintOf = roll => {
  if (roll < 0.14) return WARM;
  return roll < 0.34 ? COLD : WHITE;
};

const scatter = (count, distance, random) => {
  const position = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const seed = new Float32Array(count);
  const tint = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const height = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const away = distance();
    const ring = Math.sqrt(1 - height * height);
    const roll = random();
    position.set(
      [Math.cos(angle) * ring * away, height * away, Math.sin(angle) * ring * away],
      i * 3,
    );
    size[i] = 1.3 + Math.pow(random(), 6) * 3.8;
    seed[i] = random() * 100;
    tint.set(tintOf(roll), i * 3);
  }
  return { position, size, seed, tint };
};

/**
 * Stars all the way round, each with a size, a tint and a twinkle of its own. The caller turns the uniforms
 * `uTime` and `uFade`, and sets `uPx` to the pixel ratio.
 */
export const createStars = ({ count, distance, random = Math.random }) => {
  const { position, size, seed, tint } = scatter(count, distance, random);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uFade: { value: 1 } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geometry, material);
};

const glowTexture = () => {
  const [canvas, ctx] = makeCanvas(256, 256);
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255,246,214,1)');
  gradient.addColorStop(0.16, 'rgba(255,214,120,.95)');
  gradient.addColorStop(0.42, 'rgba(255,140,50,.42)');
  gradient.addColorStop(1, 'rgba(255,99,44,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  return textureOf(canvas);
};

const createGlow = options =>
  new THREE.Sprite(
    new THREE.SpriteMaterial({
      ...options,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );

/** A sun of radius 1 and the light around it. */
export const createSunParts = () => {
  const map = glowTexture();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(1, 40, 20),
    new THREE.MeshBasicMaterial({ color: 0xffc95c }),
  );
  const halo = createGlow({ map });
  const corona = createGlow({ map, color: 0xff8a3c, opacity: 0.55 });
  halo.scale.setScalar(5.5);
  const sun = new THREE.Group();
  sun.add(corona, halo, core);
  return { sun, core, halo, corona };
};
