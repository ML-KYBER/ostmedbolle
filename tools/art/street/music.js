import { CHEESE, CREAM, INK, PINK, SKY } from './paint.js';
import { dot, line, num, ring, shape, soft, sparkle } from './shapes.js';

export const vinylDisc = (cx, cy, r, label) =>
  ring(cx, cy, r, '#231A33', 3.4) +
  [0.86, 0.72, 0.58]
    .map(
      k =>
        `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r * k)}" fill="none" stroke="#FFFFFF" stroke-width="1.4" opacity=".18"/>`,
    )
    .join('') +
  line(
    `M${num(cx + r * 0.66)},${num(cy + r * 0.3)}A${num(r * 0.72)},${num(r * 0.72)} 0 0 1 ${num(cx + r * 0.3)},${num(cy + r * 0.66)}`,
    2.6,
    '#FFFFFF',
    { opacity: '.22' },
  ) +
  ring(cx, cy, r * 0.34, label, 2.6) +
  line(
    `M${num(cx - r * 0.2)},${num(cy - r * 0.1)}A${num(r * 0.22)},${num(r * 0.22)} 0 0 1 ${num(cx + r * 0.08)},${num(cy - r * 0.21)}`,
    2.4,
    CREAM,
  ) +
  dot(cx + r * 0.14, cy + r * 0.14, r * 0.045, CREAM) +
  dot(cx, cy, r * 0.07, INK);

const vinyl = (cx, cy, r, label) =>
  ring(cx, cy, r, '#231A33', 3.4) +
  [0.86, 0.72, 0.58]
    .map(
      k =>
        `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r * k)}" fill="none" stroke="#FFFFFF" stroke-width="1.4" opacity=".18"/>`,
    )
    .join('') +
  line(
    `M${num(cx - r * 0.62)},${num(cy - r * 0.5)}A${num(r * 0.8)},${num(r * 0.8)} 0 0 1 ${num(cx - r * 0.2)},${num(cy - r * 0.78)}`,
    3.4,
    '#FFFFFF',
    { opacity: '.35' },
  ) +
  ring(cx, cy, r * 0.34, label, 2.6) +
  dot(cx, cy, r * 0.07, INK);

export const beam = (x, y, spread, len, angle, color) => {
  const a = (angle * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const px = Math.cos(a);
  const py = Math.sin(a);
  const ex = x + dx * len;
  const ey = y + dy * len;
  return `<path d="M${num(x)},${num(y)}L${num(ex - px * spread)},${num(ey - py * spread)}L${num(ex + px * spread)},${num(ey + py * spread)}Z" fill="${color}" opacity=".55"/>`;
};

export const mirrorBall = (cx, cy, r) => {
  const grid =
    Array.from({ length: 5 }, (_, i) => {
      const y = cy - r + ((i + 1) * 2 * r) / 6;
      const half = Math.sqrt(Math.max(0, r * r - (y - cy) * (y - cy)));
      return `M${num(cx - half)},${num(y)}L${num(cx + half)},${num(y)}`;
    }).join('') +
    [-0.55, -0.2, 0.2, 0.55]
      .map(
        k =>
          `M${num(cx + r * k)},${num(cy - r * 0.9)}Q${num(cx + r * k * 1.3)},${num(cy)} ${num(cx + r * k)},${num(cy + r * 0.9)}`,
      )
      .join('');
  return (
    line(`M${num(cx)},${num(cy - r - 42)}L${num(cx)},${num(cy - r)}`, 3) +
    ring(cx, cy, r, '#CFD8E8', 3.4) +
    line(grid, 1.6, INK, { opacity: '.45' }) +
    soft(
      `M${num(cx - r * 0.7)},${num(cy - r * 0.3)}A${num(r * 0.8)},${num(r * 0.8)} 0 0 1 ${num(cx - r * 0.1)},${num(cy - r * 0.8)}L${num(cx - r * 0.35)},${num(cy - r * 0.2)}Z`,
      '#FFFFFF',
      { opacity: '.7' },
    ) +
    sparkle(cx - r - 10, cy - r * 0.6, 8, CREAM, 2) +
    sparkle(cx + r + 8, cy + r * 0.2, 7, CHEESE, 2) +
    sparkle(cx + r * 0.4, cy - r - 12, 5, PINK, 1.8)
  );
};

const eqBars = (top, x1, y) =>
  [0, 1, 2, 3, 4, 5]
    .map(i => {
      const h = [22, 36, 18, 44, 28, 38][i];
      const colors = [PINK, SKY, CHEESE, PINK, SKY, CHEESE];
      return shape(
        `M${x1 + i * 26},${num(y)}L${x1 + i * 26 + 18},${num(y)}L${x1 + i * 26 + 18},${num(y - h)}L${x1 + i * 26},${num(y - h)}Z`,
        colors[i],
        2.4,
      );
    })
    .join('');

export const tekWindow = (random, top) =>
  vinyl(125, top + 205, 66, CHEESE) +
  eqBars(top, 44, top + 282) +
  sparkle(48, top + 140, 6, CREAM, 1.8) +
  sparkle(200, top + 150, 5, CHEESE, 1.8);
