import * as H from './hand.js';

const { C, INK, num, seeded, box, drawn, shape, soft, line, dot, ring } = H;
const { rect, faint, tint, nail, oblong, egg, rod, curve } = H;

const LENGTH = 1480;
const BOARD = 74;
const SLAB = 30;
const BEAM = 48;
const DEEP = 380;
const WET = 92;
const TONES = [C.wood, '#D39859', C.woodLight, C.wood, '#CC9152'];

const level = (r, x1, x2, y, amount) => {
  const points = [
    [x1, y],
    [x1 + 20, y],
  ];
  for (let x = x1 + 57; x < x2 - 40; x += 37) points.push([x, y + (r() - 0.5) * amount]);
  points.push([x2 - 20, y], [x2, y]);
  return curve(points, false);
};

const deck = (r, x1, x2, tones = TONES) => {
  let boards = '';
  let seams = '';
  let details = '';
  for (let x = x1, i = 0; x < x2 - 1; x += BOARD, i++) {
    const end = Math.min(x2, x + BOARD);
    boards += soft(rect(x, 0, end, SLAB), tones[(i * 3) % tones.length]);
    boards += tint(rect(x, SLAB - 8, end, SLAB), C.woodMid, 0.45);
    if (x > x1) seams += `M${num(x)},1L${num(x + (r() - 0.5) * 2)},${SLAB}`;
    details += nail(x + 11, 9, 2) + nail(end - 11, 9.6, 2);
    if (r() < 0.6 && end - x > 60) {
      const gx = x + 20 + r() * 14;
      details += faint(`M${num(gx)},16q12,-4 24,0t18,-1`, 1.7, 0.24);
    }
    if (r() < 0.22 && end - x > 60)
      details +=
        oblong(x + 40, 17, 5, 3, 0, C.woodMid) +
        faint(`M${x + 29},17q11,-8 22,0q-11,8 -22,0Z`, 1.5, 0.26);
  }
  return (
    soft(rect(x1, SLAB, x2, BEAM), C.woodMid) +
    tint(rect(x1, SLAB, x2, SLAB + 5), INK, 0.28) +
    boards +
    line(`M${x1},5.5H${x2}`, 3, C.crumb, { opacity: '.75', 'stroke-linecap': 'butt' }).replace(
      / stroke-linecap="round"/,
      '',
    ) +
    faint(seams, 2.2, 0.5) +
    details
  );
};

const mussels = (r, x, y) =>
  [
    [0, 0, 20],
    [8, 4, -16],
    [2, 9, 40],
    [-6, 7, -30],
  ]
    .map(([dx, dy, a]) => oblong(x + dx, y + dy + r(), 5.4, 3.2, a, C.navy, 1.4))
    .join('');

const post = (r, x, w = 32, crust = true) => {
  const algae = `M${x + 1.5},${WET + 6}Q${x + w * 0.2},${WET - 6} ${x + w * 0.36},${WET + 3}T${x + w * 0.7},${WET}T${x + w - 1.5},${WET + 4}V${WET + 13}Q${x + w * 0.8},${WET + 22} ${x + w * 0.66},${WET + 12}Q${x + w * 0.5},${WET + 26} ${x + w * 0.36},${WET + 13}Q${x + w * 0.2},${WET + 20} ${x + 1.5},${WET + 12}Z`;
  const d = box(x, BEAM - 2, x + w, DEEP + 4, r, 34, 1.4);
  return (
    shape(d, C.woodMid, 3.2) +
    soft(rect(x + 1.6, WET + 5, x + w - 1.6, DEEP + 2), C.woodWet) +
    tint(rect(x + w * 0.62, BEAM, x + w - 1.5, DEEP + 2), INK, 0.2) +
    tint(rect(x + 1.5, BEAM, x + w - 1.5, BEAM + 9), INK, 0.3) +
    soft(algae, C.leafMid) +
    line(`M${x + 5},${WET + 5}q3,-4 6,0`, 1.8, C.leaf) +
    faint(
      `M${x + 9},${BEAM + 15}v24M${x + 16},${BEAM + 22}v13M${x + 10},${WET + 50}v40M${x + 15},${WET + 110}v52`,
      1.7,
      0.3,
    ) +
    line(`M${x},${BEAM}V${DEEP}M${x + w},${BEAM}V${DEEP}`, 3.2) +
    (crust ? mussels(r, x + 12, WET + 30) : '')
  );
};

