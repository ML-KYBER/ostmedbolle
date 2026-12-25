import * as THREE from '../../assets/three/three.module.min.js';
import { IRON, ORANGE } from '../stage/paints.js';
import { along, dispose, flat, onTop, solid } from './prop-parts.js';

const BLADE = 0.62;
const HANDLE = 0.34;

export const createBreadKnife = stage => {
  const group = new THREE.Group();
  group.name = 'bread-knife';
  const inner = new THREE.Group();
  group.add(inner);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.08, 0.1, 0.22, 0.1);
  shape.lineTo(BLADE, 0.1);
  shape.lineTo(BLADE, -0.07);
  shape.lineTo(0.22, -0.07);
  shape.quadraticCurveTo(0.08, -0.06, 0, 0);
  const blade = solid(stage, flat(shape, 0.024), IRON);
  const neck = solid(stage, new THREE.BoxGeometry(0.07, 0.034, 0.06), IRON, false);
  neck.position.set(BLADE + 0.02, 0.012, 0.015);
  const handle = solid(stage, along(new THREE.CapsuleGeometry(0.058, HANDLE, 4, 10)), ORANGE);
  handle.position.set(BLADE + 0.055 + HANDLE / 2, 0.02, 0.015);
  inner.add(blade, neck, handle);
  inner.rotation.z = 0.08;
  onTop(stage, group);
  return { group, dispose: () => dispose(group) };
};
