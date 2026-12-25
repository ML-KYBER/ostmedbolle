import * as THREE from '../../assets/three/three.module.min.js';
import { IRON, ORANGE } from '../stage/paints.js';
import { along, dispose, flat, onTop, solid } from './prop-parts.js';

const BLADE = 0.46;
const HANDLE = 0.3;

export const createKnife = stage => {
  const group = new THREE.Group();
  group.name = 'butter-knife';
  const inner = new THREE.Group();
  group.add(inner);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.05, 0.07, 0.14, 0.075);
  shape.lineTo(BLADE, 0.075);
  shape.lineTo(BLADE, -0.075);
  shape.lineTo(0.14, -0.075);
  shape.quadraticCurveTo(0.05, -0.07, 0, 0);
  const blade = solid(stage, flat(shape, 0.022), IRON);
  const neck = solid(stage, new THREE.BoxGeometry(0.06, 0.03, 0.05), IRON, false);
  neck.position.set(BLADE + 0.02, 0.012, 0);
  const handle = solid(stage, along(new THREE.CapsuleGeometry(0.05, HANDLE, 4, 10)), ORANGE);
  handle.position.set(BLADE + 0.05 + HANDLE / 2, 0.02, 0);
  inner.add(blade, neck, handle);
  inner.rotation.set(0, Math.PI / 5, 0.1);
  onTop(stage, group);
  return {
    group,
    dispose: () => dispose(group),
  };
};
