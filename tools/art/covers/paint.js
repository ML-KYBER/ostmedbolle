import { CREAM, INK } from '../street/paint.js';
import { shape as outlined, densify, num, star, wobble } from '../street/shapes.js';

export { CHEESE, CREAM, INK, ORANGE, ORANGE_DARK, PINK, SKY } from '../street/paint.js';
export { dot, line, num, oval, seeded, star, wobble } from '../street/shapes.js';

/** Through every point, where the street's own curve goes between them. */
export const curve = (points, closed = true) => {
  const n = points.length;
  let d = `M${num(points[0][0])},${num(points[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const a0 = closed || i > 0 ? p0 : p1;
    const a3 = closed || i + 2 < n ? p3 : p2;
    d += `C${num(p1[0] + (p2[0] - a0[0]) / 6)},${num(p1[1] + (p2[1] - a0[1]) / 6)} ${num(p2[0] - (a3[0] - p1[0]) / 6)},${num(p2[1] - (a3[1] - p1[1]) / 6)} ${num(p2[0])},${num(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
};

export const drawn = (corners, random, step = 8, amount = 1.2) =>
  curve(wobble(densify(corners, step), random, amount));

export const shape = (d, color, width = 3.6, extra = {}) => outlined(d, color, width, extra);

let shapes = 0;

export const sticker = (d, color, width = 3.6) => {
  const id = `f${++shapes}`;
  return `<defs><path id="${id}" d="${d}"/></defs><use href="#${id}" fill="${INK}" transform="translate(4 4)"/><use href="#${id}" fill="${color}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"/>`;
};

export const sparkle = (x, y, size, color = CREAM) =>
  shape(curve(star(x, y, size, size * 0.34, 4)), color, 2.2);
