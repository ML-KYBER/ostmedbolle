'use strict';
const shared = require('./parts.js');
const own = require('./parts-b.js');

const WALL = '#7CC8F2';
const ROOF = '#5B4B8A';
const SHADE = '#1F4E79';
const SEAM = '#241A4A';
const BALL = '#D7F0FF';
const BULB = '#FFE9A8';
const EAVE = 56;
const PEAK = 188;
const GLYPHS = [
  'm-5,-1.5q0,-4 2.5,-4t2.5,5v5.5m0,-5.5q0,-5 2.5,-5t2.5,4',
  'm-3,2a3,3 0 1 0 6,0a3,3 0 1 0 -6,0m-2,-7q5,5.5 10,0',
  'm-4.5,-5h9m-9,10h9m-6.5,-10v10m4,-10v10',
  'm-5,-1.5q4.5,-4.5 10,-1.5m0,3q-4.5,4.5 -10,1.5',
  'm-4,3a2,2 0 1 1 2.5,-2q-1,-6.5 2.5,-6.5t2,7.5q-.5,2.5 2,3',
  'm-5,-4v8m0,-6q1.7,-3 3.3,0v6m0,-6q1.7,-3 3.3,0v5q0,3 3.4,1.5m-3.4,-3q4,-3 3.4,1.5',
  'm-5,4.5h10m-10,-3.5h2.8a3.2,3.4 0 1 1 4.4,0h2.8',
  'm-5,-4v8m0,-6q1.7,-3 3.3,0v6m0,-6q1.7,-3 3.3,0v5.5q0,2 3.4,1l-1.8,-2m1.8,2l-2.4,1.5',
  'm-4.5,4.5l9,-9m-4.5,0h4.5v4.5m-7.5,-1l4,4',
  'm-5,-4l2.5,7.5l2.5,-7.5q3.5,0 3.5,4.5a2.3,2.3 0 1 1 -3,2.2',
  'm-5,-1.5l2.5,-2.5l2.5,2.5l2.5,-2.5l2.5,2.5m-10,4.5l2.5,-2.5l2.5,2.5l2.5,-2.5l2.5,2.5',
  'm-4,-5q3.5,5 0,10m8,-10q-3.5,5 0,10m-9,-5h10',
];

