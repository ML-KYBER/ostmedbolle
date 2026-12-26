import * as H from './hand.js';

const { C, INK, num, seeded, box, drawn, shape, soft, line, dot, ring, poly } = H;
const { faint, tint, nail, oblong, egg, rod, hole, planks, word, turn } = H;

const GROUND = 460;
const PEAK = 56;
const EAVE = 208;
const MID = 220;
const LEFT = 32;
const RIGHT = 408;
const DOOR = { left: 96, right: 346, top: 272 };

const slope = (EAVE - PEAK) / 214;
const roofAt = (x, drop = 0) => PEAK + drop + Math.abs(x - MID) * slope;

const walls = r =>
  shape(
    drawn(
      [
        [LEFT, GROUND],
        [LEFT, roofAt(LEFT, 10)],
        [MID, PEAK + 10],
        [RIGHT, roofAt(RIGHT, 10)],
        [RIGHT, GROUND],
      ],
      r,
      34,
      1.4,
    ),
    C.red,
    3.4,
  ) +
  planks(r, LEFT, 200, RIGHT, GROUND, 23.5, C.red, C.redDark, {
    top: x => roofAt(x, 14),
    nails: false,
  }) +
  tint(
    poly([
      [LEFT + 2, roofAt(LEFT, 22)],
      [MID, PEAK + 22],
      [RIGHT - 2, roofAt(RIGHT, 22)],
      [RIGHT - 2, roofAt(RIGHT, 46)],
      [MID, PEAK + 46],
      [LEFT + 2, roofAt(LEFT, 46)],
    ]),
    INK,
    0.22,
  ) +
  [LEFT + 1, RIGHT - 13]
    .map(x => shape(box(x, roofAt(x + 6, 24), x + 12, GROUND, r, 40, 0.8), C.trim, 2.6))
    .join('') +
  shape(box(LEFT - 3, GROUND - 12, RIGHT + 3, GROUND, r, 40, 1), C.stone, 3) +
  faint('M66,449v9M152,449v9M238,449v9M322,449v9M384,449v9', 2, 0.4);

const roof = r => {
  const half = side => {
    const at = (x, drop) => [MID + side * x, PEAK + drop + x * slope];
    const band = drawn([at(0, -12), at(216, -12), at(216, 14), at(0, 14)], r, 30, 1);
    const tiles = Array.from({ length: 9 }, (_, i) => {
      const [x, y] = at(22 + i * 23, -11);
      const [x2, y2] = at(22 + i * 23 - 5, 12);
      return `M${num(x)},${num(y)}L${num(x2)},${num(y2)}`;
    }).join('');
    const glint = [at(30, -5), at(150, -5)];
    return (
      shape(band, C.plum, 3.4) +
      faint(tiles, 2, 0.4) +
      line(`M${glint[0].map(num)}L${glint[1].map(num)}`, 2.6, C.plumLight) +
      shape(drawn([at(0, 14), at(212, 14), at(212, 23), at(0, 23)], r, 40, 0.7), C.trim, 2.6)
    );
  };
  return (
    half(-1) +
    half(1) +
    shape(egg(r, MID, PEAK - 2, 13, 12), C.plum, 3.2) +
    dot(MID, PEAK - 3, 4, C.cheese, { stroke: INK, 'stroke-width': '2' })
  );
};

const vane = () =>
  line('M220,44V6', 4.4) +
  line('M204,20H238M204,20l5,-4M204,20l5,4', 2.8) +
  shape('M196,2Q204,-8 220,-8Q238,-8 246,2Q238,-1 232,3Q221,-3 210,3Q203,-1 196,2Z', C.crust, 2.4) +
  line('M212,-7l-2,8M221,-8v7M230,-7l3,8', 1.6, C.crustShade);

