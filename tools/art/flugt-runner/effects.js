import * as art from '../street.js';
import {
  CHEESE,
  CREAM,
  CRUST,
  DUST_LIGHT,
  INK,
  SMOKE,
  SMOKE_SHADE,
  curve,
  dot,
  drawn,
  line,
  num,
  oval,
  ring,
  seeded,
  shape,
  soft,
  star,
} from './paint.js';

const puff = (size, fade) => {
  const c = 40;
  const s = size;
  return (
    `<g opacity="${fade}">` +
    ring(c - s * 0.45, c + s * 0.25, s * 0.5, SMOKE, 2.4) +
    ring(c + s * 0.4, c + s * 0.2, s * 0.56, SMOKE, 2.4) +
    ring(c, c - s * 0.2, s * 0.64, SMOKE, 2.4) +
    soft(curve(oval(c - s * 0.2, c - s * 0.4, s * 0.22, s * 0.14, 10)), '#FFFFFF', {
      opacity: '.8',
    }) +
    `</g>`
  );
};

const dust = step => {
  const r = seeded(281 + step);
  const spread = 12 + step * 9;
  const size = 8 + step * 2.5;
  const fade = [0.95, 0.7, 0.4][step];
  return (
    `<g opacity="${fade}">` +
    [-1, 1]
      .map(
        side =>
          soft(art.blob(50 + side * spread, 38 - step * 3, size, size * 0.75, 4, r), DUST_LIGHT) +
          soft(
            art.blob(
              50 + side * (spread + size * 0.6),
              42 - step * 2,
              size * 0.6,
              size * 0.5,
              4,
              r,
            ),
            SMOKE_SHADE,
          ) +
          line(
            `M${num(50 + side * (spread - size * 0.6))},${num(30 - step * 3)}q${num(side * size * 0.5)},${num(-size * 0.4)} ${num(side * size)},0`,
            1.8,
            INK,
            { opacity: '.35' },
          ),
      )
      .join('') +
    `</g>`
  );
};

const crumb = kind => {
  const r = seeded(283 + kind);
  const color = [CRUST, '#F0AE55', CHEESE][kind];
  const points = [
    [
      [5, 9],
      [16, 4],
      [21, 14],
      [11, 21],
    ],
    [
      [4, 12],
      [12, 4],
      [21, 9],
      [18, 19],
      [8, 20],
    ],
    [
      [6, 6],
      [20, 8],
      [12, 20],
    ],
  ][kind];
  return shape(drawn(points, r, 6, 0.6), color, 2.4);
};

const sparkleFrame = big =>
  big
    ? shape(curve(star(25, 25, 22, 7, 4)), CHEESE, 2.8) +
      shape(curve(star(25, 25, 10, 3.6, 4)), CREAM, 1.6)
    : shape(curve(star(25, 25, 16, 5.6, 4, Math.PI / 4)), CHEESE, 2.6) +
      dot(25, 25, 4, CREAM) +
      shape(curve(star(41, 11, 6, 2.2, 4)), CREAM, 1.6);

export const effects = [
  ...[0, 1, 2].map(i => ({
    name: `pust-${i + 1}`,
    w: 0.8,
    h: 0.8,
    anchor: 'middle',
    draw: () => puff([14, 20, 25][i], [1, 0.9, 0.65][i]),
  })),
  ...[0, 1, 2].map(i => ({
    name: `stoev-${i + 1}`,
    w: 1,
    h: 0.5,
    anchor: 'feet',
    draw: () => dust(i),
  })),
  ...[0, 1, 2].map(i => ({
    name: `krumme-${i + 1}`,
    w: 0.25,
    h: 0.25,
    anchor: 'middle',
    draw: () => crumb(i),
  })),
  { name: 'gnist-1', w: 0.5, h: 0.5, anchor: 'middle', draw: () => sparkleFrame(true) },
  { name: 'gnist-2', w: 0.5, h: 0.5, anchor: 'middle', draw: () => sparkleFrame(false) },
];

const slice = () =>
  `<g transform="rotate(-12 35 35) translate(35 36) scale(1.22) translate(-26 -27)">` +
  `<path d="M4,40L44,40L44,10Z" fill="${CREAM}" stroke="${CREAM}" stroke-width="7" stroke-linejoin="round"/>` +
  art.cheeseSlice() +
  `</g>` +
  shape(curve(star(16, 16, 8, 2.8, 4)), CREAM, 1.8);

export const pickups = [{ name: 'skive', w: 0.7, h: 0.7, anchor: 'middle', draw: slice }];
