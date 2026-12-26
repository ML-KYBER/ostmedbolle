import * as H from './hand.js';

const { C, INK, num, seeded, box, drawn, shape, soft, line, dot, ring } = H;
const { rect, faint, tint, nail, egg, rod, word, turn } = H;

const board = () => {
  const r = seeded(6301);
  const leg = x =>
    shape(box(x, 60, x + 12, 240, r, 34, 1), C.woodMid, 3.2) +
    tint(rect(x + 7, 62, x + 10.5, 238), INK, 0.22) +
    faint(`M${x + 4},190v30`, 1.7, 0.35);
  const specks = Array.from({ length: 46 }, () =>
    dot(32 + r() * 160, 62 + r() * 96, 0.9 + r() * 1.2, r() < 0.5 ? C.woodMid : C.crumb, {
      opacity: '.6',
    }),
  ).join('');
  const tiles = side =>
    Array.from({ length: 5 }, (_, i) => {
      const x = 112 + side * (18 + i * 18);
      const y = 12 + (18 + i * 18) * 0.31;
      return `M${num(x)},${num(y + 2)}L${num(x - side * 3)},47`;
    }).join('');
  return (
    leg(28) +
    leg(184) +
    rod('M40,206H184', 5, C.woodMid) +
    shape(box(16, 46, 208, 174, r, 30, 1.4), C.woodMid, 3.4) +
    shape(box(26, 56, 198, 164, r, 30, 1), '#D8A772', 2.6) +
    soft('M28,58H196V66H35V162H28Z', '#BE8A58') +
    specks +
    [
      [21, 51],
      [203, 51],
      [21, 169],
      [203, 169],
    ]
      .map(([x, y]) => nail(x, y, 2.2))
      .join('') +
    faint('M60,169h50M130,51.500h30M202.500,90v40', 1.6, 0.35) +
    dot(186, 74, 3.4, C.orange, { stroke: INK, 'stroke-width': '1.6' }) +
    dot(181, 151, 3.4, C.sky, { stroke: INK, 'stroke-width': '1.6' }) +
    dot(188, 146, 3.4, C.cheese, { stroke: INK, 'stroke-width': '1.6' }) +
    shape('M34,62L46,61L43,72L35,74Z', C.cream, 1.8) +
    dot(40, 65, 3, C.orange, { stroke: INK, 'stroke-width': '1.6' }) +
    shape(
      drawn(
        [
          [6, 48],
          [112, 12],
          [218, 48],
        ],
        r,
        24,
        1.2,
      ),
      C.plum,
      3.4,
    ) +
    faint(tiles(-1) + tiles(1) + 'M112,14V47', 2, 0.4) +
    line('M36,42L98,21', 2.6, C.plumLight) +
    dot(112, 32, 7, C.cheese, { stroke: INK, 'stroke-width': '2.4' }) +
    dot(110, 31, 1.6, C.cheeseShade) +
    dot(114, 34, 1.1, C.cheeseShade)
  );
};

const crate = (r, x, y, w, h, tone, { gap = 16, mark = '' } = {}) => {
  let slats = '';
  const n = Math.round(h / gap);
  for (let i = 1; i < n; i++) slats += `M${x + 9},${num(y + (h / n) * i)}H${x + w - 9}`;
  return (
    shape(box(x, y, x + w, y + h, r, 30, 1.2), tone, 3.2) +
    line(slats, 2.4, INK, { opacity: '.55' }) +
    tint(rect(x + 9, y + h - 13, x + w - 9, y + h - 2), C.woodDark, 0.4) +
    shape(box(x, y, x + 10, y + h, r, 30, 0.8), C.woodLight, 2.6) +
    shape(box(x + w - 10, y, x + w, y + h, r, 30, 0.8), C.woodMid, 2.6) +
    [y + 8, y + h - 8].map(v => nail(x + 5, v) + nail(x + w - 5, v)).join('') +
    mark
  );
};

