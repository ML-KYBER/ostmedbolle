import { UNIT, VIEWS } from './set-plan.js';
import { frameFor } from './views.js';

export const createLens = ({ root, camera, renderer, set }) => {
  let size = { width: 1, height: 1 };
  let frame = frameFor(VIEWS.table, 1, 1);

  return {
    get frame() {
      return frame;
    },
    get scale() {
      return size.width / frame.width;
    },
    aim: box => {
      frame = box;
      set.frame(box);
      camera.left = box.x / UNIT;
      camera.right = (box.x + box.width) / UNIT;
      camera.top = -box.y / UNIT;
      camera.bottom = -(box.y + box.height) / UNIT;
      camera.updateProjectionMatrix();
    },
    frameOf: name => frameFor(VIEWS[name], size.width, size.height),
    fit: () => renderer.setSize(size.width, size.height, false),
    measure: () => {
      const bounds = root.getBoundingClientRect();
      size = { width: Math.max(1, bounds.width), height: Math.max(1, bounds.height) };
    },
  };
};
