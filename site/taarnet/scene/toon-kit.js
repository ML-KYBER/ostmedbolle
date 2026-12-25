import * as THREE from '../../assets/three/three.module.min.js';
import { INK, linearOf } from './tones.js';

export const GRADIENT_STEPS = [0, 0, 0.47, 1];
export const LIGHT_DIRECTION = [-0.5, 0.75, 0.6];
export const SHADE_LEVEL = 0.62;
export const SHADE_TINT = { sky: [1, 0.95, 0.88], ground: [1, 0.9, 0.8] };
export const NIGHT_TINT = { sky: [0.86, 0.9, 1], ground: [0.8, 0.82, 1] };
export const LINE_PIXELS = 2;

export const BRIGHT_STEPS = [0.6, 0.6, 0.8, 1];

const gradients = new Map();

export const gradientMap = (steps = GRADIENT_STEPS) => {
  const key = steps.join(' ');
  if (gradients.has(key)) return gradients.get(key);
  const data = new Uint8Array(steps.map(step => Math.round(step * 255))),
    texture = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  gradients.set(key, texture);
  return texture;
};

export const toonMaterial = ({ steps, ...options } = {}) =>
  new THREE.MeshToonMaterial({ gradientMap: gradientMap(steps), ...options });

export const flatMaterial = options =>
  new THREE.MeshBasicMaterial({ vertexColors: true, ...options });

export const addLights = scene => {
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI),
    fill = new THREE.HemisphereLight(0xffffff, 0xffffff, Math.PI);
  sun.position.set(...LIGHT_DIRECTION);
  scene.add(sun, fill);
  const setNight = night => {
    const tint = night ? NIGHT_TINT : SHADE_TINT,
      level = night ? SHADE_LEVEL - 0.1 : SHADE_LEVEL,
      sky = tint.sky.map(value => value * level),
      ground = tint.ground.map(value => value * level);
    fill.color.setRGB(...sky);
    fill.groundColor.setRGB(...ground);
    sun.color.setRGB(...sky.map((value, i) => 1 - (value + ground[i]) / 2));
  };
  setNight(false);
  return { sun, fill, setNight };
};

const HULL_VERTEX = `
uniform vec2 uViewport;
uniform float uPixels;
#include <common>
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #ifdef FLIP_SIDED
    transformedNormal = -transformedNormal;
  #endif
  vec4 tip = projectionMatrix * vec4(mvPosition.xyz + normalize(transformedNormal) * 0.05, 1.0);
  vec2 lean = (tip.xy / tip.w - gl_Position.xy / gl_Position.w) * uViewport;
  float reach = length(lean);
  if (reach > 0.00001) gl_Position.xy += (lean / reach) * (2.0 * uPixels / uViewport) * gl_Position.w;
}`;

const HULL_FRAGMENT = `
uniform vec3 uColour;
void main() {
  gl_FragColor = vec4(uColour, 1.0);
  #include <colorspace_fragment>
}`;

const inkViewport = new THREE.Vector2(1, 1);
const inkColour = new THREE.Color(...linearOf(INK));

export const inkMaterial = (pixels = LINE_PIXELS) =>
  new THREE.ShaderMaterial({
    uniforms: {
      uViewport: { value: inkViewport },
      uPixels: { value: pixels },
      uColour: { value: inkColour },
    },
    vertexShader: HULL_VERTEX,
    fragmentShader: HULL_FRAGMENT,
    side: THREE.BackSide,
  });

export const setInkViewport = (width, height) => inkViewport.set(width, height);
