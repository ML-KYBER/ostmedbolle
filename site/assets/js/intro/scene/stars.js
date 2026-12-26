import { clamp } from '../../core/numbers.js';
import { smooth } from '../../core/easing.js';
import * as THREE from '../../../three/three.module.min.js';
import { createStars } from '../../core/stars.js';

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
  const stars = createStars({ count: 2400, distance: () => 150 + Math.random() * 60 });
  const dust = createDust(420);
  const { uTime, uPx, uFade } = stars.material.uniforms;
  uFade.value = 0;
  return {
    parts: [stars, dust],
    setPixelRatio: ratio => {
      uPx.value = ratio;
    },
    turn: ({ seconds, delta, drift }) => {
      uTime.value = drift;
      uFade.value = smooth(clamp(seconds / 1.8));
      dust.material.opacity = 0.45 * smooth(clamp(seconds / 2));
      dust.rotation.y += delta * 0.012;
      dust.rotation.x += delta * 0.005;
    },
  };
};
