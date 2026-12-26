import { word, C } from '../sea/hand.js';
import harbourCraft from './harbour-craft.js';

const GROUND = 860;
const HORIZON = 672;
const SHORE = 742;
const END = 960;
const LAMP = [196, 432];
const KERB = [
  [4, 670],
  [200, 674],
  [420, 680],
  [600, 686],
  [SHORE, 691],
];
const TIDE = [
  [4, 706],
  [200, 712],
  [420, 721],
  [600, 731],
  [SHORE, 742],
];
const EDGE = 'var(--havn-streg, #5B4E78)';
const WALL = 'var(--bag-mur, #B3BACB)';
const ROOF = 'var(--bag-tag, #8D98B1)';
const PANE = 'var(--bag-rude, #D3DBE6)';
const LIT = 'var(--bag-lys, #D3DBE6)';
const FAR = 'var(--havn-fjern, #A9C6DE)';
const WATER = [
  'var(--havn-vand-1, #9AD5F3)',
  'var(--havn-vand-2, #74C3EF)',
  'var(--havn-vand-3, #53ABDF)',
];
const FOAM = 'var(--havn-skum, #F4FBFE)';
const RED = 'var(--havn-roed, #EE7B5C)';
const PALE = 'var(--havn-lys, #FFF6E2)';
const CHEESE = 'var(--havn-ost, #FFC25E)';
const CHEESE_DARK = 'var(--havn-ost-moerk, #E3A047)';
const BREAD = 'var(--havn-broed, #E0A464)';
const BREAD_DARK = 'var(--havn-broed-moerk, #C98A50)';
const TIMBER = 'var(--havn-trae, #C49A78)';
const TIMBER_DARK = 'var(--havn-trae-moerk, #A67F66)';
const STONE = 'var(--havn-sten, #A89BC0)';
const GLOW = 'var(--havn-straale, #FFF3C4)';

