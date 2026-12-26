import { CREAM, INK, PAPER } from './paint.js';
import {
  box,
  curve,
  dot,
  drawn,
  line,
  num,
  oval,
  plate,
  ring,
  seeded,
  shape,
  soft,
  wobble,
} from './shapes.js';

export const stripes = (x1, y1, x2, y2, count, a, b) =>
  Array.from({ length: count }, (_, i) => {
    const w = (x2 - x1) / count;
    const sx = x1 + i * w;
    return `<path d="M${num(sx)},${num(y1)}L${num(sx + w)},${num(y1)}L${num(sx + w + 4)},${num(y2)}L${num(sx + 4)},${num(y2)}Z" fill="${i % 2 ? b : a}"/>`;
  }).join('');

export const awning = (random, top, a, b) => {
  const y1 = top + 110;
  const y2 = top + 150;
  return (
    `<g>${stripes(22, y1, 226, y2, 7, a, b)}</g>` +
    line(
      drawn(
        [
          [22, y1],
          [226, y1],
          [230, y2],
          [18, y2],
        ],
        random,
        10,
        1.3,
      ),
      3.4,
    ) +
    Array.from({ length: 7 }, (_, i) => {
      const cx = 18 + 212 / 14 + (i * 212) / 7;
      return `<path d="M${num(cx - 212 / 14)},${num(y2)}A${num(212 / 14)},9 0 0 0 ${num(cx + 212 / 14)},${num(y2)}Z" fill="${i % 2 ? b : a}" stroke="${INK}" stroke-width="3"/>`;
    }).join('')
  );
};

export const wall = (random, top, color) =>
  shape(box(12, top, 308, top + 400, random, 34, 1.8), `var(--mur, ${color})`, 3.6);

export const cornice = (random, top, color, tone = 'tag') =>
  shape(box(4, top - 8, 316, top + 16, random, 30, 1.2), `var(--${tone}, ${color})`, 3.4);

export const windowFrame = (random, top, props = '', panes = 'transom') => {
  const y1 = top + 118;
  const y2 = top + 286;
  return (
    shape(box(36, y1, 214, y2, random, 28, 1.2), 'var(--glas, #DDEFF8)', 3.4) +
    props +
    (panes === 'grid'
      ? line(
          `M125,${num(y1)}L125,${num(y2)}M36,${num(top + 174)}L214,${num(top + 174)}M36,${num(top + 230)}L214,${num(top + 230)}`,
          3,
        )
      : line(`M36,${num(top + 152)}L214,${num(top + 152)}`, 3)) +
    line(`M48,${num(y1 + 10)}L48,${num(top + 144)}`, 3, '#FFFFFF', { opacity: '.6' }) +
    shape(box(28, y2, 222, y2 + 12, random, 30, 1), 'var(--karm, #F3E2C6)', 3)
  );
};

export const door = (random, top, color, fan = true) => {
  const y1 = top + 200;
  const y2 = top + 400;
  return (
    (fan
      ? `<path d="M228,${num(y1)}A32,30 0 0 1 292,${num(y1)}Z" fill="var(--glas, #DDEFF8)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>` +
        line(
          `M260,${num(y1)}L260,${num(y1 - 26)}M240,${num(y1)}L248,${num(y1 - 20)}M280,${num(y1)}L272,${num(y1 - 20)}`,
          2.4,
        )
      : '') +
    shape(box(228, y1, 292, y2, random, 30, 1.4), 'var(--entre, #2A1C14)', 3.4) +
    soft(
      `M236,${num(y1 + 8)}L284,${num(y1 + 8)}L284,${num(y2)}L236,${num(y2)}Z`,
      'var(--entre-lys, #4A3324)',
      {
        opacity: '.8',
      },
    )
  );
};

export const leaf = () => {
  const random = seeded(89);
  return (
    shape(box(3, 3, 61, 197, random, 30, 1.2), 'var(--doer, #8A5A3A)', 3.4) +
    line(box(14, 18, 50, 88, random, 24, 0.8), 2.2, INK, { opacity: '.45' }) +
    line(box(14, 106, 50, 184, random, 24, 0.8), 2.2, INK, { opacity: '.45' }) +
    ring(53, 100, 4, CREAM, 2.4)
  );
};

export const board = (random, top) =>
  plate(box(36, top + 302, 214, top + 388, random, 26, 1.3), CREAM, random);

export const sign = (random, top) =>
  line(`M70,${num(top + 14)}L70,${num(top + 30)}M250,${num(top + 14)}L250,${num(top + 30)}`, 2.6) +
  dot(70, top + 14, 3.4, INK) +
  dot(250, top + 14, 3.4, INK) +
  `<g transform="rotate(-1.4 160 ${num(top + 67)})">${plate(box(28, top + 28, 292, top + 106, random, 28, 1.4), PAPER, random)}</g>`;

export const puff = (x, y, r, random) =>
  `<path d="${curve(wobble(oval(x, y, r * 1.2, r, 16), random, 1.4))}" fill="var(--roeg, ${CREAM})" stroke="var(--roeg-kant, ${INK})" stroke-width="2.6" opacity=".92"/>`;
