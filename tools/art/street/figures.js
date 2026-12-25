import { bun } from './bun.js';
import { poly } from './castle-kit.js';
import { CHEESE, CREAM, CRUST, INK, ORANGE, PINK, PLUM, SKY, WOOD } from './paint.js';
import { curve, dot, drawn, line, ring, seeded, shape, soft } from './shapes.js';

const shoe = (random, x, y) =>
  shape(
    drawn(
      [
        [x - 11, y - 2],
        [x + 13, y - 2],
        [x + 15, y + 11],
        [x - 13, y + 11],
      ],
      random,
      6,
      0.8,
    ),
    ORANGE,
    2.8,
  );

const standingLegs = (random, y) =>
  line(`M46,${y}L46,${y + 28}`, 6) +
  line(`M74,${y}L74,${y + 28}`, 6) +
  shoe(random, 46, y + 28) +
  shoe(random, 74, y + 28);

export const arm = (d, color = CRUST) => line(d, 8.4) + line(d, 4.6, color);

export const taellerFigure = () => {
  const r = seeded(151);
  const bunY = 118;
  const cap =
    shape(`M33,70Q33,36 60,36Q87,36 87,70Z`, SKY, 3.2) +
    line('M60,37L60,68M46,42Q50,56 48,68M74,42Q70,56 72,68', 2, INK, { opacity: '.3' }) +
    shape(
      drawn(
        [
          [34, 66],
          [64, 60],
          [106, 66],
          [108, 76],
          [66, 74],
          [36, 74],
        ],
        r,
        8,
        0.8,
      ),
      '#5BA8D8',
      3,
    ) +
    dot(60, 36, 3.6, CHEESE, { stroke: INK, 'stroke-width': '1.8' });
  const pencil =
    arm('M26,104Q14,98 12,86') +
    dot(11, 84, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' }) +
    `<g transform="rotate(-8 11 80)">${shape(
      poly([
        [8, 82],
        [14, 82],
        [14, 52],
        [8, 52],
      ]),
      CHEESE,
      2.4,
    )}${shape(
      poly([
        [8, 52],
        [14, 52],
        [11, 44],
      ]),
      CRUST,
      2,
    )}${shape(
      poly([
        [8, 82],
        [14, 82],
        [14, 86],
        [8, 86],
      ]),
      PINK,
      2,
    )}</g>`;
  const fascia =
    `<g transform="rotate(7 100 108)">` +
    shape(
      drawn(
        [
          [80, 82],
          [118, 82],
          [118, 134],
          [80, 134],
        ],
        r,
        14,
        0.8,
      ),
      WOOD,
      3,
    ) +
    shape(
      drawn(
        [
          [84, 90],
          [114, 90],
          [114, 130],
          [84, 130],
        ],
        r,
        12,
        0.6,
      ),
      CREAM,
      2.2,
    ) +
    line('M88,98L88,110M92,98L92,110M96,98L96,110M100,98L100,110M86,106L102,102', 2.2) +
    line('M88,118L88,126M92,118L92,126M96,118L96,126', 2.2) +
    shape(
      poly([
        [93, 78],
        [105, 78],
        [105, 88],
        [93, 88],
      ]),
      INK,
      2,
    ) +
    dot(99, 83, 2, CHEESE) +
    '</g>' +
    arm('M96,112Q92,118 90,120') +
    dot(90, 121, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' });
  return standingLegs(r, bunY - 2) + bun(r, 60, bunY, 78, 'look') + cap + pencil + fascia;
};

export const heroldFigure = () => {
  const r = seeded(157);
  const bunY = 118;
  const hat =
    shape(
      drawn(
        [
          [24, 70],
          [60, 62],
          [98, 70],
          [96, 78],
          [60, 74],
          [26, 78],
        ],
        r,
        8,
        0.8,
      ),
      PLUM,
      3,
    ) +
    shape(`M36,68Q38,34 62,34Q86,34 86,68Z`, PLUM, 3.2) +
    line('M38,60L84,60', 5, CHEESE) +
    line(
      curve(
        [
          [84, 44],
          [102, 18],
          [112, 6],
          [116, 18],
          [108, 40],
          [94, 54],
        ],
        false,
      ),
      5,
      INK,
    ) +
    shape(
      poly([
        [88, 46],
        [104, 22],
        [110, 8],
        [114, 18],
        [108, 38],
        [96, 52],
      ]),
      PINK,
      2.6,
    ) +
    line('M96,40L108,28M92,46L106,36M100,32L110,22', 1.8, INK, { opacity: '.5' });
  const hornParts =
    line('M12,86L12,62', 7, INK) +
    line('M12,86L12,62', 3.6, CHEESE) +
    shape(
      poly([
        [12, 68],
        [-1, 36],
        [25, 36],
      ]),
      CHEESE,
      3,
    ) +
    line('M-1,36L25,36', 3.4) +
    ring(12, 76, 4.2, CHEESE, 2.4) +
    soft(
      poly([
        [9, 58],
        [6, 44],
        [11, 44],
      ]),
      '#FFFFFF',
      { opacity: '.55' },
    );
  const trumpet =
    arm('M24,104Q17,100 17,88') + dot(17, 86, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' });
  const horn = `<g transform="translate(5 0)">${hornParts}</g>`;
  const wave =
    arm('M96,104Q108,96 110,84') + dot(110, 82, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' });
  return standingLegs(r, bunY - 2) + bun(r, 60, bunY, 78, 'grin') + hat + wave + trumpet + horn;
};
