import * as THREE from '../../../three/three.module.min.js';
import { createSunParts } from '../../core/stars.js';
import { CAMERA_DISTANCE, TAN_HALF_VIEW } from './measures.js';

const SUN_DISTANCE = 70;
const YELLOW = new THREE.Color(0xffc95c);
const WHITE = new THREE.Color(0xffffff);

export const createSun = () => {
  const { sun, core, halo, corona } = createSunParts();
  const light = new THREE.DirectionalLight(0xffa860, 1.6);
  const { position } = sun;
  let radius = 2;

  return {
    parts: [light, sun],
    position,
    get radius() {
      return radius;
    },
    place: aspect => {
      const isWide = aspect >= 1;
      position.set(
        (isWide ? -0.36 : -0.18) * SUN_DISTANCE * TAN_HALF_VIEW * aspect,
        (isWide ? 0.42 : 0.5) * SUN_DISTANCE * TAN_HALF_VIEW,
        CAMERA_DISTANCE - SUN_DISTANCE,
      );
      radius = SUN_DISTANCE * TAN_HALF_VIEW * (isWide ? 0.075 : 0.06);
      sun.scale.setScalar(radius);
      light.position.copy(position);
    },
    pulse: drift => corona.scale.setScalar(11 * (1 + 0.04 * Math.sin(drift * 0.8))),
    burst: (sinceImpact, spread) => {
      sun.scale.setScalar(radius * (1 + 2.8 * spread));
      halo.scale.setScalar(5.5 * (1 + 5 * spread));
      corona.scale.setScalar(11 * (1 + 7 * spread));
      corona.material.opacity = 0.55 + 0.45 * spread;
      core.material.color.lerpColors(YELLOW, WHITE, Math.min(1, sinceImpact * 2));
      light.intensity = 1.6 + 4 * spread;
    },
    reset: () => {
      core.material.color.copy(YELLOW);
      halo.scale.setScalar(5.5);
      corona.scale.setScalar(11);
      corona.material.opacity = 0.55;
      light.intensity = 1.6;
    },
  };
};
