import { piece } from './host.js';
import { CHEESE, CREAM, INK, ORANGE, SKY } from './paint.js';
import {
  box,
  curve,
  dot,
  drawn,
  line,
  num,
  oval,
  pt,
  ring,
  shape,
  snowCap,
  soft,
  star,
  wobble,
} from './shapes.js';

export const PARCH = '#F6E4B8';
export const PARCH_DARK = '#E6CD96';
export const PARCH_LIGHT = '#FFF3D6';
export const RED = '#D63A3A';
export const FELT = '#2E7D5B';
export const FELT_DARK = '#1F5A41';

export const poly = points => `M${points.map(pt).join('L')}Z`;

export const pin = (x, y, r, color, width = 2.8) => {
  const hy = y - r * 2.1;
  const d = `M${num(x)},${num(y)}C${num(x - r * 0.3)},${num(y - r * 0.9)} ${num(x - r)},${num(hy + r * 0.9)} ${num(x - r)},${num(hy)}A${num(r)},${num(r)} 0 1 1 ${num(x + r)},${num(hy)}C${num(x + r)},${num(hy + r * 0.9)} ${num(x + r * 0.3)},${num(y - r * 0.9)} ${num(x)},${num(y)}Z`;
  return (
    shape(d, color, width) + dot(x, hy, r * 0.42, CREAM, { stroke: INK, 'stroke-width': '1.8' })
  );
};

const spireSide = (half, t) => half * (0.4 * t + 0.6 * t * t) + (t > 0.8 ? (t - 0.8) * 55 : 0);

export const spire = (random, cx, baseY, half, h, color, snow = true) => {
  const ts = [0.25, 0.5, 0.75, 1];
  const right = ts.map(t => [cx + spireSide(half, t), baseY - h * (1 - t)]);
  const left = ts.map(t => [cx - spireSide(half, t), baseY - h * (1 - t)]).reverse();
  const tiles = [-2, -1, 0, 1, 2]
    .map(k =>
      line(
        `M${num(cx + k * 1.5)},${num(baseY - h + 10)}L${num(cx + k * half * 0.4)},${num(baseY - 4)}`,
        2,
        INK,
        { opacity: '.22' },
      ),
    )
    .join('');
  const f = 0.36;
  const sy = baseY - h * (1 - f);
  const sw = spireSide(half, f);
  const cap = snow
    ? snowCap(
        [
          [cx, baseY - h - 2],
          [cx + spireSide(half, f / 2) + 2, baseY - h * (1 - f / 2)],
          [cx + sw + 3, sy],
          [cx + sw * 0.6, sy + 9],
          [cx + sw * 0.25, sy + 1],
          [cx - sw * 0.1, sy + 10],
          [cx - sw * 0.5, sy + 1],
          [cx - sw - 3, sy + 4],
          [cx - spireSide(half, f / 2) - 2, baseY - h * (1 - f / 2)],
        ],
        random,
      )
    : '';
  return (
    shape(
      drawn([[cx, baseY - h], ...right, ...left], random, 14, 1.4),
      `var(--tag, ${color})`,
      3.6,
    ) +
    tiles +
    soft(
      poly([
        [cx - 4, baseY - h + 8],
        [cx - half * 0.55, baseY - 6],
        [cx - half * 0.2, baseY - 6],
      ]),
      CREAM,
      { opacity: '.18' },
    ) +
    cap
  );
};

export const parapet = (random, x1, x2, merTop, wallTop, bottom, n, color, snow = true) => {
  const mw = (x2 - x1) / (n + (n - 1) * 0.7);
  const gw = mw * 0.7;
  const pts = [[x1, bottom]];
  let caps = '';
  for (let i = 0; i < n; i++) {
    const a = x1 + i * (mw + gw);
    pts.push([a, merTop], [a + mw, merTop]);
    if (i < n - 1) pts.push([a + mw, wallTop], [a + mw + gw, wallTop]);
    if (snow)
      caps += snowCap(
        [
          [a - 2, merTop - 7],
          [a + mw + 2, merTop - 7],
          [a + mw + 2, merTop + 4],
          [a - 2, merTop + 4],
        ],
        random,
      );
  }
  pts.push([x2, bottom]);
  return shape(drawn(pts, random, 20, 1.2), `var(--mur, ${color})`, 3.6) + caps;
};

export const crease = (x, y1, y2, light = 3) =>
  line(`M${x},${num(y1)}L${x},${num(y2)}`, 2.6, INK, { opacity: '.38' }) +
  line(`M${x + light},${num(y1)}L${x + light},${num(y2)}`, 2.4, '#FFFFFF', { opacity: '.55' });

export const shade = (x1, y1, x2, y2, random, opacity = 0.11) =>
  soft(box(x1, y1, x2, y2, random, 40, 0.6), INK, { opacity: String(opacity) });

export const patch = (random, cx, cy, rx, ry, color, opacity = 0.34) => {
  const d = curve(wobble(oval(cx, cy, rx, ry, 14), random, rx * 0.22));
  return (
    soft(d, color, { opacity: String(opacity) }) +
    line(d, 2, INK, { opacity: '.28', 'stroke-dasharray': '6 5' })
  );
};

export const river = (d, width = 7) =>
  line(d, width + 3.6, INK, { opacity: '.4' }) +
  line(d, width, SKY) +
  line(d, 2, '#FFFFFF', { opacity: '.7' });

