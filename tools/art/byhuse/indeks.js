'use strict';
const shared = require('./parts.js');

const WALL = '#FFF9EE';
const TRIM = '#F3E2C6';
const ROOF = '#D2693F';
const GREEN = '#2E7D5B';
const MOSS = '#22302A';
const SHADE = '#8A4B00';
const TILE_SHADE = '#5A1E0A';
const CRATE = '#C99A6A';
const CRUMB = '#F0AE55';
const DIM = '#4A3324';
const HORN = '#FFE0A6';
const STOREY = 70;
const GABLE = 84;
const LIFT = 60;

const draw = (kit, r, top) => {
  const {
    INK,
    CREAM,
    CHEESE,
    ORANGE,
    PINK,
    WOOD,
    CRUST,
    num,
    box,
    drawn,
    poly,
    shape,
    soft,
    line,
    dot,
    ring,
    snowCap,
    piece,
    wall,
    cornice,
    windowFrame,
    door,
    board,
    sign,
    lights,
    awning,
    tags,
  } = kit;
  const { rect, tint, marks, tonedBox, plant, lamp, upperWindow } = shared(kit);
  const ground = top + 400;
  const base = top - STOREY * 2;
  const peak = base - GABLE;
  const pulley = base - 34;
  const wallFill = `var(--mur, ${WALL})`;
  const trimFill = `var(--mur-to, ${TRIM})`;
  const roofFill = `var(--tag, ${ROOF})`;

  const gable = (() => {
    const step = GABLE / 4,
      rise = k => base - GABLE + k * step,
      treads = [
        [12, 52, 3],
        [52, 92, 2],
        [92, 124, 1],
        [124, 196, 0],
        [196, 228, 1],
        [228, 268, 2],
        [268, 308, 3],
      ];
    return (
      shape(
        drawn(
          [
            [12, base + 4],
            ...treads.flatMap(([x1, x2, k]) => [
              [x1, rise(k)],
              [x2, rise(k)],
            ]),
            [308, base + 4],
          ],
          r,
          13,
          1.1,
        ),
        wallFill,
        3.6,
      ) +
      treads
        .map(([x1, x2, k]) =>
          snowCap(
            [
              [x1 - 2, rise(k) - 8],
              [x2 + 2, rise(k) - 8],
              [x2 + 2, rise(k) + 4],
              [x1 - 2, rise(k) + 4],
            ],
            r,
          ),
        )
        .join('')
    );
  })();

  const timber = d => line(d, 7.6) + line(d, 3.8, WOOD);

  const frame =
    timber(
      [
        [72, 6, 72, 39],
        [108, 6, 108, 60],
        [132, 6, 132, 80],
        [188, 6, 188, 80],
        [212, 6, 212, 60],
        [248, 6, 248, 39],
        [77, 9, 103, 41],
        [243, 9, 217, 41],
      ]
        .map(([x1, y1, x2, y2]) => `M${x1},${num(base - y1)}L${x2},${num(base - y2)}`)
        .join(''),
    ) + tonedBox(10, base - 6, 310, base + 7, r, 30, WOOD, INK, 0.12, 3);

  const hoist =
    dot(205, base - 31, 20, 'var(--lanterne-skaer, transparent)', { opacity: '.5' }) +
    line(`M160,${num(pulley + 7)}V${num(top - 56 - LIFT + 4)}`, 2.4) +
    line(`M184,${num(base - 51)}H205V${num(base - 43)}`, 3) +
    shape(box(197, base - 43, 213, base - 20, r, 8, 0.6), `var(--lanterne, ${HORN})`, 2.6) +
    line(`M194,${num(base - 43)}h22M199,${num(base - 19)}h12`, 3.2) +
    shape(box(152, base - 55, 168, base - 40, r, 8, 0.6), WOOD, 2.8) +
    shape(
      drawn(
        [
          [133, base - 51],
          [160, base - 71],
          [187, base - 51],
        ],
        r,
        10,
        0.8,
      ),
      roofFill,
      3,
    ) +
    snowCap(
      [
        [136, base - 58],
        [160, base - 76],
        [184, base - 58],
        [180, base - 52],
        [160, base - 66],
        [140, base - 52],
      ],
      r,
    ) +
    ring(160, pulley, 7.5, CHEESE, 2.6) +
    dot(160, pulley, 2.6, INK);

  const hatch = (y, open) =>
    soft(rect(127, y - 5, 193, y + 52), trimFill) +
    shape(box(132, y, 188, y + 52, r, 18, 0.8), open ? `var(--luge, ${DIM})` : GREEN, 3) +
    (open
      ? shape(
          drawn(
            [
              [140, y + 51],
              [139, y + 33],
              [145, y + 24],
              [152, y + 27],
              [159, y + 23],
              [163, y + 33],
              [162, y + 51],
            ],
            r,
            7,
            0.7,
          ),
          TRIM,
          2.4,
        ) +
        line(`M144,${num(y + 38)}h14`, 2.2, ORANGE) +
        [
          [121, 132, 1],
          [199, 188, -1],
        ]
          .map(
            ([x1, x2, lean]) =>
              shape(
                poly([
                  [x1, y + 4],
                  [x2, y],
                  [x2, y + 52],
                  [x1, y + 48],
                ]),
                GREEN,
                2.8,
              ) + marks(`M${x1 + lean * 5},${num(y + 9)}V${num(y + 45)}`, MOSS, 0.5, 2.2),
          )
          .join('')
      : soft(rect(158, y + 2, 162, y + 50), `var(--luge, ${DIM})`) +
        line(`M160,${num(y + 1)}V${num(y + 51)}`, 2.2) +
        marks(
          `M137,${num(y + 46)}L154,${num(y + 7)}M183,${num(y + 46)}L166,${num(y + 7)}`,
          MOSS,
          0.5,
          2.4,
        ) +
        line(
          `M133,${num(y + 9)}h11M133,${num(y + 43)}h11M187,${num(y + 9)}h-11M187,${num(y + 43)}h-11`,
          2.4,
        )) +
    shape(box(126, y + 52, 194, y + 59, r, 16, 0.6), trimFill, 2.6);

  const shutter = (x, y, h) =>
    shape(box(x, y - 2, x + 13, y + h + 2, r, 14, 0.6), GREEN, 2.6) +
    marks(
      `M${x + 3},${num(y + h * 0.3)}h7M${x + 3},${num(y + h * 0.5)}h7M${x + 3},${num(y + h * 0.7)}h7`,
      MOSS,
      0.5,
      2.2,
    );

  const blind = (x, y) =>
    soft(rect(x + 1.5, y + 1.5, x + 38.5, y + 19), CHEESE) +
    line(`M${x},${num(y + 19)}h40M${x + 20},${num(y + 19)}v6`, 2.2) +
    dot(x + 20, y + 26.5, 2.4, INK);

  const bay = (x, y, life, shut = false) =>
    shut
      ? shape(box(x, y - 2, x + 20, y + 46, r, 14, 0.6), GREEN, 2.6) +
        shape(box(x + 20, y - 2, x + 40, y + 46, r, 14, 0.6), GREEN, 2.6) +
        marks(
          `M${x + 4},${num(y + 40)}L${x + 16},${num(y + 4)}M${x + 36},${num(y + 40)}L${x + 24},${num(y + 4)}`,
          MOSS,
          0.5,
          2.2,
        ) +
        shape(box(x - 5, y + 44, x + 45, y + 51, r, 16, 0.6), trimFill, 2.6)
      : upperWindow(r, x, y, 40, 44, { life }) + shutter(x - 15, y, 44) + shutter(x + 42, y, 44);

  const storeys =
    shape(box(12, base - 2, 308, top + 6, r, 40, 1.6), wallFill, 3.6) +
    tint(rect(14, base + 7, 306, base + 15), SHADE, 0.16) +
    tint(rect(294, base + 15, 306.4, top - 6), SHADE, 0.1) +
    soft(rect(13.6, top - STOREY - 3, 306.4, top - STOREY + 3), trimFill) +
    marks(`M14,${num(top - STOREY + 3)}H306`, SHADE, 0.3, 2) +
    hatch(top - 62, false) +
    hatch(top - 130, true) +
    bay(44, top - 59, '', true) +
    bay(236, top - 59, lamp(266, top - 15, 1.05)) +
    bay(44, top - 127, blind(44, top - 127)) +
    bay(236, top - 127, plant(r, 265, top - 83, 1.05));

  const vane = (() => {
    const zig = `M132,${num(peak - 32)}L146,${num(peak - 44)}L158,${num(peak - 36)}L182,${num(peak - 56)}`;
    return (
      piece(
        'stang',
        line(`M160,${num(peak + 2)}L160,${num(peak - 40)}`, 4) +
          ring(160, peak - 6, 4.6, CHEESE, 2.4),
        { o: [160, peak] },
      ) +
      piece(
        'fane',
        line(zig, 8.4) +
          line(zig, 4.4, ORANGE) +
          shape(
            poly([
              [189.7, peak - 62.4],
              [186.5, peak - 50.6],
              [177.5, peak - 61.4],
            ]),
            ORANGE,
            2.6,
          ) +
          ring(160, peak - 40, 4.4, CHEESE, 2.4),
        { o: [160, peak - 40] },
      )
    );
  })();

  const basket = (() => {
    const y = top - 56;
    return (
      line(`M160,${num(y - LIFT - 2)}V${num(y)}`, 2.4) +
      line(`M182,${num(y + 17)}L191,${num(y + 22)}`, 2) +
      shape(
        drawn(
          [
            [188, y + 20],
            [214, y + 16],
            [218, y + 43],
            [192, y + 47],
          ],
          r,
          9,
          0.7,
        ),
        PINK,
        2.6,
      ) +
      dot(195, y + 25, 2.8, CREAM) +
      line(`M197,${num(y + 33.5)}l14,-2M198,${num(y + 40)}l9,-1.3`, 2.2, INK, { opacity: '.55' }) +
      shape(`M143,${num(y + 15)}a8.5,8.5 0 0 1 17,0Z`, CRUMB, 2.4) +
      shape(`M159,${num(y + 15)}a8.5,8.5 0 0 1 17,0Z`, CRUMB, 2.4) +
      line(`M141,${num(y + 15)}Q160,${num(y - 19)} 179,${num(y + 15)}`, 3.2) +
      shape(
        drawn(
          [
            [137, y + 14],
            [183, y + 14],
            [178, y + 42],
            [142, y + 42],
          ],
          r,
          10,
          0.8,
        ),
        CRUST,
        3,
      ) +
      line(`M141,${num(y + 23)}h38M143,${num(y + 32)}h34`, 2.2, INK, { opacity: '.4' })
    );
  })();

  const shedTop = top + 214;
  const shed =
    shape(
      drawn(
        [
          [-48, ground],
          [-48, shedTop + 36],
          [14, shedTop + 10],
          [14, ground],
        ],
        r,
        30,
        1.2,
      ),
      wallFill,
      3.4,
    ) +
    tint(rect(-46.5, ground - 26, 12, ground - 1.5), SHADE, 0.16) +
    shape(box(-34, ground - 84, 4, ground, r, 22, 0.9), GREEN, 3) +
    marks(
      `M-21,${num(ground - 82)}V${num(ground - 2)}M-9,${num(ground - 82)}V${num(ground - 2)}M-32,${num(ground - 12)}L2,${num(ground - 70)}`,
      MOSS,
      0.5,
      2.4,
    ) +
    line(`M-33,${num(ground - 66)}h9M-33,${num(ground - 20)}h9`, 2.4) +
    shape(
      drawn(
        [
          [-58, shedTop + 30],
          [16, shedTop - 1],
          [16, shedTop + 13],
          [-58, shedTop + 44],
        ],
        r,
        16,
        0.9,
      ),
      roofFill,
      3.2,
    ) +
    marks(
      `M-40,${num(shedTop + 26)}v9M-22,${num(shedTop + 19)}v9M-4,${num(shedTop + 11)}v9`,
      TILE_SHADE,
      0.4,
      2.2,
    ) +
    snowCap(
      [
        [-56, shedTop + 24],
        [14, shedTop - 6],
        [14, shedTop + 2],
        [-56, shedTop + 32],
      ],
      r,
    );

  const barrel = (x, w, h) =>
    shape(
      `M${x + 3},${num(ground - 1)}Q${x - 3},${num(ground - h / 2)} ${x + 3},${num(ground - h)}H${x + w - 3}Q${x + w + 3},${num(ground - h / 2)} ${x + w - 3},${num(ground - 1)}Z`,
      WOOD,
      2.8,
    ) +
    line(
      `M${x + 1},${num(ground - h * 0.72)}h${w - 2}M${x + 1},${num(ground - h * 0.3)}h${w - 2}`,
      2.4,
    );

  const crate = (x, y, w, h) =>
    shape(box(x, y - h, x + w, y, r, 14, 0.8), CRATE, 2.8) +
    line(`M${x + 3},${num(y - 3)}L${x + w - 3},${num(y - h + 3)}`, 2.2, INK, { opacity: '.4' }) +
    line(`M${x + 1},${num(y - h + 7)}h${w - 2}`, 2, INK, { opacity: '.4' });

  const goods =
    crate(312, ground, 38, 36) +
    crate(318, ground - 36, 26, 24) +
    barrel(350, 22, 34) +
    line(`M344,${num(ground - 50)}l6,7`, 2) +
    shape(
      drawn(
        [
          [348, ground - 44],
          [364, ground - 47],
          [366, ground - 30],
          [350, ground - 27],
        ],
        r,
        7,
        0.6,
      ),
      CHEESE,
      2.2,
    ) +
    dot(352.5, ground - 40.5, 2, CREAM);

  return (
    shed +
    barrel(-60, 24, 38) +
    goods +
    storeys +
    gable +
    frame +
    hoist +
    wall(r, top, WALL) +
    tint(rect(14, top + 16, 306, top + 27), SHADE, 0.14) +
    tint(rect(294, top + 27, 306.4, top + 374), SHADE, 0.08) +
    tint(rect(13.5, top + 374, 306.5, ground - 1.5), SHADE, 0.16) +
    cornice(r, top, TRIM, 'mur-to') +
    windowFrame(r, top, tags(r, top)) +
    awning(r, top, CHEESE, CREAM) +
    door(r, top, WOOD) +
    lights(r, top) +
    board(r, top) +
    sign(r, top) +
    vane +
    piece('kurv', basket, { o: [160, pulley] })
  );
};

module.exports = {
  id: 'indeks',
  seed: 53,
  roof: 284,
  head: 8,
  side: 60,
  draw,
};
