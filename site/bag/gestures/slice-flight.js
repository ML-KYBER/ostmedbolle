import { SLAB_HEIGHT } from '../bun/butter.js';
import { createSlice } from './cheese-look.js';
import { SLAB, slicerX } from './cheese-layout.js';
import { onTop } from './prop-parts.js';

const FLIGHT_SECONDS = 0.6;

export const flySlice = ({ stage, motion, cheese, mm, isOnButter, done }) => {
  const { carrier, bun } = stage;
  const { radius, y } = bun.userData.face;
  const piece = createSlice(stage, cheese, radius * 1.5, 0.04 + mm * 0.012);
  const start = { x: slicerX(mm / 2), y: SLAB.height, z: SLAB.z };
  const end = {
    x: radius * 0.07,
    y: y + (isOnButter ? SLAB_HEIGHT : 0) + 0.8,
    z: -radius * 0.07,
  };
  carrier.add(onTop(stage, piece.mesh));
  motion.tween(
    FLIGHT_SECONDS,
    part => {
      const arc = Math.sin(Math.PI * part) * 0.8;
      piece.mesh.position.set(
        start.x + (end.x - start.x) * part,
        start.y + (end.y - start.y) * part + arc,
        start.z + (end.z - start.z) * part,
      );
      piece.mesh.scale.setScalar(0.3 + 0.7 * part);
      piece.mesh.rotation.set(0, 0.32 * part, (1 - part) * 0.7);
    },
    {
      done: () => {
        piece.mesh.removeFromParent();
        piece.dispose();
        done();
      },
    },
  );
};