const sleepingCat = (x, y) =>
  H.move(
    x,
    y,
    shape('M36,-3Q58,2 60,20Q62,42 50,44Q41,44 44,34Q50,26 44,16Q38,8 28,4Z', C.cheese, 2.8) +
      line('M55,14l4,-2M56,23h5M55,32l5,2', 2.4, C.cheeseShade) +
      shape('M-42,2Q-46,-18 -26,-27Q2,-39 28,-24Q44,-14 42,2Q24,7 0,6Q-26,7 -42,2Z', C.cheese, 3) +
      soft('M-10,4Q18,8 40,1Q42,-6 38,-12Q28,0 -10,4Z', C.cheeseShade) +
      line('M4,-31l3,9M14,-29l3,9M24,-25l2,8', 2.8, C.cheeseShade) +
      shape(
        'M-48,0Q-54,-9 -50,-18L-50,-31L-41,-24Q-33,-27 -25,-23L-16,-29L-16,-15Q-13,-4 -22,2Q-36,8 -48,0Z',
        C.cheese,
        2.8,
      ) +
      soft('M-47.500,-26l5,4l-5,3ZM-18.500,-24.500l-4.500,3.500l4,3.500Z', '#FF9AC8') +
      line('M-45,-9q4,4 8,0M-29,-9q4,4 8,0', 2.2) +
      soft('M-35.500,-4h5l-2.500,3Z', '#FF7FA8') +
      line('M-33,-1.500q-3,4 -6,1.500M-33,-1.500q3,4 6,1.500', 1.6) +
      line('M-47,-4l-9,-1M-46,0l-8,3M-20,-4l8,-1', 1.4, INK, { opacity: '.6' }) +
      shape('M-20,5Q-22,-3 -12,-3Q-2,-3 -3,5Q-11,9 -20,5Z', C.cheeseLight, 2.4),
  );

const crates = () => {
  const r = seeded(6317);
  const cheeseMark =
    shape('M98,144L130,144L130,122Q114,126 98,144Z', C.cheese, 2.4) +
    dot(120, 137, 3, C.cheeseShade) +
    dot(111, 140, 1.8, C.cheeseShade);
  const drum = 'M150,72Q144,120 154,180H214Q224,120 218,72Z';
  return (
    crate(r, 8, 58, 66, 46, C.woodLight, { gap: 15 }) +
    shape(egg(r, 26, 54, 11, 9), C.butter, 2.6) +
    shape(egg(r, 46, 51, 12, 10), C.butter, 2.6) +
    shape(egg(r, 60, 55, 9, 8), C.butter, 2.6) +
    line('M20,51q3,-4 7,-3M40,48q3,-4 7,-3', 2, C.butterLight) +
    soft('M10,60H72V68H10Z', C.woodLight) +
    line('M9,60H73', 2.8) +
    crate(r, 0, 104, 78, 76, C.wood, { gap: 19 }) +
    turn(-3, 39, 143, soft(rect(17, 131, 61, 155), C.cream) + word('Smør', 39, 143, 38, 20)) +
    line('M17.500,132.500L61,130L61.500,154L18.500,156.500Z', 1.8) +
    crate(r, 80, 116, 66, 64, C.woodLight, { gap: 16, mark: cheeseMark }) +
    shape(drum, C.woodDark, 3.4) +
    soft('M196,74H216Q222,120 212.500,178H194Q200,120 196,74Z', '#6F452C') +
    line('M165,76Q160,124 167,178M181,76Q180,124 182,178M198,76Q202,124 197,178', 2, INK, {
      opacity: '.4',
    }) +
    shape('M147,92Q184,99 221,92L222,104Q184,111 146,104Z', C.iron, 2.8) +
    shape('M147,146Q184,153 221,146L219,158Q184,165 149,158Z', C.iron, 2.8) +
    line('M154,97q8,2 16,2.500M153,151q8,2 16,2.500', 2, C.stoneLight) +
    shape('M148,72Q184,61 220,72Q184,83 148,72Z', C.woodMid, 3) +
    ring(184, 128, 5, INK, 2) +
    sleepingCat(184, 71)
  );
};

