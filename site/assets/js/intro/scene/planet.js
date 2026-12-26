import * as THREE from '../../../three/three.module.min.js';
import { planetTexture, weatherFrom } from '../../core/textures.js';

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
const STORM_AT = 4.1;

const surface = () =>
  planetTexture({
    width: 768,
    height: 384,
    palette: PALETTE,
    weather: weatherFrom(Math.random, STORM_AT),
    grain: [0.05, 260],
  });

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
      uniforms: { uMap: { value: surface() }, uLight: { value: light } },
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
