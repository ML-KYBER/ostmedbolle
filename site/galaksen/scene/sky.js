import * as THREE from '../../assets/three/three.module.min.js';
import { seededRandom } from '../../assets/js/core/random.js';
import { glowTexture, skyTexture } from './textures.js';

const WARM = [1, 0.86, 0.7];
const COLD = [0.76, 0.86, 1];
const WHITE = [1, 1, 1];

const tintOf = roll => {
  if (roll < 0.14) return WARM;
  return roll < 0.34 ? COLD : WHITE;
};

export const createSky = () => {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(600, 48, 24),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, depthWrite: false }),
  );
  sky.renderOrder = -2;
  return sky;
};

const starAttributes = count => {
  const random = seededRandom(5);
  const position = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const seed = new Float32Array(count);
  const tint = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const height = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - height * height);
    const roll = random();
    position.set([Math.cos(angle) * ring * 420, height * 420, Math.sin(angle) * ring * 420], i * 3);
    size[i] = 1.3 + Math.pow(random(), 6) * 3.8;
    seed[i] = random() * 100;
    tint.set(tintOf(roll), i * 3);
  }
  return { position, size, seed, tint };
};

export const createStars = count => {
  const { position, size, seed, tint } = starAttributes(count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
    vertexShader:
      'attribute float size;attribute float seed;attribute vec3 tint;uniform float uTime;uniform float uPx;varying vec3 vT;varying float vA;' +
      'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);vA=0.62+0.38*sin(uTime*(0.5+fract(seed)*1.6)+seed);vT=tint;gl_PointSize=size*uPx;}',
    fragmentShader:
      'varying vec3 vT;varying float vA;void main(){float r=length(gl_PointCoord-0.5);float a=smoothstep(0.5,0.0,r);gl_FragColor=vec4(vT,a*a*vA);}',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(geometry, material);
  stars.frustumCulled = false;
  stars.renderOrder = -1;
  return stars;
};

const createGlow = (map, color, opacity, scale) => {
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map,
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glow.scale.setScalar(scale);
  return glow;
};

export const createSun = () => {
  const map = glowTexture();
  const sun = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(1, 40, 20),
    new THREE.MeshBasicMaterial({ color: 0xffc95c }),
  );
  sun.add(createGlow(map, 0xff8a3c, 0.55, 10), createGlow(map, 0xffffff, 1, 5.5), core);
  sun.scale.setScalar(3.6);
  return sun;
};

export const createRing = radius => {
  const points = Array.from({ length: 193 }, (_, i) => {
    const angle = (i / 192) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
  });
  return new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0xf9f3e8, transparent: true, opacity: 0.2 }),
  );
};
