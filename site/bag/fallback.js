import { el } from './dom.js';
import { drawnParams } from './describe.js';

const noop = () => {};

export const createBlank = () => ({
  show: noop,
  view: () => Promise.resolve(),
  set: { dawn: noop, heat: noop, pan: noop },
  wake: noop,
  line: noop,
  dispose: noop,
});

export const createDrawn = async scene => {
  const { createSvgBun } = await import('./bun/svg.js');
  const host = el('div', 'svg-vaerten');
  scene.append(host);
  const bun = createSvgBun(host);
  bun.root.setAttribute('viewBox', '-40 -70 380 370');
  return {
    show: (bake, made) => bun.update(drawnParams(bake, made)),
    view: () => Promise.resolve(),
    set: { dawn: noop, heat: noop, pan: noop },
    wake: noop,
    line: noop,
    dispose: () => host.remove(),
  };
};
