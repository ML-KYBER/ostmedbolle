import { SLAB_HEIGHT } from '../bun-layers.js';
import { createSliceMesh } from './cheese-look.js';
import { smooth } from './motion.js';
import { MM, SLAB, X0 } from './ost-layout.js';
import { onTop } from './prop-parts.js';

const FLIGHT_SECONDS = 0.6;

export const flySlice = ({ stage, motion, cheese, mm, lifted, done }) => {
  const { carrier, bun } = stage,
    radius = bun.userData.face?.radius ?? 0.66,
    width = radius * 1.5,
    thick = 0.04 + mm * 0.012,
    piece = createSliceMesh(stage, cheese, width, width, thick),
    faceY = (bun.userData.face?.y ?? 0.25) + (lifted ? SLAB_HEIGHT : 0) + 0.8,
    start = { x: X0 + (mm * MM) / 2, y: SLAB.height, z: SLAB.z },
    end = { x: radius * 0.07, y: faceY, z: -radius * 0.07 };
  onTop(stage, piece.mesh);
  carrier.add(piece.mesh);
  motion.tween(
    FLIGHT_SECONDS,
    part => {
      const arc = Math.sin(Math.PI * part) * 0.8,
        size = 0.3 + 0.7 * part;
      piece.mesh.position.set(
        start.x + (end.x - start.x) * part,
        start.y + (end.y - start.y) * part + arc,
        start.z + (end.z - start.z) * part,
      );
      piece.mesh.scale.setScalar(size);
      piece.mesh.rotation.set(0, 0.32 * part, (1 - part) * 0.7);
    },
    {
      ease: smooth,
      done: () => {
        piece.mesh.removeFromParent();
        piece.dispose();
        done();
      },
    },
  );
};
