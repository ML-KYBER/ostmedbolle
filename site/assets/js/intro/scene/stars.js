import * as THREE from '../../../three/three.module.min.js';
import { smooth } from './measures.js';

const WARM = [1, 0.86, 0.7];
const COLD = [0.76, 0.86, 1];
const WHITE = [1, 1, 1];

const tintOf = roll => {
  if (roll < 0.14) return WARM;
  return roll < 0.34 ? COLD : WHITE;
};

const STAR_VERTEX = `attribute float size;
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

const STAR_FRAGMENT = `uniform float uFade;
varying vec3 vT;
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r);
  gl_FragColor = vec4(vT, a * a * vA * uFade);
}`;

const createStars = count => {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const tints = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const height = Math.random() * 2 - 1;
    const angle = Math.random() * Math.PI * 2;
    const radius = 150 + Math.random() * 60;
    const ringScale = Math.sqrt(1 - height * height);
    const tintRoll = Math.random();
    positions.set(
      [Math.cos(angle) * ringScale * radius, height * radius, Math.sin(angle) * ringScale * radius],
      i * 3,
    );
    sizes[i] = 1.3 + Math.pow(Math.random(), 6) * 3.8;
    seeds[i] = Math.random() * 100;
    tints.set(tintOf(tintRoll), i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tints, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uFade: { value: 0 } },
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geometry, material);
};

const createDust = count => {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++)
    positions.set(
      [(Math.random() * 2 - 1) * 14, (Math.random() * 2 - 1) * 9, -18 + Math.random() * 25],
      i * 3,
    );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: 0xbcd0ff,
      size: 0.05,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  );
};

export const createStardust = () => {
  const stars = createStars(2400);
  const dust = createDust(420);
  const { uTime, uPx, uFade } = stars.material.uniforms;
  return {
    parts: [stars, dust],
    setPixelRatio: ratio => {
      uPx.value = ratio;
    },
    turn: ({ seconds, delta, drift }) => {
      uTime.value = drift;
      uFade.value = smooth(seconds / 1.8);
      dust.material.opacity = 0.45 * smooth(seconds / 2);
      dust.rotation.y += delta * 0.012;
      dust.rotation.x += delta * 0.005;
    },
  };
};
