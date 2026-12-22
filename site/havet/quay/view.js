import { BOUNDS, FRAME, SKY } from './set.js';

const SKY_EDGE = 14;

export const createView = (root, world) => {
  const things = new Set();
  const view = {
    scale: 1,
    width: 1440,
    height: 900,
    top: 0,
    tall: false,
    x: FRAME.wide.x,
    shift: 0,

    get frame() {
      return view.tall ? FRAME.tall : FRAME.wide;
    },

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
      const width = root.clientWidth || 1,
        height = root.clientHeight || 1;
      view.tall = width < height * 0.8;
      view.height = view.frame.height;
      view.scale = height / view.height;
      view.width = width / view.scale;
      view.top = view.frame.middle - view.height / 2;
      root.style.setProperty('--s', `${view.scale}px`);
      things.forEach(place);
      view.draw();
    },

    clamp(x) {
      const max = view.frame.x,
        min = Math.min(max, BOUNDS.camera + view.width / 2);
      return Math.min(max, Math.max(min, x));
    },

    screenX: x => (x - view.x + view.width / 2) * view.scale,
    screenY: y => (y - view.top) * view.scale - view.shift,
    worldX: px => view.x - view.width / 2 + px / view.scale,
    worldY: py => (py + view.shift) / view.scale + view.top,

    draw() {
      const x = (view.width / 2 - view.x) * view.scale,
        y = -view.top * view.scale - view.shift;
      world.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
      hangSky();
    },
  };

  const hangSky = () => {
    const room = (SKY.width / 2) * view.scale + SKY_EDGE,
      at = view.screenX(SKY.x + SKY.width / 2),
      seen = Math.max(room, Math.min(view.width * view.scale - room, at)),
      drift = `${(seen - at).toFixed(2)}px ${view.shift.toFixed(2)}px`;
    for (const { node, box } of things) if (box.sky) node.style.translate = drift;
  };

  const place = ({ node, box }) => {
    const s = view.scale;
    node.style.left = `${box.x * s}px`;
    node.style.top = `${box.y * s}px`;
    if (box.width !== undefined) node.style.width = `${box.width * s}px`;
    if (box.height !== undefined) node.style.height = `${box.height * s}px`;
  };

  return view;
};