const inside = r => {
  const { left, right, top } = DOOR;
  return (
    shape(box(left, top, right, GROUND, r, 40, 1), C.plumDark, 3.4) +
    Array.from({ length: 8 }, (_, i) =>
      faint(`M${left + 28 + i * 28},${top + 4}V${GROUND - 26}`, 2, 0.45),
    ).join('') +
    soft(`M${left + 2},${GROUND - 24}H${right - 2}V${GROUND - 2}H${left + 2}Z`, '#5B3F44') +
    faint(
      `M${left + 30},${GROUND - 24}l-12,22M${left + 88},${GROUND - 24}l-6,22M${left + 146},${GROUND - 24}v22M${left + 204},${GROUND - 24}l8,22`,
      2,
      0.5,
    ) +
    tint(`M212,302L166,436H268Z`, C.cheeseLight, 0.16) +
    line(`M214,${top}V292`, 2.6) +
    shape('M203,304Q203,291 214,291Q225,291 225,304Z', C.orange, 2.6) +
    dot(214, 307, 4.6, 'var(--lys, #FFE9A8)', { stroke: INK, 'stroke-width': '1.8' }) +
    shape(box(268, 318, 344, 325, r, 20, 0.6), C.woodMid, 2.6) +
    shape(box(276, 300, 290, 318, r, 9, 0.6), C.sky, 2.2) +
    line('M277,306H289', 2, C.cream) +
    shape(egg(r, 306, 308, 11, 10), C.rope, 2.4) +
    ring(306, 308, 4.4, C.plumDark, 2) +
    faint('M298,303q8,-5 16,0M298,313q8,5 16,0', 1.4, 0.5) +
    shape(box(324, 302, 336, 318, r, 8, 0.6), C.leaf, 2.2) +
    rod('M108,446L122,284', 4, C.wood) +
    shape('M117,300Q113,284 119,276Q127,272 130,280Q131,292 125,302Z', C.wood, 2.6)
  );
};

const spareSails = r =>
  rod('M182,446V282', 5, C.woodDark) +
  shape(
    drawn(
      [
        [178, 290],
        [178, 428],
        [118, 420],
        [108, 414],
      ],
      r,
      24,
      1,
    ),
    C.cheese,
    3.2,
  ) +
  tint('M172,304L175,424L160,422Z', C.cheeseShade, 0.55) +
  hole(152, 398, 10) +
  hole(131, 406, 5.6) +
  hole(166, 370, 6) +
  hole(162, 338, 4.6) +
  shape(
    drawn(
      [
        [197, 446],
        [195, 344],
        [203, 336],
        [211, 344],
        [212, 446],
      ],
      r,
      18,
      0.8,
    ),
    C.cream,
    2.8,
  ) +
  [354, 376, 398, 420].map(y => soft(`M197,${y}l14,-5v11l-14,5Z`, C.orange)).join('') +
  line('M196,364h16M196,410h16', 2.6);

const modelBoat = r =>
  line('M270,446L280,424M330,446L320,424M264,446H282M318,446H336', 4.6) +
  rod('M302,412V352', 3, C.woodDark) +
  shape('M306,354L332,402H306Z', C.cream, 2.6) +
  line('M311,386h10M311,394h15', 3, C.sky) +
  shape('M298,362L298,402H278Z', C.cheese, 2.4) +
  shape(
    drawn(
      [
        [252, 404],
        [262, 410],
        [300, 413],
        [340, 408],
        [344, 402],
        [336, 424],
        [318, 431],
        [280, 431],
        [262, 424],
      ],
      r,
      12,
      0.8,
    ),
    C.crust,
    2.8,
  ) +
  shape(
    'M256,409Q300,418 342,406Q340,415 332,413Q328,421 322,415Q300,419 290,416Q284,424 278,416Q266,416 256,409Z',
    C.cheese,
    2,
  ) +
  [272, 296, 318].map(x => oblong(x, 426, 2.6, 1.4, 12, C.seed)).join('');

const frame = r => {
  const { left, right, top } = DOOR;
  return (
    shape(box(left - 11, top - 2, left, GROUND, r, 40, 0.8), C.trim, 2.8) +
    shape(box(right, top - 2, right + 11, GROUND, r, 40, 0.8), C.trim, 2.8) +
    shape(box(left - 16, top - 13, right + 16, top, r, 40, 0.8), C.trim, 2.8)
  );
};

const sign = r =>
  turn(
    -1.5,
    MID,
    230,
    line('M140,180V206M300,180V206', 2.8) +
      soft(box(107, 206, 341, 262, r, 26, 1.2), INK) +
      shape(box(102, 201, 336, 257, r, 26, 1.2), C.cream, 3.4) +
      faint('M110,210q60,-3 110,-1M224,250q50,2 100,-1', 1.8, 0.16) +
      dot(113, 229, 2.6, INK) +
      dot(325, 229, 2.6, INK) +
      word('Bådhuset', 219, 230, 184, 44),
  );

const roundWindow = (pane, glint) =>
  ring(MID, 134, 31, C.trim, 3.2) +
  ring(MID, 134, 23, pane, 2.8) +
  line('M197,134H243M220,111V157', 3) +
  (glint ? line('M205,125q4,-7 9,-9', 2.6, '#FFFFFF') : '');

