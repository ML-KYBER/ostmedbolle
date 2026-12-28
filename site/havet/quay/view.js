import { frameOf, topOf } from './framing.js';
import { SKY } from './set.js';

const SKY_EDGE = 14;

export const createView = (root, world) => {
  const things = new Set();
  const view = {
    scale: 1,
    width: 1440,
    height: 900,
    top: 0,
    roof: 0,
    tall: false,
    frame: null,
    x: 0,
    shift: 0,

    put(node, box) {
      const entry = { node, box };
      things.add(entry);
      place(entry);
      return entry;
    },

    drop(entry) {
      things.delete(entry);
      entry.node.remove();
    },

    measure() {
      view.frame = frameOf({ width: root.clientWidth || 1, height: root.clientHeight || 1 });
      const { scale, width, height, top, roof, tall } = view.frame;
      Object.assign(view, { scale, width, height, top, roof, tall });
      root.style.setProperty('--s', `${view.scale}px`);
      things.forEach(place);
      view.draw();
    },

    screenX: x => (x - view.x + view.width / 2) * view.scale,
    worldX: px => view.x - view.width / 2 + px / view.scale,
    worldY: py => (py + view.shift) / view.scale + view.top,

    draw() {
      const x = (view.width / 2 - view.x) * view.scale;
      const y = -view.top * view.scale - view.shift;
      world.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
      hangSky();
    },
  };

  const hangSky = () => {
    const room = (SKY.width / 2) * view.scale + SKY_EDGE;
    const at = view.screenX(SKY.x + SKY.width / 2);
    const seen = Math.max(room, Math.min(view.width * view.scale - room, at));
    const drift = `${(seen - at).toFixed(2)}px ${view.shift.toFixed(2)}px`;
    for (const { node, box } of things) if (box.sky) node.style.translate = drift;
  };

  const place = ({ node, box }) => {
    const s = view.scale;
    node.style.left = `${box.x * s}px`;
    node.style.top = `${topOf(box, view) * s}px`;
    if (box.width !== undefined) node.style.width = `${box.width * s}px`;
    if (box.height !== undefined) node.style.height = `${box.height * s}px`;
  };

  return view;
};
