import { bun } from './bun.js';
import {
  CHEESE,
  CREAM,
  INK,
  PINK,
  SKY,
  curve,
  dot,
  drawn,
  line,
  seeded,
  shape,
  star,
  sticker,
} from './paint.js';

export const polaroid = () => {
  const random = seeded(37),
    frame = drawn(
      [
        [38, 26],
        [162, 26],
        [162, 174],
        [38, 174],
      ],
      random,
      9,
      1.3,
    ),
    photo = drawn(
      [
        [50, 38],
        [150, 38],
        [150, 138],
        [50, 138],
      ],
      random,
      10,
      0.8,
    ),
    tape = drawn(
      [
        [78, 17],
        [124, 20],
        [122, 35],
        [76, 32],
      ],
      random,
      8,
      0.8,
    ),
    heart = curve([
      [140, 152],
      [146, 147],
      [151, 152],
      [140, 164],
      [129, 152],
      [134, 147],
    ]),
    confetti = [
      [62, 52, PINK],
      [72, 70, CHEESE],
      [140, 96, SKY],
      [60, 104, '#9BD88F'],
      [96, 50, CREAM],
    ]
      .map(([x, y, color]) => dot(x, y, 3, color))
      .join('');
  return `<g transform="rotate(-7 100 100)">${[
    sticker(frame, CREAM),
    `<clipPath id="foto"><path d="${photo}"/></clipPath>`,
    `<g clip-path="url(#foto)"><rect x="40" y="30" width="120" height="120" fill="#2A3765"/>${confetti}${shape(curve(star(130, 60, 17, 7, 8)), '#FFF6C8', 2.4)}${bun(random, 98, 148, 80, 'grin')}</g>`,
    line(photo, 3),
    shape(tape, '#FFF3D6', 1.6, { opacity: '.85' }),
    line(
      curve(
        [
          [56, 157],
          [65, 152],
          [75, 159],
          [85, 153],
          [95, 158],
          [104, 154],
        ],
        false,
      ),
      2.8,
      INK,
      { opacity: '.55' },
    ),
    shape(heart, PINK, 2.4),
  ].join('')}</g>`;
};
