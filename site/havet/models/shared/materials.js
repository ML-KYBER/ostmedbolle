import * as THREE from '../../../assets/three/three.module.min.js';
import { gradientMap } from '../../../taarnet/scene/toon-kit.js';

export { THREE };

export const INK = '#2b1d14';
const NIGHT_TINT = '#7f86bd';
const CARD_NIGHT = '#aab0dc';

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

export const glows = new Set();
export const cards = new Set();
let night = false;

export const isNight = () => night;

export const tintCard = ({ material, userData }) =>
  material.color.set(night ? (userData.night ?? CARD_NIGHT) : '#ffffff');

export const setNight = on => {
  night = on;
  materials.lit.color.set(on ? NIGHT_TINT : '#ffffff');
  for (const glow of glows) glow.visible = on && glow.userData.wanted !== false;
  for (const card of cards) tintCard(card);
};

export const setInkSize = (width, height) => inkUniforms.uViewport.value.set(width, height);
