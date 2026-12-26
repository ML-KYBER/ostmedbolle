import * as THREE from '../../../three/three.module.min.js';
import { easeOut } from '../../core/easing.js';

export const RIPPLE_MS = 1100;

const VERTEX = `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAGMENT = `uniform sampler2D tScene;
uniform float uAsp;
uniform vec4 uW[4];
uniform vec2 uX[4];
varying vec2 vUv;
void main() {
  vec2 off = vec2(0.0);
  float glow = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 w = uW[i];
    if (w.w <= 0.0 && uX[i].y <= 0.0) continue;
    vec2 d = (vUv - w.xy) * vec2(uAsp, 1.0);
    float l = length(d), x = (l - w.z) / uX[i].x;
    off += (l > 0.0001 ? d / l : vec2(0.0)) * x * exp(-x * x) * w.w * uX[i].x * 0.7;
    glow += exp(-x * x * 4.0) * w.w * 0.1 + exp(-l * l / 0.0016) * uX[i].y;
  }
  off /= vec2(uAsp, 1.0);
  vec3 c = vec3(texture2D(tScene, vUv - off * 1.35).r, texture2D(tScene, vUv - off).g, texture2D(tScene, vUv - off * 0.65).b);
  gl_FragColor = vec4(c + vec3(1.0, 0.8, 0.55) * glow, 1.0);
}`;

export const createRipples = () => {
  const waves = Array.from({ length: 4 }, () => ({ at: -1, x: 0, y: 0, radius: 0, strength: 0 }));
  const shapes = waves.map(() => new THREE.Vector4());
  const glows = waves.map(() => new THREE.Vector2());
  const uniforms = {
    tScene: { value: null },
    uAsp: { value: 1 },
    uW: { value: shapes },
    uX: { value: glows },
  };
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const corner = new THREE.Vector2();
  const size = new THREE.Vector2();
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
    }),
  );
  screen.frustumCulled = false;
  let next = 0;
  let picture = null;

  const updateWave = (wave, i, now) => {
    const progress = wave.at < 0 ? 1 : (now - wave.at) / RIPPLE_MS;
    if (progress >= 1) wave.at = -1;
    const isOn = wave.at >= 0 && progress >= 0;
    shapes[i].set(
      wave.x,
      wave.y,
      wave.radius * easeOut(Math.max(progress, 0)),
      isOn ? wave.strength * Math.min(1, progress * 8) * (1 - progress) ** 1.5 : 0,
    );
    glows[i].set(
      0.02 + wave.radius * 0.15,
      isOn ? wave.strength * 0.8 * Math.max(0, 1 - progress * 6) ** 2 : 0,
    );
    return isOn;
  };

  return {
    add: wave => {
      Object.assign(waves[next], wave);
      next = (next + 1) % waves.length;
    },
    update: now => {
      let isLive = false;
      for (let i = 0; i < waves.length; i++) isLive = updateWave(waves[i], i, now) || isLive;
      return isLive;
    },
    draw: renderer => {
      renderer.copyFramebufferToTexture(corner, picture);
      renderer.render(screen, camera);
    },
    resize: (renderer, aspect) => {
      renderer.getDrawingBufferSize(size);
      if (picture) picture.dispose();
      picture = new THREE.FramebufferTexture(size.x, size.y);
      picture.minFilter = picture.magFilter = THREE.LinearFilter;
      uniforms.tScene.value = picture;
      uniforms.uAsp.value = aspect;
    },
    reset: () => {
      for (const wave of waves) wave.at = -1;
    },
  };
};
