'use strict';
const { word, C } = require('../hav/haand.js');

const GROUND = 860,
  HORIZON = 672,
  SHORE = 742,
  END = 960,
  LAMP = [196, 432];
const KERB = [
    [4, 670],
    [200, 674],
    [420, 680],
    [600, 686],
    [SHORE, 691],
  ],
  TIDE = [
    [4, 706],
    [200, 712],
    [420, 721],
    [600, 731],
    [SHORE, 742],
  ];
const EDGE = 'var(--havn-streg, #5B4E78)',
  WALL = 'var(--bag-mur, #B3BACB)',
  ROOF = 'var(--bag-tag, #8D98B1)',
  PANE = 'var(--bag-rude, #D3DBE6)',
  LIT = 'var(--bag-lys, #D3DBE6)',
  FAR = 'var(--havn-fjern, #A9C6DE)',
  WATER = [
    'var(--havn-vand-1, #9AD5F3)',
    'var(--havn-vand-2, #74C3EF)',
    'var(--havn-vand-3, #53ABDF)',
  ],
  FOAM = 'var(--havn-skum, #F4FBFE)',
  RED = 'var(--havn-roed, #EE7B5C)',
  PALE = 'var(--havn-lys, #FFF6E2)',
  CHEESE = 'var(--havn-ost, #FFC25E)',
  CHEESE_DARK = 'var(--havn-ost-moerk, #E3A047)',
  BREAD = 'var(--havn-broed, #E0A464)',
  BREAD_DARK = 'var(--havn-broed-moerk, #C98A50)',
  TIMBER = 'var(--havn-trae, #C49A78)',
  TIMBER_DARK = 'var(--havn-trae-moerk, #A67F66)',
  STONE = 'var(--havn-sten, #A89BC0)',
  GLOW = 'var(--havn-straale, #FFF3C4)';

