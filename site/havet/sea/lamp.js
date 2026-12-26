import * as THREE from '../../assets/three/three.module.min.js';
import { owns } from '../game/state.js';

const PLAIN = 7;
const STRONG = 13;
const HANGS = { ahead: 1.1, up: 2.1 };

export const createLamp = ({ ocean }) => {
  const pool = ocean.water.uniforms.uLamp.value;
  const light = new THREE.PointLight('#ffcf85', 0, 20, 1.3);
  ocean.scene.add(light);
  return {
    update(night) {
      const { at, time } = ocean;
      const reach = owns('lanterne') ? STRONG : PLAIN;
      const sin = Math.sin(at.heading);
      const cos = Math.cos(at.heading);
      const flicker = 1 + Math.sin(time * 7) * 0.02 + Math.sin(time * 11.3) * 0.015;
      pool.set(
        at.x - sin * reach * 0.62,
        at.z - cos * reach * 0.62,
        reach,
        night ? 0.86 * flicker : 0,
      );
      light.position.set(at.x - sin * HANGS.ahead, at.y + HANGS.up, at.z - cos * HANGS.ahead);
      light.distance = reach * 2.4;
      light.intensity = night ? 9 * flicker : 0;
    },
  };
};
