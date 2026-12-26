import * as H from './kit.js';

const { C, INK, CREAM, CHEESE, num, seeded, box, drawn, shape, soft, line, rect, egg, tint } = H;

const BRICKS = ['#D2683F', '#C85C36', '#DB7A4E', '#BF5230'];
const [CX, FLOOR, HALF, SPRING] = [500, 680, 210, 470];
const GLOWS = [
  [345, 1],
  [420, 0.82],
  [480, 0.55],
  [530, 0.28],
  [585, 0.1],
];

const wall = () => {
  const r = seeded(23);
  const clear = (top, bottom) => {
    if (top > FLOOR) return 0;
    const near = bottom >= SPRING ? 0 : SPRING - bottom;
    return near < HALF ? Math.sqrt(HALF ** 2 - near ** 2) + 12 : 0;
  };
  const rings = GLOWS.map(() => '');
  for (let row = 0; row < 14; row++) {
    const y = -62 + row * 78;
    const gap = clear(y, y + 78);
    const from = -110 + (row % 2 ? 75 : 0);
    for (let column = 0; column < 8; column++) {
      const x = from + column * 150;
      const far = Math.hypot(x + 75 - CX, (y + 39 - SPRING) * 1.05);
      const ring = GLOWS.findIndex(([reach]) => far < reach);
      if (ring < 0) continue;
      const spans = gap
        ? [
            [x, Math.min(x + 150, CX - gap)],
            [Math.max(x, CX + gap), x + 150],
          ]
        : [[x, x + 150]];
      for (const [left, right] of spans) {
        if (right - left < 4) continue;
        rings[ring] += soft(rect(left - 0.4, y - 0.4, right + 0.4, y + 78.4), '#7E3820');
        const [x1, x2] = [Math.max(x + 5, left), Math.min(x + 145, right)];
        if (x2 - x1 < 16) continue;
        rings[ring] += soft(box(x1, y + 5, x2, y + 73, r, 75, 3), BRICKS[Math.floor(r() * 4)]);
        if (r() < 0.3 && x2 - x1 > 90)
          rings[ring] += line(
            `M${num(x1 + 21)},${num(y + 24)}h${num(18 + r() * 24)}`,
            4,
            '#F0A07C',
            {
              opacity: '.6',
            },
          );
      }
    }
  }
  return rings.map((bricks, i) => `<g opacity="${GLOWS[i][1]}">${bricks}</g>`).join('');
};

const stoneColour = i => {
  if (i === 5) return C.trim;
  return i % 2 ? '#F0C39A' : '#E5AE80';
};

const arch = () => {
  const r = seeded(29);
  let stones = '';
  for (let i = 0; i < 11; i++) {
    const a = Math.PI + (Math.PI * i) / 11 + 0.02;
    const b = Math.PI + (Math.PI * (i + 1)) / 11 - 0.02;
    const at = (radius, angle) =>
      `${num(CX + radius * Math.cos(angle))},${num(SPRING + radius * Math.sin(angle))}`;
    const [inner, outer] = [HALF + 4, HALF + 92];
    stones += shape(
      `M${at(inner, a)}L${at(outer, a)}A${outer},${outer} 0 0 1 ${at(outer, b)}L${at(inner, b)}A${inner},${inner} 0 0 0 ${at(inner, a)}Z`,
      stoneColour(i),
      6,
    );
  }
  for (const i of [0, 1])
    for (const side of [-1, 1]) {
      const y = SPRING + 6 + i * 102;
      const [x1, x2] = [CX + side * (HALF + 4), CX + side * (HALF + 92)];
      stones += shape(
        box(Math.min(x1, x2), y, Math.max(x1, x2), y + 94, r, 30, 2),
        i % 2 ? '#E5AE80' : '#F0C39A',
        6,
      );
    }
  const curve = radius =>
    `M${CX - radius},${FLOOR}V${SPRING}A${radius},${radius} 0 0 1 ${CX + radius},${SPRING}V${FLOOR}`;
  return (
    line(curve(HALF + 48), 88, '#7E3820', { 'stroke-linecap': 'butt' }) +
    line(curve(HALF), 6) +
    stones +
    shape(box(CX - HALF - 130, FLOOR, CX + HALF + 130, FLOOR + 62, r, 40, 2), C.stoneLight, 6) +
    soft(rect(CX - HALF - 122, FLOOR + 40, CX + HALF + 122, FLOOR + 58), C.stoneDark)
  );
};

