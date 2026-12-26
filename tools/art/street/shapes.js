import { CREAM, INK } from './paint.js';

export const num = v => String(Math.round(v * 10) / 10);
export const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export const pt = ([x, y]) => `${Math.round(x)},${Math.round(y)}`;
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

export const curve = (points, closed = true) => {
  const n = points.length;
  if (closed) {
    let d = `M${pt(mid(points[n - 1], points[0]))}`;
    for (let i = 0; i < n; i++) d += `Q${pt(points[i])} ${pt(mid(points[i], points[(i + 1) % n]))}`;
    return d + 'Z';
  }
  let d = `M${pt(points[0])}`;
  for (let i = 1; i < n - 1; i++) d += `Q${pt(points[i])} ${pt(mid(points[i], points[i + 1]))}`;
  return d + `L${pt(points[n - 1])}`;
};

export const densify = (corners, step, closed = true) => {
  const points = [];
  const n = corners.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [x1, y1] = corners[i];
    const [x2, y2] = corners[(i + 1) % n];
    const parts = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step));
    for (let j = 0; j < parts; j++)
      points.push([x1 + ((x2 - x1) * j) / parts, y1 + ((y2 - y1) * j) / parts]);
  }
  if (!closed) points.push(corners[n - 1]);
  return points;
};

export const wobble = (points, random, amount) =>
  points.map(([x, y]) => [x + (random() - 0.5) * amount, y + (random() - 0.5) * amount]);

export const oval = (cx, cy, rx, ry, count = 28) =>
  Array.from({ length: count }, (_, i) => {
    const t = (2 * Math.PI * i) / count;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
  });

export const star = (cx, cy, outer, inner, tips, turn = 0) =>
  Array.from({ length: tips * 2 }, (_, i) => {
    const t = turn + (Math.PI * i) / tips - Math.PI / 2;
    const radius = i % 2 ? inner : outer;
    return [cx + radius * Math.cos(t), cy + radius * Math.sin(t)];
  });

export const drawn = (corners, random, step = 20, amount = 1.2, closed = true) =>
  curve(wobble(densify(corners, step, closed), random, amount), closed);

export const box = (x1, y1, x2, y2, random, step = 26, amount = 1.4) =>
  drawn(
    [
      [x1, y1],
      [x2, y1],
      [x2, y2],
      [x1, y2],
    ],
    random,
    step,
    amount,
  );

export const rect = (x1, y1, x2, y2) => `M${num(x1)},${num(y1)}H${num(x2)}V${num(y2)}H${num(x1)}Z`;

export const arch = (x, y, w, h) => {
  const r = w / 2;
  return `M${num(x)},${num(y + h)}V${num(y + r)}A${num(r)},${num(r)} 0 0 1 ${num(x + w)},${num(y + r)}V${num(y + h)}Z`;
};

const attributes = extra =>
  Object.entries(extra)
    .map(([key, value]) => ` ${key}="${value}"`)
    .join('');

export const shape = (d, color, width = 3.4, extra = {}) =>
  `<path d="${d}" fill="${color}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"${attributes(extra)}/>`;

export const soft = (d, color, extra = {}) =>
  `<path d="${d}" fill="${color}"${attributes(extra)}/>`;

export const tint = (d, color, opacity) => soft(d, color, { opacity: String(opacity) });

export const line = (d, width, color = INK, extra = {}) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${attributes(extra)}/>`;

export const dot = (x, y, r, color, extra = {}) =>
  `<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${color}"${attributes(extra)}/>`;

export const ring = (x, y, r, color, width = 3.4, extra = {}) =>
  `<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${color}" stroke="${INK}" stroke-width="${width}"${attributes(extra)}/>`;

export const sparkle = (x, y, size, color = CREAM, width = 2.2) =>
  shape(curve(star(x, y, size, size * 0.34, 4)), color, width);

export const plate = (d, color, random, width = 3.4) =>
  `<g transform="translate(3 3)">${soft(d, INK)}</g>${shape(d, color, width)}`;

export const snowCap = (points, random) =>
  `<path d="${drawn(points, random, 9, 1.6)}" fill="var(--sne, transparent)" stroke="var(--sne-kant, transparent)" stroke-width="3" stroke-linejoin="round"/>`;

export const bulbs = (points, colors, random) =>
  line(drawn(points, random, 10, 1.2, false), 2.4, 'var(--jul-snor, transparent)') +
  points
    .map(
      ([x, y], i) =>
        `<circle cx="${num(x)}" cy="${num(y + 5)}" r="4" fill="var(--jul-${colors[i % colors.length]}, transparent)"/>`,
    )
    .join('');
