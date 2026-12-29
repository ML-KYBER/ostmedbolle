import * as H from '../sea/hand.js';

const { C, CREAM, INK, ORANGE } = H;
const { box, curve, dot, drawn, faint, line, num, ring, seeded, shape, soft, tint, turn, word } = H;

const WATER = 'var(--havn-vand-3, #53ABDF)';
const FOAM = 'var(--havn-skum, #F4FBFE)';
const GLASS = 'var(--rude, #CFEAFA)';

const body = r => {
  const hull = drawn(
    [
      [420, 84],
      [492, 84],
      [538, 226],
      [526, 252],
      [386, 252],
      [374, 226],
    ],
    r,
    26,
    1.4,
  );
  const shield = drawn(
    [
      [370, 226],
      [542, 226],
      [528, 262],
      [496, 284],
      [416, 284],
      [384, 262],
    ],
    r,
    24,
    1.4,
  );
  return (
    line('M456,84V50', 5) +
    dot(456, 46, 7, ORANGE, { stroke: INK, 'stroke-width': '2.8' }) +
    shape(shield, C.woodWet, 3.6) +
    faint('M392,262h128M406,274h100', 2.2, 0.4) +
    shape(hull, CREAM, 3.8) +
    soft('M403,140L509,140L520,172L393,172Z', ORANGE) +
    line('M403,140H509M393,172H520', 3) +
    tint('M492,86L536,226L524,250H500L496,172Z', INK, 0.12) +
    shape(box(424, 74, 488, 90, r, 16, 0.8), C.stone, 3.2) +
    ring(456, 117, 17, C.stone, 3.2) +
    dot(456, 117, 11, GLASS, { stroke: INK, 'stroke-width': '2.6' }) +
    line('M449,114q3,-6 8,-6', 2.6, '#FFFFFF', { opacity: '.8' }) +
    word('BMO', 456, 156, 74, 26, CREAM) +
    shape(box(420, 184, 492, 248, r, 18, 1), '#2A1C14', 3.4) +
    tint('M426,190H486V210Q456,222 426,212Z', '#4A3324', 0.9) +
    shape(
      drawn(
        [
          [492, 184],
          [524, 176],
          [528, 240],
          [492, 248],
        ],
        r,
        18,
        1,
      ),
      C.stoneLight,
      3.2,
    ) +
    ring(512, 212, 5, C.stoneDark, 2.2) +
    faint('M412,184v60M404,196v36', 2.2, 0.28)
  );
};

/** The parachute has come down on the water, with its lines still on the capsule. */
const chute = r => {
  const top = [
    [22, 236],
    [36, 188],
    [82, 150],
    [146, 130],
    [212, 140],
    [262, 172],
    [288, 218],
  ];
  const hem = [
    [284, 240],
    [250, 226],
    [226, 246],
    [190, 230],
    [162, 250],
    [124, 232],
    [94, 252],
    [58, 236],
  ];
  const cloth = drawn([...top, ...hem], r, 26, 1.6);
  const gore = (from, to, foot) =>
    soft(
      `M${from.join(',')}Q${num((from[0] + to[0]) / 2)},${num(Math.min(from[1], to[1]) - 6)} ${to.join(',')}Q${num((to[0] + foot[1][0]) / 2 + 6)},${num((to[1] + foot[1][1]) / 2)} ${foot[1].join(',')}L${foot[0].join(',')}Q${num((from[0] + foot[0][0]) / 2 - 4)},${num((from[1] + foot[0][1]) / 2)} ${from.join(',')}Z`,
      ORANGE,
    );
  const folds = curve(
    [
      [82, 150],
      [84, 200],
      [94, 250],
    ],
    false,
  );
  const lines = 'M284,238Q350,214 424,82M250,226Q340,190 426,80M286,218Q356,150 428,80';
  return (
    line(lines, 2.6, INK, { opacity: '.75' }) +
    shape(cloth, CREAM, 3.6) +
    gore(
      [40, 184],
      [84, 150],
      [
        [58, 236],
        [94, 251],
      ],
    ) +
    gore(
      [146, 131],
      [212, 141],
      [
        [162, 249],
        [226, 245],
      ],
    ) +
    line(folds, 2.6, INK, { opacity: '.5' }) +
    line('M146,132Q142,190 124,232M212,141Q222,190 226,244M262,172Q262,204 250,226', 2.6, INK, {
      opacity: '.5',
    }) +
    line('M50,196Q70,166 104,152', 5, '#FFFFFF', { opacity: '.6' }) +
    shape(cloth, 'none', 3.6)
  );
};

const surface = () =>
  soft('M-20,262Q60,250 140,258T300,256T460,260T640,256V330H-20Z', WATER) +
  line(
    'M4,262q18,-9 36,0t36,0M214,264q16,-8 32,0t32,0M352,266q18,-10 36,0t36,0t36,0t36,0t36,0M590,262q12,-7 24,0',
    4,
    FOAM,
  );

const capsule = () => {
  const r = seeded(7207);
  return chute(r) + turn(8, 456, 250, body(r)) + surface();
};

export default [['kapsel', '0 0 620 300', capsule, true]];
