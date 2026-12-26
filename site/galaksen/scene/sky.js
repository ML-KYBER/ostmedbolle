import * as THREE from '../../assets/three/three.module.min.js';
import { seededRandom } from '../../assets/js/core/random.js';
import { createStars, createSunParts } from '../../assets/js/core/stars.js';
import { skyTexture } from './textures.js';

const STARS_AWAY = 420;

export const createSky = () => {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(600, 48, 24),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, depthWrite: false }),
  );
  sky.renderOrder = -2;
  return sky;
};

export const createStarSky = count => {
  const stars = createStars({ count, distance: () => STARS_AWAY, random: seededRandom(5) });
  stars.frustumCulled = false;
  stars.renderOrder = -1;
  return stars;
};

export const createSun = () => {
  const { sun, corona } = createSunParts();
  corona.scale.setScalar(10);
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