export const streets = (random, x1, y1, x2, y2, opacity = 0.16) => {
  const out = [];
  const rows = Math.max(2, Math.round((y2 - y1) / 44));
  const cols = Math.max(2, Math.round((x2 - x1) / 60));
  for (let i = 1; i < rows; i++) {
    const y = y1 + ((y2 - y1) * i) / rows + (random() - 0.5) * 12;
    const a = x1 + random() * 24;
    const b = x2 - random() * 24;
    out.push(`M${num(a)},${num(y)}L${num(b)},${num(y + (random() - 0.5) * 8)}`);
  }
  for (let i = 1; i < cols; i++) {
    const x = x1 + ((x2 - x1) * i) / cols + (random() - 0.5) * 14;
    const a = y1 + random() * 20;
    const b = y2 - random() * 20;
    out.push(`M${num(x)},${num(a)}L${num(x + (random() - 0.5) * 8)},${num(b)}`);
  }
  return line(out.join(''), 2, INK, { opacity: String(opacity), 'stroke-dasharray': '26 7 5 7' });
};

export const archWin = (random, cx, y, w, h, extra = '') =>
  `<path d="M${num(cx - w / 2)},${num(y + h)}L${num(cx - w / 2)},${num(y + w / 2)}A${num(w / 2)},${num(w / 2)} 0 0 1 ${num(cx + w / 2)},${num(y + w / 2)}L${num(cx + w / 2)},${num(y + h)}Z" fill="var(--glas, #DDEFF8)" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>` +
  line(
    `M${num(cx)},${num(y + 4)}L${num(cx)},${num(y + h)}M${num(cx - w / 2)},${num(y + h * 0.55)}L${num(cx + w / 2)},${num(y + h * 0.55)}`,
    2.4,
  ) +
  line(
    `M${num(cx - w / 2 + 5)},${num(y + w / 2)}L${num(cx - w / 2 + 5)},${num(y + h * 0.4)}`,
    2.4,
    '#FFFFFF',
    { opacity: '.6' },
  ) +
  extra;

export const compass = (cx, cy, r) => {
  const ticks = Array.from({ length: 24 }, (_, i) => {
    const t = (Math.PI * 2 * i) / 24;
    const a = r * (i % 6 === 0 ? 0.74 : 0.84);
    return `M${num(cx + a * Math.cos(t))},${num(cy + a * Math.sin(t))}L${num(cx + r * 0.94 * Math.cos(t))},${num(cy + r * 0.94 * Math.sin(t))}`;
  }).join('');
  const cardinal = star(cx, cy, r * 0.82, r * 0.15, 4, 0);
  const diagonal = star(cx, cy, r * 0.5, r * 0.13, 4, Math.PI / 4);
  return (
    ring(cx, cy, r + 13, PARCH_DARK, 3.6) +
    ring(cx, cy, r + 3, 'none', 2.4) +
    ring(cx, cy, r, 'var(--glas, #DDEFF8)', 3.6) +
    line(ticks, 2, INK, { opacity: '.55' }) +
    piece(
      'kompas',
      shape(poly(diagonal), CHEESE, 2.2) +
        shape(poly(cardinal), CREAM, 2.6) +
        shape(
          poly([
            [cx, cy - r * 0.82],
            [cx - r * 0.12, cy],
            [cx + r * 0.12, cy],
          ]),
          ORANGE,
          2.2,
        ) +
        dot(cx, cy, 5, INK) +
        dot(cx, cy, 2, CREAM),
    )
  );
};

export const sundial = (cx, cy, r) => {
  const root = [cx, cy - r * 0.46];
  const reach = angle => {
    const down = r * 0.46 * Math.cos(angle);
    return down + Math.sqrt(down * down + r * r * (1 - 0.46 * 0.46));
  };
  const hours = [-72, -54, -36, -18, 0, 18, 36, 54, 72]
    .map(deg => {
      const t = (deg * Math.PI) / 180;
      const far = reach(t) - 4;
      const near = far - (deg % 36 ? 7 : 12);
      return `M${num(root[0] + near * Math.sin(t))},${num(root[1] + near * Math.cos(t))}L${num(root[0] + far * Math.sin(t))},${num(root[1] + far * Math.cos(t))}`;
    })
    .join('');
  const long = r * 1.02;
  return (
    ring(cx, cy, r + 9, PARCH_DARK, 3.4) +
    ring(cx, cy, r, 'var(--glas, #DDEFF8)', 3.2) +
    line(hours, 2.4, INK, { opacity: '.7' }) +
    piece(
      'solur',
      `<g transform="rotate(-34 ${num(root[0])} ${num(root[1])})">${soft(
        `M${num(root[0] - 1.5)},${num(root[1])}L${num(root[0] - 5.5)},${num(root[1] + long)}L${num(root[0] + 5.5)},${num(root[1] + long)}L${num(root[0] + 1.5)},${num(root[1])}Z`,
        INK,
        { opacity: '.62' },
      )}</g>`,
    )
  );
};

export const gnomon = (cx, cy, r) =>
  shape(
    `M${num(cx)},${num(cy - r * 0.6)}L${num(cx + 6)},${num(cy + r * 0.16)}L${num(cx - 6)},${num(cy + r * 0.16)}Z`,
    ORANGE,
    2.4,
  );

export const pennant = (x, y, h, color, random) =>
  line(`M${x - 17},${y}L${x + 17},${y}`, 4) +
  shape(
    drawn(
      [
        [x - 14, y + 2],
        [x + 14, y + 2],
        [x + 14, y + h],
        [x, y + h - 16],
        [x - 14, y + h],
      ],
      random,
      12,
      0.8,
    ),
    color,
    3,
  ) +
  ring(x, y + 24, 7, CHEESE, 2.4) +
  dot(x, y + 24, 2.2, INK);