export default kit => {
  const {
    INK,
    CREAM,
    ORANGE,
    num,
    seeded,
    curve,
    oval,
    wobble,
    drawn,
    box,
    soft,
    line,
    plate,
    dot,
  } = kit;

  const ink = (d, color, width = 3) =>
    `<path d="${d}" fill="${color}" stroke="${EDGE}" stroke-width="${width}"/>`;
  const stroke = (d, width, color = EDGE) => line(d, width, color);
  const wave = (x, y, s, color = FOAM) =>
    stroke(
      `M${x},${y}q${num(8 * s)},${num(-7 * s)} ${num(16 * s)},0t${num(16 * s)},0`,
      num(2.6 * s),
      color,
    );

  const water = () =>
    soft(`M-900,${HORIZON}H40L${SHORE},712V${GROUND + 6}H-900Z`, WATER[0]) +
    soft(`M-900,712Q-640,704 -380,712T140,712T500,714T${SHORE},710V${GROUND + 6}H-900Z`, WATER[1]) +
    soft(`M-900,772Q-700,762 -480,773T-40,771T360,775T${SHORE},770V${GROUND + 6}H-900Z`, WATER[2]) +
    [
      [-760, 696, 0.7],
      [-520, 688, 0.6],
      [-300, 698, 0.7],
      [-90, 690, 0.6],
      [-660, 744, 1],
      [-430, 736, 0.9],
      [-180, 748, 1],
      [20, 742, 1],
      [300, 752, 0.9],
      [-800, 812, 1.3],
      [-560, 826, 1.4],
      [-250, 806, 1.3],
      [-60, 830, 1.4],
      [150, 808, 1.3],
      [300, 836, 1.3],
      [590, 838, 1.2],
      [664, 806, 1.1],
    ]
      .map(([x, y, s]) => wave(x, y, s))
      .join('');

  const isles = () =>
    soft(
      `M-620,${HORIZON + 1}L-620,628Q-618,616 -604,612L-452,574Q-438,572 -438,586V${HORIZON + 1}H-492Q-496,634 -520,634Q-544,634 -546,${HORIZON + 1}Z`,
      FAR,
    ) + soft(`M-170,${HORIZON + 1}q50,-26 118,0Z`, FAR);

  const along = (coast, x) => {
    const next = Math.max(
      1,
      coast.findIndex(([at]) => at >= x),
    );
    const [[x1, y1], [x2, y2]] = [coast[next - 1], coast[next]];
    return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
  };

  const quay = r => {
    const under = (edge, by) => edge.map(([x, y]) => [x, y + by]).reverse();
    const joint = (x, row) => {
      const [top, foot] = [along(KERB, x), along(TIDE, x)];
      const y = top + 9 + (foot - top - 9) * row;
      return `M${x},${num(y)}h${num(15 + r() * 14)}`;
    };
    const bollard = x => `M${x - 4},${num(along(KERB, x) + 2)}v-9h-3v-5h14v5h-3v9Z`;
    const glint = ([x, y, wide]) => `M${x},${y}h${wide}`;
    return (
      soft(
        drawn([...TIDE, [SHORE, 764], [600, 750], [420, 740], [200, 728], [16, 716]], r, 46, 5),
        ROOF,
        {
          opacity: '.24',
        },
      ) +
      soft(
        drawn([...KERB, [SHORE + 30, 691], [SHORE + 30, 742], ...under(TIDE, 0)], r, 30, 1.2),
        ROOF,
      ) +
      stroke(
        [
          [20, 0.5],
          [340, 0.36],
          [452, 0.62],
          [506, 0.3],
          [560, 0.58],
          [612, 0.3],
          [664, 0.62],
          [704, 0.34],
          [250, 0.4],
        ]
          .map(([x, row]) => joint(x, row))
          .join(''),
        2.4,
        WALL,
      ) +
      soft(
        drawn([...KERB, [SHORE + 20, 692], [SHORE + 20, 701], ...under(KERB, 9)], r, 40, 1),
        PANE,
      ) +
      soft([44, 262, 470, 584, 690].map(bollard).join(''), ROOF) +
      stroke(
        [
          [236, 726, 26],
          [252, 736, 34],
          [556, 748, 30],
          [600, 758, 22],
          [648, 752, 34],
          [40, 722, 24],
        ]
          .map(glint)
          .join(''),
        2.6,
        LIT,
      ).replace('/>', ' opacity=".55"/>')
    );
  };

  const { boat, ray, lighthouse, masts, jetty } = harbourCraft({
    LAMP,
    drawn,
    ink,
    PALE,
    soft,
    num,
    EDGE,
    WALL,
    box,
    stroke,
    ROOF,
    RED,
    STONE,
    FOAM,
    GLOW,
    PANE,
    WATER,
    TIMBER,
    SHORE,
    TIMBER_DARK,
    GROUND,
    CHEESE,
    CHEESE_DARK,
    BREAD,
    BREAD_DARK,
  });

  const shore = r => {
    const wobbled = points => drawn(points, r, 44, 2);
    const bush = (x, y, a) => soft(curve(wobble(oval(x, y, a * 1.16, a, 16), r, 7)), ROOF);
    const crate = (x, y, a) =>
      ink(box(x, y - a, x + a * 1.16, y, r, 20, 0.8), TIMBER, 2.6) +
      stroke(`M${x + 4},${num(y - a * 0.5)}h${num(a * 1.16 - 8)}`, 1.8);
    return (
      soft(
        wobbled([
          [SHORE - 14, GROUND + 6],
          [SHORE - 14, 760],
          [SHORE, 691],
          [SHORE + 30, 691],
          [SHORE + 30, GROUND + 6],
        ]),
        ROOF,
      ) +
      soft(
        wobbled([
          [SHORE + 2, 692],
          [820, 695],
          [884, 742],
          [END - 24, GROUND + 6],
          [SHORE + 2, GROUND + 6],
          [SHORE - 10, 770],
        ]),
        PANE,
      ) +
      stroke('M776,716h40M826,732h34M762,744h30', 2.4, WALL) +
      crate(772, 762, 32) +
      crate(812, 762, 26) +
      crate(784, 730, 24) +
      soft(
        wobbled([
          [SHORE - 4, GROUND + 6],
          [SHORE - 4, 768],
          [886, 768],
          [886, GROUND + 6],
        ]),
        ROOF,
      ) +
      stroke(`M${SHORE + 40},792h46M${SHORE + 26},836h40`, 3, WALL) +
      soft(box(SHORE - 14, 760, 890, 776, r, 60, 1.6), WALL) +
      bush(876, 806, 46) +
      bush(914, 836, 34) +
      bush(END - 18, 856, 18)
    );
  };

  const harbour = () => {
    const r = seeded(7001);
    return (
      isles() +
      water() +
      quay(r) +
      `<g opacity="var(--fyr-lys, 1)" transform="translate(${LAMP.join(' ')})"><g class="fyr-lys">${ray()}</g></g>` +
      lighthouse(r) +
      masts() +
      shore(r) +
      jetty(r)
    );
  };

  const signBoard = () => {
    const r = seeded(7013);
    const plank = drawn(
      [
        [5, 50],
        [28, 22],
        [150, 20],
        [152, 78],
        [29, 80],
      ],
      r,
      18,
      1.2,
    );
    return (
      line('M46,24Q44,8 50,3Q56,0 57,8L56,24M126,23Q124,8 130,3Q136,0 137,8L136,23', 5.4) +
      line('M46,24Q44,8 50,3Q56,0 57,8L56,24M126,23Q124,8 130,3Q136,0 137,8L136,23', 2.4, C.rope) +
      plate(plank, CREAM, r) +
      line('M38,29Q80,26 120,27M62,74q40,1 78,-1', 1.8, INK, { opacity: '.18' }) +
      line('M36,40L24,50L36,60M25,50H45', 7.6) +
      line('M36,40L24,50L36,60M25,50H45', 4, ORANGE) +
      dot(144, 28, 2.4, INK, { opacity: '.6' }) +
      dot(144, 71, 2.4, INK, { opacity: '.6' }) +
      word('Havnen', 97, 48, 84, 38) +
      line('M58,69q6,-5 12,0t12,0t12,0t12,0t12,0', 2.4, C.sky)
    );
  };

  return [
    ['havn', '0 0 1280 860', harbour, true],
    ['havn-baad', '270 510 290 290', boat, true],
    ['havn-lys', '-440 -440 880 880', ray, true],
    ['havneskilt', '0 0 158 86', signBoard, true],
  ];
};