module.exports = kit => {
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

  const along = (line, x) => {
    const next = Math.max(
      1,
      line.findIndex(([at]) => at >= x),
    );
    const [[x1, y1], [x2, y2]] = [line[next - 1], line[next]];
    return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
  };

  const quay = r => {
    const under = (line, by) => line.map(([x, y]) => [x, y + by]).reverse();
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

  const lighthouse = r => {
    const [x, y] = LAMP;
    const side = level => 21 + (level - 470) * 0.062;
    const band = (a, b) =>
      soft(
        `M${num(x - side(a))},${a}H${num(x + side(a))}L${num(x + side(b))},${b}H${num(x - side(b))}Z`,
        RED,
      );
    const tower = drawn(
      [
        [x - side(470), 470],
        [x + side(470), 470],
        [x + side(696), 696],
        [x - side(696), 696],
      ],
      r,
      34,
      0.8,
    );
    return (
      ink(tower, PALE) +
      band(502, 540) +
      band(578, 618) +
      band(656, 694) +
      soft(
        `M${x + 7},472H${num(x + side(470) - 1)}L${num(x + side(694) - 1)},694H${x + 14}Z`,
        EDGE,
      ).replace('/>', ' opacity=".14"/>') +
      `<path d="${tower}" fill="none" stroke="${EDGE}" stroke-width="3"/>` +
      ink(`M${x - 7},562v-10a7,7 0 0 1 14,0v10Z`, WALL, 2.4) +
      ink(`M${x - 7},641v-10a7,7 0 0 1 14,0v10Z`, WALL, 2.4) +
      ink(box(x - 17, 414, x + 17, 460, r, 20, 0.6), 'var(--havn-lampe, #FFE27F)', 2.8) +
      stroke(`M${x - 6},415V459M${x + 6},415V459`, 2) +
      ink(box(x - 30, 458, x + 30, 471, r, 20, 0.8), ROOF, 2.8) +
      stroke(
        `M${x - 30},458V442M${x + 30},458V442M${x - 30},443H${x - 18}M${x + 18},443H${x + 30}`,
        2.4,
      ) +
      ink(`M${x - 25},416Q${x - 8},404 ${x},384Q${x + 8},404 ${x + 25},416Z`, RED, 2.8) +
      stroke(`M${x},384V372`, 3) +
      ink(
        drawn(
          [
            [x - 122, 716],
            [x - 84, 698],
            [x - 40, 684],
            [x + 6, 690],
            [x + 48, 682],
            [x + 88, 698],
            [x + 126, 716],
          ],
          r,
          24,
          2,
        ),
        STONE,
      ) +
      stroke(`M${x - 74},704q16,-8 30,-6M${x + 30},700q18,-6 34,2`, 2.2) +
      stroke(`M${x - 134},718q14,-9 28,0t28,0M${x + 74},719q14,-9 28,0t28,0`, 3.4, FOAM)
    );
  };

  const ray = () =>
    `<path d="M0,-5L430,-58Q446,0 430,58L0,5Z" fill="${GLOW}" opacity="var(--havn-straale-styrke, .5)"/><path d="M0,-3L430,-26Q436,0 430,26L0,3Z" fill="${GLOW}" opacity="var(--havn-straale-styrke, .5)"/>`;

  const masts = () => {
    const mast = (x, top, foot) =>
      stroke(`M${x},${top + 8}L${x - 50},${foot}M${x},${top + 8}L${x + 48},${foot}`, 1.8) +
      stroke(`M${x},${foot}V${top}`, 6) +
      stroke(`M${x},${foot - 2}V${top + 2}`, 2.4, TIMBER) +
      ink(`M${x + 3},${top}l27,8l-27,9Z`, RED, 2.2);
    return (
      mast(562, 520, 734) +
      ink('M548,714H584L590,734H542Z', PALE, 2.4) +
      soft('M554,719H564V728H552ZM570,719H580L583,728H570Z', PANE) +
      ink('M500,728Q556,740 612,729L598,764H518Z', RED, 2.6) +
      soft('M505,739Q556,750 607,740L605,746Q556,756 508,746Z', PALE) +
      mast(668, 548, 738) +
      ink('M612,734Q664,745 728,733L712,768H628Z', PALE, 2.6) +
      soft('M618,746Q664,756 722,745L719,752Q664,762 621,752Z', WATER[2]) +
      stroke('M506,767q12,-7 24,0t24,0 24,0 24,0M618,771q12,-7 24,0t24,0 24,0 24,0', 3, FOAM)
    );
  };

  const jetty = r => {
    const posts = [526, 606, 686];
    return (
      posts.map(x => ink(box(x, 786, x + 17, GROUND + 8, r, 26, 0.8), TIMBER_DARK, 2.8)).join('') +
      ink(box(506, 772, SHORE + 20, 792, r, 40, 1.2), TIMBER, 3) +
      stroke(Array.from({ length: 7 }, (_, i) => `M${534 + i * 32},775V790`).join(''), 1.8).replace(
        '/>',
        ' opacity=".45"/>',
      ) +
      ink(box(514, 746, 528, 773, r, 12, 0.6), TIMBER_DARK, 2.6) +
      posts.map(x => stroke(`M${x - 9},${828}q9,-7 18,0t18,0`, 3, FOAM)).join('')
    );
  };

  const boat = () => {
    const sail =
      'M428,540Q428,533 422,537Q378,612 326,682Q320,692 332,694L418,702Q428,703 428,695Z';
    return (
      stroke('M436,718V528', 8.4) +
      stroke('M436,716V530', 4, TIMBER_DARK) +
      stroke('M436,540L508,700', 2.2) +
      ink(sail, CHEESE) +
      soft(
        'M418,546L426.500,540V695Q426,701 418,700.500L408,699Q420,680 420,630Q421,580 418,546Z',
        CHEESE_DARK,
      ) +
      [
        [398, 668, 13],
        [360, 676, 9],
        [404, 622, 10],
        [376, 640, 6],
        [410, 582, 6.4],
      ]
        .map(
          ([x, y, a]) =>
            `<circle cx="${x}" cy="${y}" r="${a}" fill="${CHEESE_DARK}" stroke="${EDGE}" stroke-width="2.4"/>`,
        )
        .join('') +
      ink('M440,530Q458,524 472,534T500,540L490,547L501,556Q480,552 466,553T440,554Z', RED, 2.6) +
      ink('M300,706Q306,770 376,774H470Q522,770 540,700Q420,738 300,706Z', BREAD) +
      soft('M310,738Q328,770 376,772.500H470Q508,769 524,738Q424,764 310,738Z', BREAD_DARK) +
      ink(
        'M298,704Q306,722 318,722Q328,724 332,736Q338,744 344,732Q350,724 368,728Q382,730 388,744Q396,752 400,738Q410,728 432,730Q444,730 450,742Q456,750 462,734Q476,726 494,722Q502,736 508,726Q514,716 530,714L538,702Q420,736 298,704Z',
        CHEESE,
        2.4,
      ) +
      ink(
        'M292,700Q294,690 306,693Q420,718 530,686Q544,684 544,694Q542,702 534,704Q420,737 300,710Q290,708 292,700Z',
        BREAD,
        2.8,
      ) +
      [312, 344, 378, 414, 450, 484, 516]
        .map(
          (x, i) =>
            `<ellipse cx="${x}" cy="${[702, 708, 712, 713, 711, 706, 698][i]}" rx="5" ry="2.600" fill="${PALE}" stroke="${EDGE}" stroke-width="1.200"/>`,
        )
        .join('') +
      stroke('M284,772q14,-9 28,0t28,0 28,0 28,0 28,0 28,0 28,0 28,0 28,0', 4.4, FOAM)
    );
  };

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
