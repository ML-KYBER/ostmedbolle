'use strict';
const shared = require('./parts.js');

const WALL = '#FFB43F';
const STONE = '#FFF3D6';
const COPPER = '#7CC2A6';
const SEAM = '#1F5A41';
const SHADE = '#8A4B00';
const BOARD = '#33241A';
const STOREY = 140;
const SPIRE_TOP = 204;

const draw = (kit, r, top) => {
  const {
    INK,
    CREAM,
    CHEESE,
    ORANGE,
    LEAF,
    WOOD,
    num,
    box,
    drawn,
    curve,
    wobble,
    oval,
    poly,
    shape,
    soft,
    line,
    dot,
    ring,
    snowCap,
    piece,
    cornice,
    windowFrame,
    door,
    board,
    sign,
    lights,
    ticker,
  } = kit;
  const { GLASS, rect, arch, tint, marks, tonedBox, curtain, plant, lamp, upperWindow } =
    shared(kit);
  const ground = top + 400;
  const upper = top - STOREY;
  const parapet = upper - 36;
  const ridge = upper - 82;
  const wallFill = `var(--mur, ${WALL})`;
  const stoneFill = `var(--mur-to, ${STONE})`;
  const roofFill = `var(--tag, ${COPPER})`;

  const spire = (() => {
    const y0 = ridge - 14,
      y1 = y0 - 92,
      bands = 7,
      step = (y0 - y1) / bands,
      level = i => y0 - Math.min(i, bands) * step,
      half = i => 2.2 + 15.6 * Math.pow(1 - Math.min(i, bands) / bands, 0.85),
      left = [],
      right = [];
    for (let i = 0; i <= bands; i++) {
      left.push([160 - half(i), level(i)]);
      right.unshift([160 + half(i), level(i)]);
      if (i < bands) {
        left.push([160 - half(i + 0.5) - 2.2, level(i + 0.5)]);
        right.unshift([160 + half(i + 0.5) + 2.2, level(i + 0.5)]);
      }
    }
    const twist = Array.from(
      { length: bands },
      (_, i) =>
        `M${num(160 - half(i) - 1)},${num(level(i))}L${num(160 + half(i + 1) + 1)},${num(level(i + 1))}`,
    )
      .slice(1)
      .join('');
    const strands = [0, 2, 4, 6]
      .map(k =>
        poly([
          [160 - half(k), level(k)],
          [160 + half(k + 1), level(k + 1)],
          [160 + half(k + 2), level(k + 2)],
          [160 - half(k + 1), level(k + 1)],
        ]),
      )
      .join('');
    return (
      line(`M160,${num(y1 - 6)}V${num(y1 - 20)}`, 3.2) +
      shape(curve([...left, ...right]), roofFill, 3.2) +
      tint(strands, SEAM, 0.34) +
      line(twist, 2.4) +
      ring(160, y1 - 5, 6.4, CHEESE, 2.6) +
      shape(box(144, ridge - 16, 176, ridge + 4, r, 12, 0.8), stoneFill, 3) +
      line(`M141,${num(ridge - 16)}H179`, 3.6)
    );
  })();

  const roof =
    shape(
      drawn(
        [
          [4, upper - 30],
          [40, ridge],
          [280, ridge],
          [316, upper - 30],
        ],
        r,
        26,
        1.4,
      ),
      roofFill,
      3.6,
    ) +
    marks(
      [28, 52, 76, 244, 268, 292]
        .map(x => `M${num(160 + (x - 160) * 0.8)},${num(ridge + 4)}L${num(x)},${num(upper - 34)}`)
        .join(''),
      SEAM,
      0.5,
      2,
    ) +
    snowCap(
      [
        [44, ridge - 7],
        [276, ridge - 7],
        [281, ridge + 5],
        [39, ridge + 5],
      ],
      r,
    );

  const dormers = [56, 104, 216, 264]
    .map(
      cx =>
        shape(box(cx - 11, parapet - 26, cx + 11, parapet + 2, r, 12, 0.6), stoneFill, 2.6) +
        shape(rect(cx - 5.5, parapet - 20, cx + 5.5, parapet - 5), GLASS, 2) +
        shape(
          poly([
            [cx - 16, parapet - 23],
            [cx, parapet - 39],
            [cx + 16, parapet - 23],
          ]),
          roofFill,
          2.6,
        ),
    )
    .join('');

  const clock = [160, upper - 40];
  const pediment =
    ring(16, parapet - 8, 7, stoneFill, 2.6) +
    ring(304, parapet - 8, 7, stoneFill, 2.6) +
    shape(
      drawn(
        [
          [2, upper + 4],
          [2, parapet],
          [74, parapet],
          [160, upper - 76],
          [246, parapet],
          [318, parapet],
          [318, upper + 4],
        ],
        r,
        22,
        1.6,
      ),
      stoneFill,
      3.6,
    ) +
    snowCap(
      [
        [66, parapet - 8],
        [160, upper - 84],
        [254, parapet - 8],
        [246, parapet + 4],
        [160, upper - 68],
        [74, parapet + 4],
      ],
      r,
    ) +
    dot(clock[0], clock[1], 27, 'var(--ur-skaer, transparent)', { opacity: '.6' }) +
    ring(clock[0], clock[1], 21, `var(--ur, ${CREAM})`, 3.4) +
    line(
      `M160,${num(clock[1] - 17)}v4M160,${num(clock[1] + 13)}v4M143,${num(clock[1])}h4M173,${num(clock[1])}h4`,
      2,
    ) +
    piece('viser-t', line(`M160,${num(clock[1])}L169.5,${num(clock[1] + 5.5)}`, 3.2), {
      o: clock,
    }) +
    piece(
      'viser-m',
      line(`M160,${num(clock[1])}V${num(clock[1] - 14)}`, 3.2) + dot(160, clock[1], 2.6, INK),
      { o: clock },
    );

  const topiary = x =>
    line(`M${x},${num(ground - 18)}V${num(ground - 40)}`, 3.4) +
    shape(curve(wobble(oval(x, ground - 50, 15, 14, 14), r, 1.2)), LEAF, 2.8) +
    shape(curve(wobble(oval(x, ground - 73, 9.5, 9, 12), r, 0.9)), LEAF, 2.6) +
    shape(`M${x - 12},${num(ground - 20)}h24l-3,19h-18Z`, stoneFill, 2.6);

  const wing = side => {
    const x1 = side < 0 ? -48 : 306,
      x2 = side < 0 ? 14 : 368,
      cx = (x1 + x2) / 2,
      wingTop = top - 96,
      eave = side < 0 ? x1 - 8 : x2 + 8,
      hip = side < 0 ? x1 + 6 : x2 - 6,
      inner = side < 0 ? x2 : x1;
    return (
      shape(
        drawn(
          [
            [eave, wingTop + 4],
            [hip, wingTop - 32],
            [inner, wingTop - 32],
            [inner, wingTop + 4],
          ],
          r,
          20,
          1.2,
        ),
        roofFill,
        3.4,
      ) +
      marks(
        [0.3, 0.62]
          .map(
            k =>
              `M${num(hip + (inner - hip) * k)},${num(wingTop - 28)}L${num(eave + (inner - eave) * k)},${num(wingTop)}`,
          )
          .join(''),
        SEAM,
        0.5,
        2,
      ) +
      shape(box(x1, wingTop, x2, ground, r, 44, 1.4), wallFill, 3.4) +
      (side > 0 ? tint(rect(x1 + 1.5, wingTop + 10, x2 - 1.5, ground - 1.5), SHADE, 0.12) : '') +
      tint(rect(x1 + 1.5, top + 374, x2 - 1.5, ground - 1.5), SHADE, 0.25) +
      shape(box(x1 - 4, wingTop - 3, x2 + 4, wingTop + 9, r, 20, 0.8), stoneFill, 2.8) +
      soft(rect(x1 + 1.5, top - 4, x2 - 1.5, top + 8), stoneFill) +
      soft(rect(x1 + 1.5, top + 286, x2 - 1.5, top + 297), stoneFill) +
      marks(
        `M${num(x1 + 2)},${num(top + 8)}H${num(x2 - 2)}M${num(x1 + 2)},${num(top + 297)}H${num(x2 - 2)}`,
        SHADE,
        0.4,
        2,
      ) +
      soft(curve(oval(cx, top - 46, 18, 18, 14)), stoneFill) +
      ring(cx, top - 46, 13, GLASS, 2.8) +
      line(`M${num(cx)},${num(top - 59)}v26M${num(cx - 13)},${num(top - 46)}h26`, 2) +
      soft(arch(cx - 19, top + 59, 38, 191), stoneFill) +
      shape(arch(cx - 14, top + 64, 28, 180), GLASS, 3) +
      line(
        `M${num(cx)},${num(top + 65)}V${num(top + 244)}M${num(cx - 14)},${num(top + 78)}h28M${num(cx - 14)},${num(top + 134)}h28M${num(cx - 14)},${num(top + 190)}h28`,
        2.2,
      ) +
      line(`M${num(cx - 8)},${num(top + 86)}v20`, 2.2, '#FFFFFF', { opacity: '.6' }) +
      topiary(cx)
    );
  };

  const hall =
    shape(box(12, upper, 308, ground, r, 44, 1.8), wallFill, 3.6) +
    tint(rect(13.5, top + 374, 306.5, ground - 1.5), SHADE, 0.25) +
    soft(rect(30, top - 22, 290, top - 9), stoneFill) +
    soft(rect(30, top - 84, 290, top - 76), stoneFill) +
    marks(`M30,${num(top - 76)}H290`, SHADE, 0.4, 2) +
    tonedBox(14, upper + 12, 30, ground, r, 44, wallFill, SHADE, 0.27, 3) +
    tonedBox(290, upper + 12, 306, ground, r, 44, wallFill, SHADE, 0.27, 3) +
    shape(box(10, upper + 12, 34, upper + 25, r, 12, 0.6), stoneFill, 2.6) +
    shape(box(286, upper + 12, 310, upper + 25, r, 12, 0.6), stoneFill, 2.6);

  const windows =
    upperWindow(r, 60, top - 102, 40, 78, {
      arched: true,
      surround: stoneFill,
      life: curtain(61.5, top - 82, 37, 56),
    }) +
    upperWindow(r, 140, top - 102, 40, 78, {
      arched: true,
      surround: stoneFill,
      life: lamp(160, top - 25, 1.1),
    }) +
    upperWindow(r, 220, top - 102, 40, 78, {
      arched: true,
      surround: stoneFill,
      life: plant(r, 250, top - 25, 1.15),
    });

  const tickerSigns = (x0, y) =>
    [0, 1, 2, 3, 4, 5, 6, 7]
      .map(i => {
        const x = x0 + 12 + i * 30.5,
          up = i % 3 !== 1;
        return (
          soft(
            up
              ? `M${num(x)},${num(y + 13.5)}l5,-8.5l5,8.5Z`
              : `M${num(x)},${num(y + 5.5)}l5,8.5l5,-8.5Z`,
            up ? CHEESE : ORANGE,
          ) +
          line(`M${num(x + 14)},${num(y + 9.5)}h${i % 2 ? 9 : 6}`, 2.6, CREAM, { opacity: '.8' })
        );
      })
      .join('');

  const tickerBoard =
    shape(box(34, upper + 14, 286, upper + 33, r, 30, 0.8), BOARD, 2.8) +
    tickerSigns(34, upper + 14) +
    piece('ticker', soft(rect(0, 0, 504, 19), BOARD) + tickerSigns(0, 0) + tickerSigns(252, 0), {
      w: 504,
      h: 19,
      at: [34, upper + 14],
    });

  const bell =
    line(`M212,${num(top + 206)}H226`, 3.6) +
    dot(212, top + 206, 3, INK) +
    piece(
      'klokke',
      line(`M212,${num(top + 206)}V${num(top + 228)}`, 3.2) +
        shape(
          drawn(
            [
              [205, top + 254],
              [219, top + 254],
              [223, top + 236],
              [219, top + 226],
              [205, top + 226],
              [201, top + 236],
            ],
            r,
            6,
            0.8,
          ),
          CHEESE,
          2.8,
        ) +
        line(`M199,${num(top + 254)}H225`, 3) +
        dot(212, top + 259, 3, INK),
      { o: [212, top + 206] },
    );

  return (
    spire +
    roof +
    dormers +
    pediment +
    wing(-1) +
    wing(1) +
    hall +
    windows +
    shape(box(2, upper - 8, 318, upper + 12, r, 30, 1.2), stoneFill, 3.4) +
    tickerBoard +
    tint(rect(31, top + 16, 289, top + 26), SHADE, 0.2) +
    cornice(r, top, WALL, 'mur') +
    tint(rect(6, top - 6.5, 314, top + 14.5), SHADE, 0.27) +
    windowFrame(r, top, ticker(top)) +
    bell +
    door(r, top, WOOD) +
    lights(r, top) +
    board(r, top) +
    sign(r, top)
  );
};

module.exports = {
  id: 'boers',
  seed: 11,
  roof: STOREY + SPIRE_TOP,
  head: 5,
  side: 60,
  draw,
};
