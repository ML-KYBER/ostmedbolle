import * as THREE from '../../../three/three.module.min.js';
import { colorTexture, createDrawing } from './textures.js';

const PALETTE = [
  [201, 132, 67],
  [217, 160, 102],
  [139, 90, 43],
  [243, 217, 164],
  [190, 98, 48],
  [224, 80, 29],
  [160, 82, 45],
  [217, 160, 102],
];

const paletteColor = index => PALETTE[((index % PALETTE.length) + PALETTE.length) % PALETTE.length];

const stormTwist = (longitude, latitude) => {
  const x = (longitude - 4.1) / 0.42;
  const y = (latitude - 0.63) / 0.045;
  const distance = x * x + y * y;
  if (distance >= 1) return 0;
  return (1 - distance) * 1.6 * Math.sin(Math.atan2(y, x) * 2 + distance * 5);
};

const bandAt = (longitude, latitude, phases) =>
  latitude * 11 +
  0.42 * Math.sin(longitude * 2 + phases[0] + latitude * 9) * Math.sin(latitude * 21 + phases[1]) +
  0.14 * Math.sin(longitude * 7 + latitude * 46 + phases[2]) +
  0.05 * Math.sin(longitude * 23 + latitude * 90 + phases[3]) +
  stormTwist(longitude, latitude);

const planetTexture = () => {
  const width = 768;
  const height = 384;
  const [canvas, ctx] = createDrawing(width, height);
  const image = ctx.createImageData(width, height);
  const pixels = image.data;
  const phases = Array.from({ length: 5 }, () => Math.random() * 6.283);
  for (let y = 0; y < height; y++) {
    const latitude = y / height;
    for (let x = 0; x < width; x++) {
      const longitude = (x / width) * 6.283;
      const band = bandAt(longitude, latitude, phases);
      const index = Math.floor(band);
      const fraction = band - index;
      const blend = fraction * fraction * (3 - 2 * fraction);
      const from = paletteColor(index);
      const to = paletteColor(index + 1);
      const grain = 1 + 0.05 * Math.sin(latitude * 260 + longitude * 3 + phases[4]);
      const offset = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++)
        pixels[offset + channel] = Math.min(
          255,
          (from[channel] + (to[channel] - from[channel]) * blend) * grain,
        );
      pixels[offset + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = colorTexture(canvas);
  texture.anisotropy = 4;
  return texture;
};

const GROUND_VERTEX = `varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const GROUND_FRAGMENT = `uniform sampler2D uMap;
uniform vec3 uLight;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 n = normalize(vN);
  vec3 c = texture2D(uMap, vUv).rgb;
  float d = dot(n, uLight);
  float l = smoothstep(-0.08, 0.7, d);
  float rim = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 3.0) * smoothstep(-0.3, 0.5, d);
  gl_FragColor = vec4(c * (0.012 + 1.05 * l) + vec3(1.0, 0.62, 0.35) * rim * 0.55, 1.0);
#include <colorspace_fragment>
}`;

const AIR_VERTEX = `varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const AIR_FRAGMENT = `uniform vec3 uLight;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 n = normalize(vN);
  float g = pow(clamp(-dot(n, normalize(vV)) / 0.42, 0.0, 1.0), 1.8);
  float l = smoothstep(-0.4, 0.6, dot(n, uLight));
  gl_FragColor = vec4(vec3(1.0, 0.6, 0.32) * g * l * 1.1, 1.0);
}`;

export const createPlanet = () => {
  const light = new THREE.Vector3(-0.8, 0.55, 0.25);
  const ground = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: { uMap: { value: planetTexture() }, uLight: { value: light } },
      vertexShader: GROUND_VERTEX,
      fragmentShader: GROUND_FRAGMENT,
    }),
  );
  const air = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: { uLight: { value: light } },
      vertexShader: AIR_VERTEX,
      fragmentShader: AIR_FRAGMENT,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const planet = new THREE.Group();
  planet.add(ground, air);
  ground.rotation.z = air.rotation.z = 0.32;
  return { planet, ground, light };
};