const flame = (seed, tall) => () => {
  const r = seeded(seed);
  const wave = () => (r() - 0.5) * 12;
  const tongue = (paint, w, h, color, dy) =>
    paint(
      `M${num(100 - w)},${num(196 - dy)}C${num(100 - w * 1.25)},${num(196 - h * 0.45)} ${num(100 - w * 0.3 + wave())},${num(196 - h * 0.5)} ${num(100 + wave())},${num(196 - h)}C${num(100 + w * 0.2)},${num(196 - h * 0.62)} ${num(100 + w * 1.3)},${num(196 - h * 0.5)} ${num(100 + w)},${num(196 - dy)}Q100,${num(204 - dy)} ${num(100 - w)},${num(196 - dy)}Z`,
      color,
    );
  return (
    tongue((d, color) => shape(d, color, 2.8), 56, tall, '#E0501D', 0) +
    tongue(soft, 40, tall * 0.74, '#FF8A2C', 0) +
    tongue(soft, 25, tall * 0.5, CHEESE, 0) +
    tongue(soft, 12, tall * 0.28, '#FFF0A8', 0)
  );
};

const peel = () => {
  const r = seeded(9);
  return (
    shape(box(262, 560, 338, 1100, r, 60, 3), C.woodMid, 9) +
    line('M286,590V1080', 5, C.woodDark, { opacity: '.6' }) +
    shape(
      drawn(
        [
          [40, 60],
          [120, 16],
          [480, 16],
          [560, 60],
          [566, 500],
          [420, 590],
          [180, 590],
          [34, 500],
        ],
        r,
        44,
        2.6,
      ),
      C.wood,
      10,
    ) +
    line('M70,150H200M250,120H420M450,210H532M66,330H150M210,470H380M430,410H530', 6, C.woodMid, {
      opacity: '.55',
    }) +
    line('M74,76Q100,50 150,44H300', 9, C.woodLight)
  );
};

const dough = () => {
  const r = seeded(15);
  return (
    shape(egg(r, 50, 58, 42, 29, 1.4), '#F7E6C4', 3.6) +
    tint(egg(seeded(16), 51, 74, 27, 8, 0.8), '#D9B98A', 0.55) +
    line('M22,48Q32,36 50,34', 5, '#FFFDF4') +
    line('M30,55Q36,60 42,55M58,55Q64,60 70,55', 3) +
    `<ellipse cx="50" cy="66" rx="3.4" ry="3" fill="${INK}"/>` +
    `<ellipse cx="26" cy="64" rx="5.4" ry="3.2" fill="#FF8FA3" opacity=".5"/><ellipse cx="74" cy="64" rx="5.4" ry="3.2" fill="#FF8FA3" opacity=".5"/>`
  );
};

const zzz = () => line('M20,24H52L20,62H52', 12) + line('M20,24H52L20,62H52', 5.4, CREAM);

export default [
  ['mur', '0 0 1000 1000', wall],
  ['bue', '0 0 1000 1000', arch],
  ['flamme-a', '20 0 160 204', flame(3, 176)],
  ['flamme-b', '20 0 160 204', flame(8, 150)],
  ['flamme-c', '20 0 160 204', flame(14, 190)],
  ['spade', '0 0 600 1100', peel],
  ['dej', '0 0 100 100', dough],
  ['bolle-a', '0 0 100 100', () => H.facelessBun(seeded(41), 50, 86, 88, 'grin')],
  ['bolle-b', '0 0 100 100', () => H.facelessBun(seeded(43), 50, 86, 88, 'smile')],
  ['sover', '0 0 72 84', zzz],
];