const draw = (kit, r, top) => {
  const {
    INK,
    CREAM,
    CHEESE,
    PINK,
    WOOD,
    LILAC,
    DEEP,
    num,
    box,
    drawn,
    curve,
    wobble,
    shape,
    soft,
    line,
    dot,
    ring,
    sparkle,
    snowCap,
    piece,
    cornice,
    windowFrame,
    door,
    board,
    sign,
    lights,
  } = kit;
  const { GLASS, rect, arch, tint, marks } = shared(kit);
  const { swoop } = own(kit);
  const ground = top + 400;
  const eave = top - EAVE;
  const peak = top - PEAK;
  const wallFill = `var(--mur, ${WALL})`;
  const roofFill = `var(--tag, ${ROOF})`;

  const edge = swoop([-48, eave + 6], [60, eave - 34], [160, peak], 12);
  const rib = swoop([6, eave], [80, eave - 38], [159, peak + 3], 12);
  const mirror = points => points.map(([x, y]) => [320 - x, y]).reverse();
  const path = points => `M${points.map(([x, y]) => `${num(x)},${num(y)}`).join('L')}`;

  const roof =
    shape(
      curve(
        wobble(
          [
            ...edge,
            ...mirror(edge).slice(1),
            [314, eave + 1],
            [236, eave + 1],
            [84, eave + 1],
            [6, eave + 1],
          ],
          r,
          1.6,
        ),
      ),
      roofFill,
      3.6,
    ) +
    tint(`${path([...rib, ...edge.slice().reverse()])}Z`, SEAM, 0.12) +
    tint(`${path([...mirror(rib), ...mirror(edge).reverse()])}Z`, SEAM, 0.34) +
    line(path(rib) + path(mirror(rib)), 2.6) +
    marks(
      path(swoop([62, eave - 2], [112, eave - 44], [158, peak + 12], 8)) +
        path(swoop([258, eave - 2], [208, eave - 44], [162, peak + 12], 8)) +
        path(swoop([-22, eave + 2], [70, eave - 36], [156, peak + 8], 8)) +
        path(swoop([342, eave + 2], [250, eave - 36], [164, peak + 8], 8)),
      SEAM,
      0.4,
      2.2,
    ) +
    snowCap(
      [
        ...edge.slice(9).map(([x, y]) => [x - 2, y - 3]),
        ...mirror(edge)
          .slice(1, 4)
          .map(([x, y]) => [x + 2, y - 3]),
        [176, peak + 36],
        [160, peak + 16],
        [144, peak + 36],
      ],
      r,
    );

  const finial =
    line(`M160,${num(peak + 4)}V${num(peak - 10)}`, 3.6) +
    ring(160, peak, 6, CHEESE, 2.8) +
    piece('top', sparkle(160, peak - 17, 13, CHEESE, 3), { o: [160, peak - 17] });

  const joints = [
    [-48, eave + 6],
    [-21, eave + 3],
    ...Array.from({ length: 9 }, (_, i) => [6 + 38.5 * i, eave]),
    [341, eave + 3],
    [368, eave + 6],
  ];
  const valance = joints
    .slice(1)
    .map(([x2, y2], i) => {
      const [x1, y1] = joints[i];
      return `<path d="M${num(x1)},${num(y1)}A${num((x2 - x1) / 2)},15 0 0 0 ${num(x2)},${num(y2)}Z" fill="${i % 2 ? CREAM : LILAC}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
    })
    .join('');
  const lit = joints.filter(([x]) => x < 100 || x > 220);
  const bulbs =
    lit.map(([x, y]) => ring(x, y + 6, 5, `var(--lyskaede, ${BULB})`, 2.4)).join('') +
    [0, 1, 2]
      .map(group =>
        piece(
          `paerer-${group + 1}`,
          lit
            .filter((_, i) => i % 3 === group)
            .map(([x, y]) =>
              dot(x, y + 6, 11.5, 'var(--lyskaede-skaer, transparent)', { opacity: '.55' }),
            )
            .join(''),
        ),
      )
      .join('');

  const moon = [76, eave - 54];
  const sky =
    piece(
      'maane',
      `<path d="M${moon[0]},${num(moon[1])}A20,20 0 1 1 ${moon[0] + 14},${num(moon[1] + 28)}A14,14 0 1 0 ${moon[0]},${num(moon[1])}Z" fill="${CREAM}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
      { o: [moon[0] + 19, moon[1] + 16.5] },
    ) +
    piece('glimt-1', sparkle(236, eave - 32, 9.5), { o: [236, eave - 32] }) +
    piece('glimt-2', sparkle(216, eave - 60, 7), { o: [216, eave - 60] }) +
    piece('glimt-3', sparkle(262, eave - 14, 7), { o: [262, eave - 14] });

  const wheel = (() => {
    const cx = 160,
      cy = eave - 2;
    return (
      ring(cx, cy, 46, CHEESE, 3.2) +
      ring(cx, cy, 41, DEEP, 2.6) +
      GLYPHS.map((glyph, i) => {
        const turn = ((i * 30 - 75) * Math.PI) / 180;
        return line(
          `M${num(cx + 32.5 * Math.cos(turn))},${num(cy + 32.5 * Math.sin(turn))}${glyph}`,
          2.2,
          CREAM,
        );
      }).join('') +
      ring(cx, cy, 24, GLASS, 3) +
      soft(
        `M${cx - 11},${num(cy + 21.5)}Q${cx - 13},${num(cy + 5)} ${cx - 6},${num(cy + 1)}L${cx - 8},${num(cy - 14)}L${cx - 2},${num(cy - 9)}H${cx + 2}L${cx + 8},${num(cy - 14)}L${cx + 6},${num(cy + 1)}Q${cx + 13},${num(cy + 5)} ${cx + 11},${num(cy + 21.5)}Z`,
        INK,
      ) +
      line(`M${cx + 9},${num(cy + 19)}q9,-1 8,-10`, 3.6) +
      dot(cx - 3.2, cy - 4.5, 1.7, CHEESE) +
      dot(cx + 3.2, cy - 4.5, 1.7, CHEESE)
    );
  })();

  const face = side => {
    const inner = side < 0 ? 14 : 306,
      outer = side < 0 ? -38 : 358,
      x1 = Math.min(inner, outer),
      x2 = Math.max(inner, outer),
      cx = (x1 + x2) / 2;
    return (
      shape(box(x1, eave - 2, x2, ground, r, 44, 1.4), wallFill, 3.4) +
      (side > 0 ? tint(rect(x1 + 1.5, eave, x2 - 1.5, ground - 1.5), SHADE, 0.16) : '') +
      tint(rect(x1 + 1.5, top + 374, x2 - 1.5, ground - 1.5), SHADE, 0.22) +
      marks(
        `M${num(cx - 9)},${num(top + 26)}V${num(top + 84)}M${num(cx + 9)},${num(top + 40)}V${num(top + 76)}M${num(cx + 9)},${num(top + 140)}V${num(top + 176)}M${num(cx - 9)},${num(top + 136)}V${num(top + 182)}`,
        SHADE,
        0.4,
        2.2,
      ) +
      shape(
        drawn(
          [
            [outer + side * 5, top - 3],
            [inner, top - 8],
            [inner, top + 16],
            [outer + side * 5, top + 19],
          ],
          r,
          18,
          0.9,
        ),
        roofFill,
        3.2,
      ) +
      soft(`M${num(cx - 17)},${num(top + 110)}a17,17 0 1 0 34,0a17,17 0 1 0 -34,0Z`, CREAM) +
      ring(cx, top + 110, 12, GLASS, 2.8) +
      line(`M${num(cx)},${num(top + 98)}v24M${num(cx - 12)},${num(top + 110)}h24`, 2.2)
    );
  };

  const beads = [-22, -12, -2]
    .map((x, k) =>
      Array.from({ length: 13 }, (_, i) =>
        dot(x, top + 226 + (k % 2) * 6 + i * 12, 3.7, [CHEESE, PINK, CREAM][(i + k) % 3]),
      ).join(''),
    )
    .join('');

  const entrance =
    soft(arch(-34, top + 195, 44, ground - top - 201), CREAM) +
    shape(arch(-28, top + 201, 32, ground - top - 207), 'var(--entre, #2A1C14)', 3) +
    beads +
    shape(box(-40, ground - 8, 12, ground - 0.5, r, 16, 0.6), WOOD, 2.8);

  const sideWindow =
    soft(arch(315, top + 189, 36, 113), CREAM) +
    shape(arch(319, top + 193, 28, 106), GLASS, 3) +
    shape(
      `M320.5,${num(top + 210)}Q333,${num(top + 196)} 345.5,${num(top + 210)}V${num(top + 262)}Q333,${num(top + 246)} 337,${num(top + 216)}Q329,${num(top + 246)} 320.5,${num(top + 262)}Z`,
      LILAC,
      2.2,
    ) +
    shape(box(314, top + 299, 352, top + 307, r, 14, 0.6), CREAM, 2.6);

  const easel = (() => {
    const cx = 340,
      y = ground;
    return (
      line(
        `M${cx - 18},${num(y - 1)}L${cx - 13},${num(y - 58)}M${cx + 18},${num(y - 1)}L${cx + 13},${num(y - 58)}`,
        3.4,
      ) +
      shape(box(cx - 18, y - 56, cx + 18, y - 14, r, 14, 0.7), DEEP, 2.8) +
      line(
        `M${cx - 12},${num(y - 35)}Q${cx},${num(y - 49)} ${cx + 12},${num(y - 35)}Q${cx},${num(y - 21)} ${cx - 12},${num(y - 35)}Z`,
        2.4,
        CREAM,
      ) +
      dot(cx, y - 35, 4.2, CHEESE)
    );
  })();

  const ball = [125, top + 232];
  const drapes = [
    [52, 94],
    [198, 156],
  ]
    .map(([x1, x2]) =>
      shape(
        drawn(
          [
            [x1, top + 120],
            [x2, top + 120],
            [x2 + (x1 < x2 ? 10 : -10), top + 200],
            [x2, top + 284],
            [x1, top + 284],
          ],
          r,
          10,
          1.4,
        ),
        LILAC,
        3,
      ),
    )
    .join('');
  const crystal =
    drapes +
    dot(ball[0], ball[1], 43, 'var(--krystal-skaer, transparent)', { opacity: '.5' }) +
    shape(
      drawn(
        [
          [104, top + 284],
          [146, top + 284],
          [140, top + 262],
          [110, top + 262],
        ],
        r,
        8,
        1,
      ),
      WOOD,
      2.6,
    ) +
    ring(ball[0], ball[1], 30, `var(--krystal, ${BALL})`, 3.2) +
    piece(
      'hvirvel',
      line(
        `M${ball[0] - 18},${num(ball[1] + 4)}a18,18 0 0 1 24,-21M${ball[0] + 18},${num(ball[1] - 4)}a18,18 0 0 1 -24,21`,
        3.2,
        LILAC,
      ) +
        line(
          `M${ball[0] - 8},${num(ball[1] + 3)}a8.5,8.5 0 0 1 11,-11M${ball[0] + 8},${num(ball[1] - 3)}a8.5,8.5 0 0 1 -11,11`,
          3,
          PINK,
        ),
      { o: ball },
    ) +
    line(
      curve(
        [
          [110, top + 214],
          [118, top + 206],
          [128, top + 205],
        ],
        false,
      ),
      3.4,
      '#FFFFFF',
    ) +
    sparkle(146, top + 216, 6, CHEESE, 2);

  const front =
    shape(box(12, eave - 2, 308, ground, r, 44, 1.8), wallFill, 3.6) +
    tint(rect(13.5, top + 374, 306.5, ground - 1.5), SHADE, 0.22) +
    marks(
      `M24,${num(top + 122)}V${num(top + 196)}M24,${num(top + 214)}V${num(top + 288)}M221,${num(top + 122)}V${num(top + 168)}M300,${num(top + 122)}V${num(top + 190)}`,
      SHADE,
      0.4,
      2.2,
    );

  return (
    face(-1) +
    face(1) +
    entrance +
    sideWindow +
    front +
    roof +
    finial +
    valance +
    bulbs +
    sky +
    wheel +
    cornice(r, top, ROOF) +
    tint(rect(14, top + 16, 306, top + 26), SHADE, 0.2) +
    windowFrame(r, top, crystal) +
    door(r, top, ROOF) +
    lights(r, top) +
    board(r, top) +
    sign(r, top) +
    easel
  );
};

module.exports = {
  id: 'horoskop',
  seed: 97,
  roof: PEAK + 32,
  head: 4,
  side: 60,
  draw,
};
