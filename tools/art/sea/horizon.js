import * as H from './hand.js';

const { num, seeded, soft, line, drawn, poly } = H;

const FAR = 'var(--fjernt, #A9C6DE)';
const PALE = 'var(--fjernt-lys, #C4D9EA)';
const DEEP = 'var(--fjernt-dyb, #93B5D2)';
const BASE = 180;

const far = () => {
  const r = seeded(6503);
  const mound = (x, w, h) =>
    soft(
      `M${x},${BASE}Q${x + w * 0.24},${BASE - h} ${x + w / 2},${BASE - h}T${x + w},${BASE}Z`,
      FAR,
    );
  const cheeseHill = `M960,${BASE}L960,124Q960,113 971,109L1150,54Q1166,50 1166,64L1166,${BASE}H1106Q1104,134 1074,134Q1046,134 1044,${BASE}Z`;
  const blades = [0, 90, 180, 270]
    .map(
      a =>
        `<g transform="rotate(${a + 24} 1420 72)">${line('M1420,72V20', 5, FAR)}${soft('M1422,58H1434V20H1422Z', PALE)}${line('M1422,49H1434M1422,40H1434M1422,30H1434', 1.8, FAR)}</g>`,
    )
    .join('');
  return (
    mound(330, 230, 12) +
    mound(720, 170, 17) +
    soft(`M150,${BASE}Q186,160 230,162Q288,160 330,${BASE}Z`, FAR) +
    soft(
      drawn(
        [
          [216, 164],
          [223, 62],
          [247, 62],
          [254, 164],
        ],
        r,
        22,
        0.6,
      ),
      FAR,
    ) +
    soft('M221,96L249,96L250.500,117H219.500ZM217.500,139H252.500L254,158H216Z', PALE) +
    soft('M214,56H256V63H214ZM222,40H248V57H222ZM218,41L235,24L252,41Z', FAR) +
    soft('M227,44H243V55H227Z', PALE) +
    soft(
      `M560,${BASE}Q566,140 588,138Q592,116 612,118Q622,98 640,104Q650,88 664,96Q676,116 690,118Q700,142 712,144Q724,164 726,${BASE}Z`,
      FAR,
    ) +
    line('M590,150q18,8 40,0M612,128q14,7 30,0M640,162q22,8 48,0', 3, PALE) +
    line('M656,96V66', 4, FAR) +
    soft('M657,66h22l-6,6l6,7h-22Z', FAR) +
    soft(cheeseHill, FAR) +
    soft('M971,109L1150,54Q1166,50 1166,64V74Q1040,104 961,131V124Q961,113 971,109Z', PALE) +
    [
      [1000, 146, 11],
      [1140, 96, 10],
      [1030, 122, 6],
      [1140, 150, 13],
    ]
      .map(([x, y, a]) => H.oblong(x, y, a, a * 0.86, 0, DEEP))
      .join('') +
    soft(`M1300,${BASE}Q1340,150 1420,150T1540,${BASE}Z`, FAR) +
    soft(
      poly([
        [1398, 156],
        [1405, 80],
        [1435, 80],
        [1442, 156],
      ]),
      FAR,
    ) +
    soft('M1402,82Q1406,58 1420,58Q1434,58 1438,82Z', DEEP) +
    soft('M1414,132H1426V156H1414ZM1415,98H1425V110H1415Z', PALE) +
    blades +
    line(
      'M1330,166v-10M1342,162v-11M1354,159v-11M1470,157v-11M1484,160v-11M1498,164v-11',
      3,
      PALE,
    ) +
    soft(`M60,${BASE}l4,-7h30l5,7ZM78,172V148l14,20Z`, PALE)
  );
};

const wave = (fill, foam, dark, seedValue, crest, top) => () => {
  const n = 5;
  const w = 400 / n;
  const lift = [0, 3, -2, 2, -1];
  let edge = '';
  for (let i = 0; i < n; i++) {
    const x = i * w;
    const a = crest + lift[i];
    edge += `C${num(x + w * 0.2)},${top + 3} ${num(x + w * 0.3)},${num(top - a)} ${num(x + w * 0.52)},${num(top - a)}C${num(x + w * 0.74)},${num(top - a)} ${num(x + w * 0.8)},${top - 3} ${num(x + w)},${top}`;
  }
  const small = (x, y, s, color, width) =>
    line(
      `M${x},${y}q${8 * s},${-7 * s} ${16 * s},0t${16 * s},0${s > 1.1 ? `t${16 * s},0` : ''}`,
      width,
      color,
    );
  const curls = Array.from({ length: n }, (_, i) => {
    const x = i * w + w * 0.52;
    const y = top - crest - lift[i];
    return line(`M${num(x - 6)},${num(y + 9)}q${num(9)},-5 18,1`, 2.6, foam, { opacity: '.8' });
  }).join('');
  return (
    soft(`M0,${top}${edge}V120H0Z`, fill) +
    curls +
    line(`M0,${top}${edge}`, 4.4, foam).replace(' stroke-linecap="round"', '') +
    small(34, top + 28, 1.2, foam, 3) +
    small(214, top + 24, 0.9, foam, 2.6) +
    small(318, top + 44, 1.3, foam, 3) +
    small(118, top + 48, 1.1, dark, 3.2) +
    small(262, top + 66, 1.2, dark, 3.2) +
    small(24, top + 72, 1, dark, 3) +
    small(150, top + 78, 1.2, foam, 2.8) +
    small(330, top + 88, 0.9, dark, 3)
  );
};

export default [
  ['fjernt', `0 0 1600 ${BASE}`, far, false],
  [
    'boelge-1',
    '0 0 400 120',
    wave(
      'var(--vand-for, #2F86C4)',
      'var(--skum, #FFFDF6)',
      'var(--vand-streg, #256FA8)',
      1,
      12,
      16,
    ),
    false,
  ],
  [
    'boelge-2',
    '0 0 400 120',
    wave(
      'var(--vand-bag, #4AA4DC)',
      'var(--skum-bag, #D8F0FB)',
      'var(--vand-for, #2F86C4)',
      2,
      9,
      14,
    ),
    false,
  ],
];
