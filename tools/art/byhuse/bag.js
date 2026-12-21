'use strict';
const shared = require('./parts.js');

const WALL = '#FF8F67';
const ROOF = '#D2693F';
const BRICK = '#B9583A';
const SHADE = '#5A1E0A';
const FLOUR = '#F3E2C6';
const EMBER = '#DE5A1E';

const draw = (kit, r, top) => {
  const {
    INK,
    CREAM,
    CHEESE,
    ORANGE,
    ORANGE_DARK,
    PINK,
    WOOD,
    CRUST,
    num,
    box,
    drawn,
    curve,
    wobble,
    oval,
    shape,
    soft,
    line,
    dot,
    ring,
    snowCap,
    puff,
    piece,
    wall,
    cornice,
    windowFrame,
    door,
    board,
    sign,
    lights,
    awning,
    shelves,
  } = kit;
  const { rect, arch, tint, marks, tonedBox, brickCourses, tileRows, curtain, upperWindow } =
    shared(kit);
  const ground = top + 400;
  const wallFill = `var(--mur, ${WALL})`;
  const roofFill = `var(--tag, ${ROOF})`;
  const brickFill = `var(--mur-to, ${BRICK})`;

  const chimney =
    shape(box(322, top - 136, 366, top + 230, r, 30, 1.1), brickFill, 3.4) +
    tint(rect(354, top - 134, 364.5, top + 228), SHADE, 0.16) +
    marks(brickCourses(325, top - 126, 353, top + 196, 11, r, 0.42), SHADE, 0.36, 2.2) +
    shape(box(324, top - 162, 337, top - 148, r, 10, 0.6), roofFill, 2.6) +
    shape(box(347, top - 162, 360, top - 148, r, 10, 0.6), roofFill, 2.6) +
    tonedBox(315, top - 150, 373, top - 135, r, 18, brickFill, SHADE, 0.24, 3.2) +
    snowCap(
      [
        [313, top - 155],
        [375, top - 155],
        [375, top - 145],
        [313, top - 145],
      ],
      r,
    ) +
    shape(
      drawn(
        [
          [306, ground],
          [306, top + 200],
          [378, top + 238],
          [378, ground],
        ],
        r,
        26,
        1.1,
      ),
      brickFill,
      3.4,
    ) +
    marks(brickCourses(309, top + 250, 336, top + 310, 4, r, 0.55), SHADE, 0.36, 2.2) +
    shape(
      drawn(
        [
          [300, top + 186],
          [384, top + 231],
          [384, top + 245],
          [300, top + 200],
        ],
        r,
        16,
        0.9,
      ),
      roofFill,
      3.2,
    ) +
    snowCap(
      [
        [304, top + 181],
        [384, top + 224],
        [384, top + 233],
        [304, top + 190],
      ],
      r,
    );

  const smoke = [
    [340, top - 176, 9],
    [350, top - 197, 12],
    [362, top - 223, 14.5],
  ]
    .map(([x, y, radius], i) => piece(`roeg-${i + 1}`, puff(x, y, radius, r), { o: [x, y] }))
    .join('');

  const oven =
    soft(arch(335, ground - 84, 42, 83), 'var(--ovn-skaer, transparent)', { opacity: '.5' }) +
    tint(arch(337, ground - 68, 39, 56), SHADE, 0.3) +
    shape(arch(341, ground - 63, 31, 51), `var(--ovn, ${EMBER})`, 3) +
    soft(
      `M345.5,${num(ground - 13)}Q344.5,${num(ground - 31)} 350.5,${num(ground - 28)}Q353.5,${num(ground - 45)} 358.5,${num(ground - 31)}Q365.5,${num(ground - 38)} 367.5,${num(ground - 13)}Z`,
      `var(--ovn-ild, ${CHEESE})`,
    ) +
    piece(
      'ovn',
      soft(
        `M350.5,${num(ground - 13)}Q350.5,${num(ground - 25)} 354.5,${num(ground - 23)}Q356.5,${num(ground - 34)} 360.5,${num(ground - 23)}Q363.5,${num(ground - 25)} 363.5,${num(ground - 13)}Z`,
        CREAM,
      ),
    );

  const roof =
    shape(
      drawn(
        [
          [-10, top + 4],
          [-3, top - 56],
          [38, top - 122],
          [282, top - 122],
          [323, top - 56],
          [330, top + 4],
        ],
        r,
        22,
        1.6,
      ),
      roofFill,
      3.6,
    ) +
    marks(
      tileRows(
        [
          [46, 274, top - 102],
          [26, 294, top - 78],
          [6, 314, top - 52],
          [0, 320, top - 26],
        ],
        r,
        0.66,
        [112, 208],
      ),
      SHADE,
      0.36,
      2.4,
    ) +
    tonedBox(31, top - 131, 289, top - 118, r, 30, roofFill, SHADE, 0.2, 3.2) +
    snowCap(
      [
        [28, top - 137],
        [292, top - 137],
        [294, top - 124],
        [26, top - 124],
      ],
      r,
    );

  const dormer =
    shape(box(128, top - 86, 192, top - 12, r, 16, 1), wallFill, 3.2) +
    upperWindow(r, 140, top - 74, 40, 38, { life: curtain(141.5, top - 72.5, 37, 35) }) +
    shape(box(134, top - 37, 186, top - 24, r, 14, 0.6), WOOD, 2.4) +
    dot(144, top - 39, 4, ORANGE) +
    dot(160, top - 40, 4, PINK) +
    dot(176, top - 39, 4, CHEESE) +
    shape(
      drawn(
        [
          [114, top - 80],
          [160, top - 114],
          [206, top - 80],
        ],
        r,
        12,
        1.2,
      ),
      roofFill,
      3.2,
    ) +
    snowCap(
      [
        [120, top - 90],
        [160, top - 120],
        [200, top - 90],
        [195, top - 82],
        [160, top - 107],
        [125, top - 82],
      ],
      r,
    );

  const body =
    wall(r, top, WALL) +
    tint(rect(14, top + 16, 306, top + 27), SHADE, 0.17) +
    tint(rect(294, top + 27, 306, top + 374), SHADE, 0.1) +
    tint(rect(13.5, top + 374, 306.5, ground - 1.5), SHADE, 0.3);

  const bracket =
    line(`M13,${num(top + 34)}V${num(top + 88)}`, 5) +
    line(
      `M13,${num(top + 42)}H-50q-9,0 -9,-8q0,-7 7,-7q5,0 5,5M13,${num(top + 84)}Q-16,${num(top + 80)} -26,${num(top + 43)}`,
      3.6,
    );

  const kringle = (() => {
    const cx = -26,
      cy = top + 99,
      d = `M${cx - 14},${num(cy + 22)}C${cx - 5},${num(cy + 3)} ${cx + 31},${num(cy + 10)} ${cx + 27},${num(cy - 10)}C${cx + 24},${num(cy - 28)} ${cx + 3},${num(cy - 25)} ${cx},${num(cy - 8)}C${cx - 3},${num(cy - 25)} ${cx - 24},${num(cy - 28)} ${cx - 27},${num(cy - 10)}C${cx - 31},${num(cy + 10)} ${cx + 5},${num(cy + 3)} ${cx + 14},${num(cy + 22)}`;
    return piece(
      'kringle',
      line(
        `M${cx - 10},${num(top + 42)}V${num(top + 56)}M${cx + 10},${num(top + 42)}V${num(top + 56)}`,
        2.4,
      ) +
        shape(
          `M${cx - 15},${num(top + 71)}L${cx - 18},${num(top + 55)}L${cx - 8},${num(top + 62)}L${cx},${num(top + 51)}L${cx + 8},${num(top + 62)}L${cx + 18},${num(top + 55)}L${cx + 15},${num(top + 71)}Z`,
          CHEESE,
          2.6,
        ) +
        line(d, 11.5) +
        line(d, 6.2, CHEESE),
      { o: [cx, top + 42] },
    );
  })();

  const sack = (x, w, h, lean) =>
    `<g transform="rotate(${lean} ${num(x + w / 2)} ${num(ground)})">` +
    shape(
      drawn(
        [
          [x + 1, ground - 1],
          [x - 1, ground - h * 0.55],
          [x + 3, ground - h + 4],
          [x + w * 0.3, ground - h + 2],
          [x + w * 0.5, ground - h - 4],
          [x + w * 0.7, ground - h + 2],
          [x + w - 3, ground - h + 4],
          [x + w + 1, ground - h * 0.55],
          [x + w - 1, ground - 1],
        ],
        r,
        9,
        0.8,
      ),
      FLOUR,
      2.6,
    ) +
    line(
      `M${num(x + w * 0.28)},${num(ground - h + 5)}Q${num(x + w * 0.5)},${num(ground - h + 9)} ${num(x + w * 0.72)},${num(ground - h + 5)}`,
      2,
    ) +
    line(
      `M${num(x + 6)},${num(ground - h * 0.42)}h${num(w - 12)}M${num(x + 6)},${num(ground - h * 0.3)}h${num(w - 12)}`,
      2.2,
      ORANGE,
    ) +
    '</g>';

  const bike = (() => {
    const frame = `M14,${num(ground - 17)}L2,${num(ground - 50)}L-5,${num(ground - 19)}ZM-5,${num(ground - 19)}L-22,${num(ground - 27)}M1,${num(ground - 44)}L-19,${num(ground - 38)}M-19,${num(ground - 34)}L-15,${num(ground - 68)}M-24,${num(ground - 67)}L-8,${num(ground - 70)}`,
      loaf = (x1, y1, x2, y2) => {
        const d = `M${x1},${num(y1)}L${x2},${num(y2)}`;
        return line(d, 10) + line(d, 5.6, CRUST);
      };
    return (
      ring(-43, ground - 13, 12.5, CREAM, 3.4) +
      dot(-43, ground - 13, 3, INK) +
      ring(14, ground - 17, 16.5, CREAM, 3.4) +
      dot(14, ground - 17, 3, INK) +
      line(frame, 7.4) +
      line(frame, 3.4, ORANGE_DARK) +
      line(`M-6,${num(ground - 52)}H10`, 6.4) +
      loaf(-50, ground - 46, -56, ground - 72) +
      loaf(-39, ground - 46, -41, ground - 77) +
      shape(curve(wobble(oval(-29, ground - 55, 9.5, 9, 12), r, 0.8)), '#F0AE55', 2.4) +
      shape(
        drawn(
          [
            [-61, ground - 53],
            [-20, ground - 53],
            [-23, ground - 23],
            [-58, ground - 23],
          ],
          r,
          14,
          0.9,
        ),
        WOOD,
        3,
      ) +
      line(`M-58,${num(ground - 43)}H-22M-57,${num(ground - 33)}H-23`, 2, INK, { opacity: '.4' })
    );
  })();

  return (
    chimney +
    smoke +
    oven +
    roof +
    dormer +
    body +
    cornice(r, top, ROOF) +
    windowFrame(r, top, shelves(r, top)) +
    awning(r, top, ORANGE, CREAM) +
    door(r, top, WOOD) +
    lights(r, top) +
    board(r, top) +
    sign(r, top) +
    bracket +
    kringle +
    sack(312, 27, 39, 3) +
    sack(297, 23, 26, -4) +
    bike
  );
};

module.exports = {
  id: 'bag',
  seed: 83,
  roof: 162,
  head: 4,
  side: 60,
  draw,
};
