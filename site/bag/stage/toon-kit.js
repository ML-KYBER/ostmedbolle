import * as THREE from '../../assets/three/three.module.min.js';

export const INK = 0x2b1d14;
export const BANDS = [0.5, 0.5, 0.8, 1];
export const LIGHT = {
  direction: [-0.55, 0.8, 0.62],
  key: 0.64,
  fill: 0.36,
  sky: 0xfff3dc,
  ground: 0xffc9a0,
};
export const SHADOW = { opacity: 0.2, right: 0.14, down: 0.12 };

const HULL_VERTEX = `
uniform float thickness;
void main() {
  #ifdef USE_INSTANCING
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  #else
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normal);
  #endif
  mv.xyz += n * thickness;
  gl_Position = projectionMatrix * mv;
}`;
const HULL_FRAGMENT = `
uniform vec3 ink;
void main() {
  gl_FragColor = vec4(ink, 1.0);
}`;

const MARK_COMMON = `
varying vec4 vMark;
float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float edge(float at, float x) {
  float w = fwidth(x) * 0.75 + 0.00001;
  return smoothstep(at - w, at + w, x);
}
float dots(vec2 p, float scale, float size, float share) {
  vec2 g = p * scale, cell = floor(g), f = fract(g) - 0.5;
  vec2 offset = vec2(hash(vec3(cell, 1.0)), hash(vec3(cell, 2.0))) - 0.5;
  float radius = size * (0.55 + 0.9 * hash(vec3(cell, 3.0)));
  float keep = step(1.0 - share, hash(vec3(cell, 4.0)));
  return keep * (1.0 - edge(radius, length(f - offset * 0.5)));
}`;

export const LAYERS = { prop: -3, body: 0, butter: 1, cheese: 2, topping: 3, puff: 4, top: 5 };
const SHADOW_ORDER = -1;

export const colour = (rgb, target = new THREE.Color()) =>
  target.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);

export const createKit = () => {
  const data = new Uint8Array(BANDS.map(value => Math.round(value * 255)));
  const gradientMap = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;
  const thickness = { value: 0.03 };
  const hullMaterial = new THREE.ShaderMaterial({
    uniforms: { thickness, ink: { value: new THREE.Vector3(43 / 255, 29 / 255, 20 / 255) } },
    vertexShader: HULL_VERTEX,
    fragmentShader: HULL_FRAGMENT,
    side: THREE.BackSide,
  });
  const shadowMaterial = new THREE.MeshBasicMaterial({
    color: INK,
    opacity: SHADOW.opacity,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const disc = new THREE.CircleGeometry(1, 32);
  disc.rotateX(-Math.PI / 2);
  const hulls = [];
  const owned = [];
  let lineOn = true;

  const own = item => {
    owned.push(item);
    item.addEventListener?.('dispose', () => {
      const at = owned.indexOf(item);
      if (at >= 0) owned.splice(at, 1);
    });
    return item;
  };
  [gradientMap, hullMaterial, shadowMaterial, disc].forEach(own);

  const toon = (rgb, options = {}) => {
    const material = new THREE.MeshToonMaterial({ gradientMap, ...options });
    if (rgb) colour(rgb, material.color);
    return own(material);
  };

  const marked = (uniforms, pars, body, key) => {
    const material = toon(null);
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec4 mark;\nvarying vec4 vMark;',
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMark = mark;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <lights_toon_pars_fragment>',
          `#include <lights_toon_pars_fragment>\n${MARK_COMMON}\n${pars}`,
        )
        .replace('#include <color_fragment>', `#include <color_fragment>\n${body}`);
    };
    material.customProgramCacheKey = () => key;
    return material;
  };

  const outline = mesh => {
    const hull = mesh.isInstancedMesh
      ? new THREE.InstancedMesh(mesh.geometry, hullMaterial, mesh.count)
      : new THREE.Mesh(mesh.geometry, hullMaterial);
    if (mesh.isInstancedMesh) hull.instanceMatrix = mesh.instanceMatrix;
    hull.frustumCulled = false;
    hull.visible = lineOn;
    hull.userData.hull = true;
    mesh.add(hull);
    hulls.push(hull);
    return mesh;
  };

  const gates = new Map();
  const gate = level => {
    if (!gates.has(level)) {
      let stamp = -1;
      gates.set(level, renderer => {
        if (stamp === renderer.info.render.frame) return;
        stamp = renderer.info.render.frame;
        renderer.state.buffers.depth.setMask(true);
        renderer.clearDepth();
      });
    }
    return gates.get(level);
  };
  const layer = (object, level) => {
    object.traverse(item => {
      if (!item.isMesh) return;
      item.renderOrder = level * 2 + (item.userData.hull ? 0 : 1);
      if (level >= 0) item.onBeforeRender = gate(level);
    });
    return object;
  };

  const shadow = (radius, depth = radius) => {
    const mesh = new THREE.Mesh(disc, shadowMaterial);
    mesh.scale.set(radius, 1, depth);
    mesh.position.set(radius * SHADOW.right, 0.004, depth * SHADOW.down);
    mesh.renderOrder = SHADOW_ORDER;
    mesh.name = 'shadow';
    return mesh;
  };

  const lights = () => {
    const group = new THREE.Group();
    const key = new THREE.DirectionalLight(0xffffff, LIGHT.key * Math.PI);
    key.position.set(...LIGHT.direction).multiplyScalar(20);
    group.add(key, new THREE.HemisphereLight(LIGHT.sky, LIGHT.ground, LIGHT.fill * Math.PI));
    return group;
  };

  return {
    toon,
    marked,
    outline,
    layer,
    shadow,
    lights,
    thickness,
    track: (...items) => items.forEach(own),
    line: on => {
      lineOn = on;
      for (const hull of hulls) hull.visible = on;
    },
    get lineOn() {
      return lineOn;
    },
    dispose: () => {
      for (const item of [...owned]) item.dispose();
    },
  };
};
