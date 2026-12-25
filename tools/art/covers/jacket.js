import { bun } from './bun.js';
import {
  CREAM,
  INK,
  ORANGE,
  ORANGE_DARK,
  SKY,
  curve,
  drawn,
  line,
  seeded,
  shape,
  sticker,
} from './paint.js';

export const jacket = () => {
  const random = seeded(51),
    body = drawn(
      [
        [80, 28],
        [44, 42],
        [30, 84],
        [18, 166],
        [44, 174],
        [54, 104],
        [56, 184],
        [144, 184],
        [146, 104],
        [156, 174],
        [182, 166],
        [170, 84],
        [156, 42],
        [120, 28],
        [100, 62],
      ],
      random,
      8,
      1.2,
    ),
    lining = drawn(
      [
        [76, 24],
        [124, 24],
        [100, 72],
      ],
      random,
      8,
      0.8,
    ),
    lapel = side =>
      drawn(
        [
          [100 - 20 * side, 28],
          [100, 62],
          [100 - 8 * side, 76],
          [100 - 32 * side, 40],
        ],
        random,
        7,
        0.8,
      ),
    cuff = side =>
      drawn(
        [
          [100 - 81 * side, 154],
          [100 - 54 * side, 160],
          [100 - 56 * side, 174],
          [100 - 82 * side, 166],
        ],
        random,
        6,
        0.8,
      ),
    hem = drawn(
      [
        [56, 172],
        [144, 172],
        [144, 184],
        [56, 184],
      ],
      random,
      8,
      0.8,
    ),
    pocket = drawn(
      [
        [57, 116],
        [93, 113],
        [94, 148],
        [58, 150],
      ],
      random,
      7,
      0.8,
    );
  return [
    shape(lining, SKY),
    sticker(body, ORANGE),
    line(
      curve(
        [
          [34, 110],
          [38, 124],
        ],
        false,
      ),
      2.4,
      INK,
      { opacity: '.3' },
    ),
    line(
      curve(
        [
          [166, 110],
          [162, 124],
        ],
        false,
      ),
      2.4,
      INK,
      { opacity: '.3' },
    ),
    shape(cuff(1), ORANGE_DARK, 3),
    shape(cuff(-1), ORANGE_DARK, 3),
    shape(hem, ORANGE_DARK, 3),
    `<path d="M100,76L100,172" fill="none" stroke="${CREAM}" stroke-width="7" stroke-dasharray="2.5 3.5"/>`,
    line('M100,76L100,172', 1.8),
    shape(lapel(1), CREAM, 3),
    shape(lapel(-1), CREAM, 3),
    shape(
      drawn(
        [
          [96, 88],
          [104, 88],
          [104, 100],
          [96, 100],
        ],
        random,
        4,
        0.5,
      ),
      CREAM,
      2.2,
    ),
    bun(random, 76, 123, 46, 'smile'),
    shape(pocket, ORANGE, 3),
    line(
      drawn(
        [
          [61, 120],
          [89, 118],
          [90, 144],
          [62, 146],
        ],
        random,
        7,
        0.6,
      ),
      1.8,
      CREAM,
      { 'stroke-dasharray': '3 4' },
    ),
    line(
      curve(
        [
          [114, 142],
          [140, 136],
        ],
        false,
      ),
      3.4,
    ),
  ].join('');
};