const nets = () => {
  const r = seeded(6329);
  const COLS = 13;
  const ROWS = 6;
  const at = (u, v) => {
    const x = 26 + u * 208;
    const sag = Math.sin(u * Math.PI);
    const top = 40 + sag * 16;
    const low = 132 + Math.sin(u * Math.PI * 2 + 0.6) * 12 + sag * 14;
    return [x + Math.sin(v * 3 + u * 5) * 3, top + (low - top) * v];
  };
  let mesh = '';
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const a = at(i / COLS, j / ROWS);
      const b = at((i + 1) / COLS, (j + 1) / ROWS);
      const c = at((i + 1) / COLS, j / ROWS);
      const d = at(i / COLS, (j + 1) / ROWS);
      mesh += `M${a.map(num)}L${b.map(num)}M${c.map(num)}L${d.map(num)}`;
    }
  const rim = v => 'M' + Array.from({ length: 15 }, (_, i) => at(i / 14, v).map(num)).join('L');
  const pole = (x, lean) =>
    rod(`M${x},190L${x + lean},22`, 6.4, C.woodMid) +
    line(`M${x + 2.6},180L${x + lean + 2.4},40`, 2, C.woodDark) +
    rod(`M${x - 11},190L${x + lean * 0.4},112L${x + 13},190`, 4, C.woodDark) +
    dot(x + lean, 19, 6, C.plum, { stroke: INK, 'stroke-width': '2.6' });
  const floatAt = u => {
    const [x, y] = at(u, 0);
    return (
      shape(egg(r, x, y, 8, 7, 0.4), C.orange, 2.4) +
      line(`M${num(x - 4)},${num(y - 2)}q1,-2 4,-3`, 1.8, '#FFFFFF')
    );
  };
  const [sx, sy] = at(0.34, 1);
  return (
    pole(26, 0) +
    pole(234, 0) +
    soft(
      `${rim(0)}L${Array.from({ length: 15 }, (_, i) => at(1 - i / 14, 1).map(num)).join('L')}Z`,
      C.leafMid,
      {
        opacity: '.16',
      },
    ) +
    line(mesh, 1.7, C.leafDark, { opacity: '.9' }) +
    line(rim(0), 5) +
    line(rim(0), 2.4, C.rope) +
    line(rim(1), 3.2, C.leafDark) +
    [0.12, 0.31, 0.5, 0.69, 0.88].map(floatAt).join('') +
    [0.08, 0.24, 0.44, 0.6, 0.77, 0.94]
      .map(u => {
        const [x, y] = at(u, 1);
        return shape(egg(r, x, y + 3, 4.4, 5, 0.3), C.stoneDark, 2);
      })
      .join('') +
    turn(
      18,
      sx + 60,
      96,
      shape(
        `M${num(sx + 34)},92Q${num(sx + 44)},76 ${num(sx + 62)},76Q${num(sx + 82)},76 ${num(sx + 92)},94Q${num(sx + 82)},90 ${num(sx + 76)},96Q${num(sx + 62)},88 ${num(sx + 50)},97Q${num(sx + 44)},90 ${num(sx + 34)},92Z`,
        C.crust,
        2.6,
      ) +
        line(
          `M${num(sx + 50)},80l4,13M${num(sx + 62)},77v13M${num(sx + 74)},79l-3,13`,
          1.8,
          C.crustShade,
        ) +
        line(`M${num(sx + 42)},85q8,-6 14,-6`, 2.2, C.crustLight),
    ) +
    turn(
      -6,
      sx - 20,
      sy,
      shape(
        `M${num(sx - 30)},${num(sy - 6)}h14v20q0,6 6,7l8,2q4,3 1,8l-20,0q-9,-1 -9,-9Z`,
        C.cream,
        2.4,
      ) + line(`M${num(sx - 29)},${num(sy)}h12M${num(sx - 29)},${num(sy + 6)}h12`, 2.4, C.red),
    )
  );
};

export default [
  ['tavle', '0 0 224 240', board, false],
  ['kasser', '-4 26 256 155', crates, false],
  ['garn', '0 10 260 181', nets, true],
];
export { crate };
