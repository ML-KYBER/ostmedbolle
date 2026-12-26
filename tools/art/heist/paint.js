import * as G from '../street.js';
import { outlines } from '../outlines.js';

export const { INK, CREAM, PAPER, CHEESE, ORANGE, BARK, WOOD, CRUST, RED } = G;
export const {
  num,
  seeded,
  curve,
  wobble,
  oval,
  star,
  drawn,
  box,
  shape,
  soft,
  line,
  dot,
  ring,
  bun,
} = G;
export const BLUE = '#3F66BD';
export const BLUE_DARK = '#2F4C93';
export const LAMP = '#4DA8FF';
export const DOME = '#F0AE55';
export const GLASS = '#C4E6F6';
export const STEEL = '#C9CED6';
export const SLATE = '#5A4A42';
export const GLOW = '#FFE9A8';

export const letters = (text, cx, cy, w, h, color) => {
  const [d] = outlines([{ text, cx, cy, max_w: w, max_h: h, steps: 10 }]);
  return soft(d, color);
};

export const loose = (points, r, a = 1) => curve(wobble(points, r, a));

export const halfOval = (cx, base, rx, ry, flat = 2) => [
  ...Array.from({ length: 17 }, (_, i) => {
    const t = Math.PI + (Math.PI * i) / 16;
    return [cx + rx * Math.cos(t), base + ry * Math.sin(t)];
  }),
  [cx + rx * 0.6, base + flat],
  [cx, base + flat],
  [cx - rx * 0.6, base + flat],
];

export const seedAt = (x, y, a, k = 1) =>
  `<ellipse cx="${x}" cy="${y}" rx="${num(3.4 * k)}" ry="${num(1.8 * k)}" transform="rotate(${a} ${x} ${y})" fill="#B47A3E"/>`;
