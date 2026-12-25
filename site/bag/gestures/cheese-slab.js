import { createBlock } from './cheese-look.js';
import { SLAB } from './cheese-layout.js';
import { onTop } from './prop-parts.js';

export const createSlab = stage => {
  let block = null;

  const remove = () => {
    block?.mesh.removeFromParent();
    block?.dispose();
    block = null;
  };

  return {
    remove,
    place: cheese => {
      remove();
      block = createBlock(stage, cheese, SLAB);
      block.mesh.position.set(SLAB.x, 0, SLAB.z);
      stage.carrier.add(onTop(stage, block.mesh));
    },
    growFrom: (x, part) => {
      const height = 0.6 + 0.4 * part;
      block.mesh.scale.set(0.3 + 0.7 * part, height, height);
      block.mesh.position.x = x + (SLAB.x - x) * part;
    },
    settle: () => block.mesh.scale.set(1, 1, 1),
  };
};
