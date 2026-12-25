import * as THREE from '../../assets/three/three.module.min.js';
import { MELTED_COLOUR } from '../bun/colours.js';
import { BRASS, ORANGE } from '../stage/paints.js';
import { along, dispose, onTop, solid } from './prop-parts.js';

const RADIUS = 0.21;
const HEIGHT = 0.24;

export const createPot = stage => {
  const group = new THREE.Group();
  group.name = 'butter-pot';
  const body = new THREE.Group();
  group.add(body);
  const profile = [
    [0, 0],
    [RADIUS * 0.92, 0],
    [RADIUS, 0.03],
    [RADIUS, HEIGHT],
    [RADIUS * 0.9, HEIGHT],
    [RADIUS * 0.9, HEIGHT * 0.9],
    [0, HEIGHT * 0.9],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const pan = solid(stage, new THREE.LatheGeometry(profile, 28), BRASS);
  const pool = solid(stage, new THREE.CircleGeometry(RADIUS * 0.88, 24), MELTED_COLOUR, false);
  pool.geometry.rotateX(-Math.PI / 2);
  pool.position.y = HEIGHT * 0.88;
  const handle = solid(stage, along(new THREE.CapsuleGeometry(0.03, 0.26, 4, 8)), ORANGE);
  handle.position.set(RADIUS + 0.14, HEIGHT * 0.7, 0);
  body.add(pan, pool, handle);
  body.position.y = 0;
  onTop(stage, group);
  const stream = solid(stage, new THREE.CylinderGeometry(0.03, 0.03, 1, 8), MELTED_COLOUR, false);
  stream.visible = false;
  stream.name = 'butter-stream';
  onTop(stage, stream);
  return {
    group,
    body,
    stream,
    radius: RADIUS,
    height: HEIGHT,
    dispose: () => {
      dispose(group);
      dispose(stream);
    },
  };
};
