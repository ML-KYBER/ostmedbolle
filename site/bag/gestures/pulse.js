import * as THREE from '../../assets/three/three.module.min.js';
import { ORANGE } from '../stage/paints.js';
import { LAYERS, colour } from '../stage/toon-kit.js';

const CYCLE = 1.4;
const LIMIT = 12;

export const createPulse = (stage, space, motion) => {
  const { scene } = stage.three;
  const geometry = new THREE.RingGeometry(0.82, 1, 48);
  const material = new THREE.MeshBasicMaterial({
    color: colour(ORANGE),
    transparent: true,
    opacity: 0,
    depthTest: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;
  mesh.name = 'pulse';
  scene.add(mesh);
  stage.kit.layer(mesh, LAYERS.top);
  mesh.renderOrder = LAYERS.top * 2 + 1;
  let stop = null;
  let radius = 1;

  const rest = () => {
    mesh.scale.setScalar(radius);
    material.opacity = 0.5;
  };

  const show = (x, y, size) => {
    hide();
    const at = space.world(x, y);
    mesh.position.set(at.x, at.y, 3);
    radius = size / 100;
    mesh.visible = true;
    if (motion.still) {
      rest();
      stage.wake();
      return;
    }
    let clock = 0;
    stop = motion.run(dt => {
      clock += dt;
      if (clock >= LIMIT) {
        rest();
        stop = null;
        return false;
      }
      const part = (clock % CYCLE) / CYCLE;
      mesh.scale.setScalar(radius * (0.72 + 0.5 * part));
      material.opacity = 0.9 * (1 - part * part);
      return true;
    });
  };

  const hide = () => {
    stop?.();
    stop = null;
    mesh.visible = false;
    stage.wake();
  };

  return {
    show,
    hide,
    get shown() {
      return mesh.visible;
    },
    dispose: () => {
      hide();
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
};
