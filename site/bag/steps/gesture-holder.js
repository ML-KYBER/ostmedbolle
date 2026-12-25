import { loadGesture } from './list.js';

export const createGestureHolder = () => {
  let visit = 0;
  let undo = null;

  return {
    get visit() {
      return visit;
    },
    clear: () => {
      visit++;
      undo?.();
      undo = null;
    },
    mount: async (ctx, id) => {
      const mine = visit;
      const gesture = ctx.stage ? await loadGesture(id) : null;
      if (mine !== visit || !gesture?.mount) return;
      const result = gesture.mount(ctx);
      if (typeof result === 'function') undo = result;
    },
  };
};