const buoy = r => {
  const x = 379;
  const y = 344;
  return (
    line(`M${x},${y - 46}L${x - 15},${y - 22}M${x},${y - 46}L${x + 15},${y - 22}`, 2.6) +
    dot(x, y - 46, 3.2, INK) +
    shape(egg(r, x, y, 29, 29), C.crust, 3.2) +
    [0, 90, 180, 270]
      .map(a => turn(a + 45, x, y, shape(`M${x - 7},${y - 28}h14l-2,16h-10Z`, C.cream, 2)))
      .join('') +
    line(`M${x - 5},${y - 24}q9,-1 14,3`, 2.6, C.crustLight) +
    [
      [22, 4, 80],
      [-22, -3, 80],
      [2, 22, 0],
    ]
      .map(([dx, dy, a]) => oblong(x + dx, y + dy, 2.8, 1.5, a, C.seed))
      .join('') +
    shape(egg(r, x, y, 12.5, 12.5), C.redDark, 2.8)
  );
};

const floats = r =>
  dot(62, 292, 3.2, INK) +
  line('M62,292V336M62,292Q52,310 50,322M62,292Q74,306 74,316', 2.4) +
  [
    [50, 336, C.sky, '#4FA9DC'],
    [75, 330, C.cheese, C.cheeseShade],
    [63, 366, C.orange, C.orangeDark],
  ]
    .map(
      ([x, y, tone, dark]) =>
        line(`M62,330L${x},${y - 14}`, 2.4) +
        shape(egg(r, x, y, 11.5, 14), tone, 2.8) +
        tint(
          `M${x + 2},${y + 12.5}Q${x + 11},${y + 9} ${x + 10},${y - 5}Q${x + 7},${y + 7} ${x + 2},${y + 12.5}Z`,
          dark,
          1,
        ) +
        line(`M${x - 6},${y - 4}q1,-5 5,-6`, 2.2, '#FFFFFF', { opacity: '.8' }) +
        shape(`M${x - 3},${y - 13}h6v-5h-6Z`, C.trim, 1.8),
    )
    .join('');

const boatHouse = () => {
  const r = seeded(6101);
  return (
    vane() +
    walls(r) +
    inside(r) +
    spareSails(r) +
    modelBoat(r) +
    frame(r) +
    floats(r) +
    buoy(r) +
    roundWindow('var(--lys, #FFE9A8)', true) +
    roof(r) +
    sign(r)
  );
};

const shutHouse = () => {
  const r = seeded(6113);
  const { left, right, top } = DOOR;
  const middle = (left + right) / 2;
  const leaf = (x1, x2) =>
    shape(box(x1, top + 1, x2, GROUND - 2, r, 34, 1), C.red, 3.2) +
    planks(r, x1, top + 1, x2, GROUND - 2, 25, C.red, C.redDark, { nails: false }) +
    shape(box(x1 + 5, top + 12, x2 - 5, top + 26, r, 30, 0.8), C.redLight, 2.4) +
    shape(box(x1 + 5, GROUND - 32, x2 - 5, GROUND - 18, r, 30, 0.8), C.redLight, 2.4) +
    nail(x1 + 13, top + 19, 2) +
    nail(x2 - 13, top + 19, 2) +
    nail(x1 + 13, GROUND - 25, 2) +
    nail(x2 - 13, GROUND - 25, 2);
  return (
    leaf(left, middle) +
    leaf(middle, right) +
    roundWindow('#3A3350', false) +
    line(
      'M221,112L240,122M230,111L242,131M224,113Q230,119 232,117Q236,124 241,126',
      1.4,
      C.stoneLight,
      { opacity: '.8' },
    ) +
    turn(
      -7,
      MID,
      364,
      soft(box(78, 353, 372, 385, r, 30, 1.2), INK, { opacity: '.35' }) +
        shape(box(74, 347, 368, 379, r, 30, 1.6), C.wood, 3.4) +
        faint('M92,356q50,-4 96,0t90,-1M110,369q30,3 60,0M250,370q40,-4 86,0', 2, 0.32) +
        oblong(204, 363, 6, 4, 0, C.woodMid) +
        faint('M190,363q14,-10 28,0q-14,10 -28,0Z', 1.6, 0.35) +
        [
          [86, 356],
          [88, 370],
          [354, 356],
          [356, 371],
        ]
          .map(([x, y]) => dot(x, y, 3, C.iron, { stroke: INK, 'stroke-width': '1.8' }))
          .join(''),
    )
  );
};

export default [
  ['baadhus', `0 -14 440 ${GROUND + 14}`, boatHouse, false],
  ['baadhus-moerk', `0 -14 440 ${GROUND + 14}`, shutHouse, false],
];