const bagelFender = (r, x, y) => {
  const seeds = Array.from({ length: 9 }, (_, i) => {
    const t = (i / 9) * Math.PI * 2 + 0.3;
    return oblong(
      x + 17 * Math.cos(t),
      y + 17 * Math.sin(t),
      2.6,
      1.5,
      (t * 180) / Math.PI + 40,
      C.seed,
    );
  }).join('');
  return (
    line(`M${x},22V${y - 22}`, 6) +
    line(`M${x},22V${y - 22}`, 2.8, C.rope) +
    shape(egg(r, x, y, 27, 26), C.crust, 3.2) +
    tint(
      `M${x - 14},${y + 22}Q${x + 14},${y + 25} ${x + 25},${y - 4}Q${x + 12},${y + 16} ${x - 14},${y + 22}Z`,
      C.crustShade,
      1,
    ) +
    line(`M${x - 20},${y - 6}q5,-13 17,-15`, 3.4, C.crustLight) +
    seeds +
    shape(egg(r, x, y, 8.4, 8), C.woodWet, 2.8)
  );
};

const swag = (x1, x2, y, sag) => {
  const d = `M${x1},${y}Q${(x1 + x2) / 2},${y + sag * 2} ${x2},${y}`;
  return line(d, 6.4) + line(d, 3.2, C.rope);
};

const dock = () => {
  const r = seeded(6011);
  const at = [132, 428, 724, 1020, 1316];
  const brace = (x1, x2) => rod(`M${x1 + 26},${BEAM + 14}L${x2 + 6},${WET + 74}`, 9, C.woodDark);
  return (
    brace(at[0], at[1]) +
    rod(`M${at[3] + 26},${WET + 74}L${at[4] + 6},${BEAM + 14}`, 9, C.woodDark) +
    at.map((x, i) => post(r, x, 32, i % 2 === 0)).join('') +
    deck(r, 0, LENGTH) +
    line(level(r, 0, LENGTH, 0, 1.6), 3.4) +
    line(level(r, 0, LENGTH, SLAB, 1.4), 2.4) +
    line(level(r, 0, LENGTH, BEAM, 1.4), 3.2) +
    at.map(x => dot(x + 16, 39, 4, C.stone, { stroke: INK, 'stroke-width': '2' })).join('') +
    swag(444, 736, 40, 22) +
    dot(444, 40, 3.4, INK) +
    dot(736, 40, 3.4, INK) +
    bagelFender(r, 580, 82) +
    bagelFender(r, 1186, 78) +
    shape('M884,14q8,-9 17,-3q6,5 1,11l-15,1q-7,-3 -3,-9Z', C.cheese, 2) +
    dot(893, 15, 1.8, C.cheeseShade)
  );
};

const bollard = (r, x) =>
  shape(
    drawn(
      [
        [x - 11, 2],
        [x - 9, -30],
        [x + 9, -30],
        [x + 11, 2],
      ],
      r,
      10,
      0.8,
    ),
    C.iron,
    3.2,
  ) +
  tint(`M${x + 3},-28L${x + 7.5},-28L${x + 9.5},0L${x + 4},0Z`, INK, 0.3) +
  shape(egg(r, x, -36, 17, 9.5), C.iron, 3.2) +
  line(`M${x - 9},-39q5,-4 11,-3`, 2.8, C.stoneLight) +
  [-19, -13]
    .map(y => rod(`M${x - 11},${y}Q${x},${y + 5} ${x + 11},${y - 1}`, 3.4, C.rope))
    .join('') +
  rod(`M${x + 11},-14Q${x + 24},-8 ${x + 22},8Q${x + 19},22 ${x + 27},26`, 3, C.rope);

const end = () => {
  const r = seeded(6029);
  const rungs = Array.from({ length: 7 }, (_, i) =>
    rod(`M104,${-2 + i * 34}H128`, 4.4, C.stoneLight),
  ).join('');
  return (
    post(r, 62, 36) +
    deck(r, 0, 102, ['#CC9152', C.wood]) +
    line('M0,0H100', 3.4) +
    line(`M0,${SLAB}H101`, 2.4) +
    line(`M0,${BEAM}H101`, 3.2) +
    line(`M101,0Q103,24 101,${BEAM}`, 3.4) +
    dot(80, 39, 4, C.stone, { stroke: INK, 'stroke-width': '2' }) +
    rungs +
    rod('M102,232V-34Q102,-46 92,-46Q84,-46 84,-34V-2', 4.4, C.orange) +
    rod('M130,232V-34Q130,-46 120,-46H116', 4.4, C.orange) +
    bollard(r, 40) +
    ring(12, 39, 5, 'none', 2.6)
  );
};

export default [
  ['dok', `0 0 ${LENGTH} ${DEEP}`, dock, true],
  ['dok-ende', `0 -60 140 ${DEEP + 60}`, end, true],
];
