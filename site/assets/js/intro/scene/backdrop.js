import * as THREE from '../../../three/three.module.min.js';
import { CAMERA_DISTANCE, TAN_HALF_VIEW } from './measures.js';
import { createPlanet } from './planet.js';
import { skyTexture } from './textures.js';

const PLANET_DISTANCE = 95;
const PLANET_WIDE = { x: 0.9, y: -1.25, size: 0.85 };
const PLANET_TALL = { x: 1.0, y: 1.12, size: 0.55 };

const createLight = (color, strength, position) => {
  const light = new THREE.DirectionalLight(color, strength);
  if (position) light.position.set(...position);
  return light;
};

export const createBackdrop = () => {
  const softLight = new THREE.HemisphereLight(0x9fb4ff, 0x1a0f0a, 0.32);
  const keyLight = createLight(0xfff2e2, 2.1, [-3, 3.5, 5]);
  const rimLight = createLight(0x8fb4ff, 0.8, [3, 1.5, -4]);
  const bounceLight = createLight(0xffa36b, 0.5);
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(560, 400),
    new THREE.MeshBasicMaterial({ map: skyTexture(), depthWrite: false }),
  );
  sky.position.set(0, -60, -175);
  sky.renderOrder = -1;
  const { planet, ground, light: planetLight } = createPlanet();

  return {
    parts: [softLight, sky, planet, keyLight, rimLight, bounceLight],
    place: (aspect, sunPosition) => {
      const { x, y, size } = aspect >= 1 ? PLANET_WIDE : PLANET_TALL;
      planet.position.set(
        x * PLANET_DISTANCE * TAN_HALF_VIEW * aspect,
        y * PLANET_DISTANCE * TAN_HALF_VIEW,
        CAMERA_DISTANCE - PLANET_DISTANCE,
      );
      planet.scale.setScalar(PLANET_DISTANCE * TAN_HALF_VIEW * size);
      planetLight.copy(sunPosition).sub(planet.position).normalize();
      planetLight.z -= 1.6;
      planetLight.normalize();
      bounceLight.position.copy(planet.position).normalize().multiplyScalar(10);
    },
    turn: ({ delta }) => {
      ground.rotation.y += delta * 0.006;
    },
  };
};
