import { UNIT } from '../stage/set-plan.js';

export const createSpace = stage => {
  const root = stage.three.renderer.domElement.parentElement;
  const toSet = (clientX, clientY) => {
    const bounds = root.getBoundingClientRect(),
      frame = stage.frame;
    return {
      x: frame.x + (clientX - bounds.left) / frame.scale,
      y: frame.y + (clientY - bounds.top) / frame.scale,
    };
  };
  const toClient = (x, y) => {
    const bounds = root.getBoundingClientRect(),
      frame = stage.frame;
    return {
      x: bounds.left + (x - frame.x) * frame.scale,
      y: bounds.top + (y - frame.y) * frame.scale,
    };
  };
  const toRoot = (x, y) => {
    const frame = stage.frame;
    return { x: (x - frame.x) * frame.scale, y: (y - frame.y) * frame.scale };
  };
  return {
    root,
    toSet,
    toClient,
    toRoot,
    units: pixels => pixels / stage.frame.scale,
    pixels: units => units * stage.frame.scale,
    world: (x, y) => ({ x: x / UNIT, y: -y / UNIT }),
  };
};

export const inside = (zone, point) =>
  point.x >= zone.x &&
  point.x <= zone.x + zone.width &&
  point.y >= zone.y &&
  point.y <= zone.y + zone.height;

export const grow = (zone, by) => ({
  x: zone.x - by,
  y: zone.y - by,
  width: zone.width + by * 2,
  height: zone.height + by * 2,
});

export const widen = (zone, least) => {
  const wide = Math.max(zone.width, least),
    tall = Math.max(zone.height, least);
  return {
    x: zone.x - (wide - zone.width) / 2,
    y: zone.y - (tall - zone.height) / 2,
    width: wide,
    height: tall,
  };
};
