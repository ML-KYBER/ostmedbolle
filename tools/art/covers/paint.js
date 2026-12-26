export const INK = '#2B1D14';
export const CREAM = '#FFF9EE';
export const CHEESE = '#FFB43F';
export const ORANGE = '#FF632C';
export const ORANGE_DARK = '#E0501D';
export const SKY = '#7CC8F2';
export const PINK = '#FF9AC8';

export const num = v => String(Math.round(v * 10) / 10);
export const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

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

const densify = (corners, step, closed = true) => {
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

export const drawn = (corners, random, step = 8, amount = 1.2) =>
  curve(wobble(densify(corners, step), random, amount));

const attributes = extra =>
  Object.entries(extra)
    .map(([key, value]) => ` ${key}="${value}"`)
    .join('');

export const shape = (d, color, width = 3.6, extra = {}) =>
  `<path d="${d}" fill="${color}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"${attributes(extra)}/>`;

let shapes = 0;

export const sticker = (d, color, width = 3.6) => {
  const id = `f${++shapes}`;
  return `<defs><path id="${id}" d="${d}"/></defs><use href="#${id}" fill="${INK}" transform="translate(4 4)"/><use href="#${id}" fill="${color}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"/>`;
};

export const line = (d, width, color = INK, extra = {}) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${attributes(extra)}/>`;

export const dot = (x, y, r, color, extra = {}) =>
  `<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${color}"${attributes(extra)}/>`;

export const sparkle = (x, y, size, color = CREAM) =>
  shape(curve(star(x, y, size, size * 0.34, 4)), color, 2.2);
