import { poly } from './castle-kit.js';
import { piece } from './host.js';
import { CHEESE, INK, LEAF, ORANGE, WOOD } from './paint.js';
import { box, dot, drawn, line, num, shape } from './shapes.js';

export const bridgeAndMoat = random =>
  shape(
    drawn(
      [
        [0, 730],
        [60, 726],
        [140, 732],
        [225, 728],
        [225, 760],
        [0, 760],
      ],
      random,
      22,
      1.8,
    ),
    'var(--himmel-1, #7CC8F2)',
    3.4,
  ) +
  shape(
    drawn(
      [
        [375, 728],
        [440, 733],
        [505, 726],
        [505, 760],
        [375, 760],
      ],
      random,
      22,
      1.8,
    ),
    'var(--himmel-1, #7CC8F2)',
    3.4,
  ) +
  line(
    'M20,744L58,744M70,754L120,754M150,742L196,742M392,742L430,742M446,752L490,752',
    2.6,
    '#FFFFFF',
    { opacity: '.8' },
  ) +
  [
    [92, 736],
    [122, 730],
    [150, 738],
  ]
    .map(([x, y], i) =>
      piece(
        `orm-${i + 2}`,
        shape(
          `M${x - 14},${num(y + 14)}A14,${i === 1 ? 22 : 16} 0 0 1 ${x + 14},${num(y + 14)}Z`,
          LEAF,
          2.8,
        ) +
          line(
            `M${x - 6},${num(y + 6)}L${x - 3},${num(y + 11)}M${x + 4},${num(y + 6)}L${x + 7},${num(y + 11)}`,
            1.8,
            INK,
            { opacity: '.4' },
          ),
      ),
    )
    .join('') +
  piece(
    'orm-1',
    shape(
      poly([
        [54, 746],
        [58, 730],
        [68, 724],
        [78, 730],
        [76, 746],
      ]),
      LEAF,
      3,
    ) +
      dot(66, 732, 2.4, INK) +
      line('M58,738Q64,741 70,738', 1.8) +
      shape(
        poly([
          [60, 726],
          [62, 718],
          [66, 726],
        ]),
        ORANGE,
        2,
      ),
  );

export const drawbridge = random =>
  shape(box(206, 748, 394, 760, random, 24, 1), WOOD, 3.2) +
  line(
    'M222,748L222,760M246,748L246,760M270,748L270,760M294,748L294,760M318,748L318,760M342,748L342,760M366,748L366,760M386,748L386,760',
    2,
    INK,
    { opacity: '.4' },
  ) +
  line('M228,574L206,744M372,574L394,744', 3.4, INK) +
  dot(228, 574, 5, CHEESE, { stroke: INK, 'stroke-width': '2.4' }) +
  dot(372, 574, 5, CHEESE, { stroke: INK, 'stroke-width': '2.4' });
