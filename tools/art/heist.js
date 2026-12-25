'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '../..');
const G = require(path.join(ROOT, 'tools/art/gade.js'));
const { INK, CREAM, PAPER, CHEESE, ORANGE, BARK, WOOD, CRUST, RED } = G;
const {
  num,
  seeded,
  curve,
  wobble,
  oval,
  star,
  drawn,
  box,
  shape,
  soft,
  line,
  dot,
  ring,
  poly,
  bun,
} = G;
const OUT = process.argv[2] || path.join(ROOT, 'site/assets/heist.svg');
const BLUE = '#3F66BD',
  BLUE_DARK = '#2F4C93',
  LAMP = '#4DA8FF',
  DOME = '#F0AE55',
  GLASS = '#C4E6F6',
  STEEL = '#C9CED6',
  SLATE = '#5A4A42',
  GLOW = '#FFE9A8';

const letters = (text, cx, cy, w, h, color) => {
  const out = execFileSync('python3', [path.join(ROOT, 'tools/art/skrift.py')], {
    input: JSON.stringify([{ text, cx, cy, max_w: w, max_h: h, steps: 10 }]),
    cwd: ROOT,
  });
  return soft(JSON.parse(out)[0], color);
};
const loose = (points, r, a = 1) => curve(wobble(points, r, a));
const halfOval = (cx, base, rx, ry, flat = 2) => [
  ...Array.from({ length: 17 }, (_, i) => {
    const t = Math.PI + (Math.PI * i) / 16;
    return [cx + rx * Math.cos(t), base + ry * Math.sin(t)];
  }),
  [cx + rx * 0.6, base + flat],
  [cx, base + flat],
  [cx - rx * 0.6, base + flat],
];
const seedAt = (x, y, a, k = 1) =>
  `<ellipse cx="${x}" cy="${y}" rx="${num(3.4 * k)}" ry="${num(1.8 * k)}" transform="rotate(${a} ${x} ${y})" fill="#B47A3E"/>`;

const officer = (r, x, y, w, tash, uniform) => {
  const s = w / 100,
    at = (a, b) => [x + a * s, y + b * s],
    ink = Math.max(2.2, 3 * s);
  const p = list => list.map(([a, b]) => at(a, b));
  const L = (a, b) => `${num(x + a * s)},${num(y + b * s)}`;
  let body = bun(r, x, y, w, 'look');
  if (uniform) body = body.replace(`fill="${CRUST}"`, `fill="${BLUE}"`);
  return (
    body +
    line(`M${L(-23, -56)}L${L(-8, -53)}M${L(8, -53)}L${L(23, -56)}`, Math.max(2, 3.4 * s)) +
    (tash
      ? soft(
          loose(
            p([
              [-19, -32],
              [-11, -41],
              [0, -38],
              [11, -41],
              [19, -32],
              [9, -31],
              [0, -34],
              [-9, -31],
            ]),
            r,
            0,
          ),
          BARK,
        )
      : '') +
    shape(
      loose(
        p([
          [-33, -60],
          [-44, -80],
          [-30, -92],
          [0, -97],
          [30, -93],
          [44, -80],
          [34, -60],
          [0, -63],
        ]),
        r,
        s,
      ),
      BLUE,
      ink,
    ) +
    shape(
      loose(
        p([
          [-34, -69],
          [0, -73],
          [35, -69],
          [36, -58],
          [0, -62],
          [-35, -58],
        ]),
        r,
        s * 0.6,
      ),
      BLUE_DARK,
      ink,
    ) +
    shape(
      loose(
        p([
          [0, -64],
          [34, -62],
          [54, -55],
          [46, -51],
          [24, -54],
          [2, -56],
        ]),
        r,
        0,
      ),
      BARK,
      ink * 0.8,
    ) +
    shape(`M${L(-8, -76)}L${L(8, -76)}L${L(6, -89)}Z`, CHEESE, ink * 0.7)
  );
};
const lampBody = (x, y) =>
  shape(
    `M${x - 13},${y + 7}Q${x - 13},${y - 8} ${x},${y - 8}Q${x + 13},${y - 8} ${x + 13},${y + 7}Z`,
    LAMP,
    2.8,
  ) +
  line(`M${x - 7},${y + 2}Q${x - 6},${y - 3} ${x - 2},${y - 4}`, 2.4, '#FFFFFF', {
    opacity: '.85',
  });

const car = () => {
  const r = seeded(907),
    glass = p => shape(loose(p, r, 0.8), GLASS, 2.8);
  return (
    shape(box(2, 99, 24, 109, r, 10, 0.6), SLATE, 2.8) +
    shape(box(196, 99, 218, 109, r, 10, 0.6), SLATE, 2.8) +
    shape(
      loose(
        [
          [20, 42],
          [110, 40],
          [200, 42],
          [207, 66],
          [203, 74],
          [110, 76],
          [18, 74],
          [13, 66],
        ],
        r,
      ),
      CHEESE,
      3.2,
    ) +
    glass([
      [36, 46],
      [60, 45],
      [88, 45],
      [89, 65],
      [60, 68],
      [30, 67],
    ]) +
    line('M44,60L54,50M54,61L63,52', 2.4, '#FFFFFF', { opacity: '.8' }) +
    glass([
      [100, 45],
      [150, 45],
      [184, 46],
      [193, 67],
      [150, 68],
      [100, 67],
    ]) +
    shape(loose(halfOval(110, 47, 98, 31), r), DOME, 3.4) +
    line('M30,38Q44,27 66,23', 4, '#FFE0A6') +
    seedAt(80, 28, -15) +
    seedAt(60, 35, 20) +
    seedAt(98, 33, 10) +
    seedAt(180, 34, 30) +
    seedAt(37, 42, -20) +
    officer(r, 146, 81, 58, true) +
    shape(
      loose(
        [
          [9, 74],
          [22, 67],
          [60, 66],
          [110, 65],
          [160, 66],
          [200, 67],
          [211, 76],
          [214, 92],
          [208, 110],
          [188, 115],
          [110, 116],
          [32, 115],
          [14, 110],
          [7, 92],
        ],
        r,
      ),
      CRUST,
      3.4,
    ) +
    shape(
      loose(
        [
          [10, 72],
          [40, 71],
          [110, 70],
          [180, 71],
          [210, 72],
          [213, 84],
          [211, 97],
          [160, 98],
          [110, 99],
          [60, 98],
          [11, 97],
          [8, 84],
        ],
        r,
        0.8,
      ),
      BLUE,
      2.8,
    ) +
    line('M70,72Q68,96 82,113M152,72Q153,96 140,113', 2.4) +
    line('M128,106L137,106', 3) +
    [56, 166]
      .map(x => shape(`M${x - 24},115Q${x - 25},84 ${x},84Q${x + 25},84 ${x + 24},115Z`, BARK, 3))
      .join('') +
    shape(
      loose(
        [
          [14, 64],
          [60, 66],
          [110, 65],
          [160, 66],
          [206, 64],
          [207, 71],
          [200, 81],
          [192, 80],
          [186, 72],
          [150, 71],
          [110, 70],
          [60, 71],
          [38, 72],
          [31, 82],
          [23, 81],
          [17, 72],
          [12, 70],
        ],
        r,
        0.6,
      ),
      CHEESE,
      2.8,
    ) +
    line('M176,65Q176,56 184,53', 3) +
    ring(178, 61, 4.4, CRUST, 2.2) +
    shape(loose(oval(208, 85, 6, 8, 14), r, 0.5), GLOW, 2.6) +
    shape(loose(oval(11, 86, 4.5, 7, 14), r, 0.4), RED, 2.4)
  );
};

const sign = () => letters('Bollepoliti', 110, 85, 73, 22, CREAM);

const wheel = () =>
  ring(20, 20, 17.6, SLATE, 3) +
  ring(20, 20, 10, CREAM, 2.6) +
  line('M20,12L20,28M13,16L27,24M27,16L13,24', 2.2, INK) +
  dot(20, 20, 3.2, CHEESE);

const lamp = () => shape('M5,16L35,16L35,22L5,22Z', SLATE, 2.6) + lampBody(20, 10);
const rings = (cx, cy, list, color) =>
  list
    .map(
      ([rx, ry, o]) =>
        `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${color}" opacity="${o}"/>`,
    )
    .join('');
const blink = () =>
  rings(
    60,
    45,
    [
      [58, 43, 0.12],
      [46, 34, 0.14],
      [34, 25, 0.18],
      [22, 16, 0.24],
      [11, 8, 0.4],
    ],
    LAMP,
  );
const headlight = () =>
  Array.from({ length: 12 }, (_, i) => [200 - i * 14, 43 - i * 2.9, 0.055])
    .map(([x, h, o]) =>
      soft(
        `M0,41L${x - 14},${num(45 - h)}Q${x},${num(45 - h * 0.6)} ${x},45Q${x},${num(45 + h * 0.6)} ${x - 14},${num(45 + h)}L0,49Z`,
        GLOW,
        { opacity: o },
      ),
    )
    .join('');

const helicopter = () => {
  const r = seeded(929);
  const left = (x, w, tash) =>
    `<g transform="matrix(-1 0 0 1 ${2 * x} 0)">${officer(r, x, 108, w, tash)}</g>`;
  const stick = d => line(d, 8.4) + line(d, 4.4, CRUST);
  return (
    shape(
      loose(
        [
          [232, 54],
          [240, 34],
          [250, 27],
          [257, 32],
          [254, 56],
        ],
        r,
        0.8,
      ),
      CHEESE,
      3,
    ) +
    shape(
      loose(
        [
          [164, 74],
          [186, 70],
          [214, 59],
          [242, 45],
          [251, 47],
          [251, 57],
          [226, 71],
          [200, 87],
          [180, 102],
          [164, 104],
        ],
        r,
      ),
      DOME,
      3.2,
    ) +
    line('M186,75Q193,80 193,88M203,67Q210,72 211,78M220,59Q227,63 228,68', 2.4, '#B47A3E') +
    stick('M78,126L70,142M148,126L156,142') +
    stick('M36,133Q40,143 54,143L186,143') +
    shape('M100,128L124,128L120,139L104,139Z', SLATE, 2.6) +
    `<ellipse cx="112" cy="82" rx="75" ry="51" fill="${GLASS}" opacity=".5"/>` +
    left(142, 60, false) +
    left(84, 62, true) +
    `<ellipse cx="112" cy="82" rx="75" ry="51" fill="#FFFFFF" fill-opacity=".14" stroke="${INK}" stroke-width="3.4"/>` +
    line('M45,80Q47,62 60,50', 4.4, '#FFFFFF', { opacity: '.85' }) +
    shape(
      loose(
        [
          [33, 94],
          [112, 96],
          [191, 94],
          [192, 110],
          [180, 124],
          [160, 131],
          [112, 132],
          [64, 131],
          [44, 124],
          [32, 110],
        ],
        r,
      ),
      CRUST,
      3.4,
    ) +
    shape(
      loose(
        [
          [36, 109],
          [112, 112],
          [188, 109],
          [183, 121],
          [112, 124],
          [41, 121],
        ],
        r,
        0.8,
      ),
      BLUE,
      2.8,
    ) +
    shape(
      loose(
        [
          [28, 89],
          [70, 91],
          [112, 92],
          [154, 91],
          [196, 89],
          [195, 98],
          [176, 99],
          [170, 109],
          [161, 108],
          [156, 100],
          [112, 101],
          [82, 101],
          [76, 112],
          [67, 111],
          [62, 100],
          [36, 99],
        ],
        r,
      ),
      CHEESE,
      3,
    ) +
    line('M112,28L112,14', 5) +
    shape(loose(halfOval(112, 46, 58, 24, 3), r), DOME, 3.4) +
    line('M66,39Q76,30 92,27', 3.8, '#FFE0A6') +
    seedAt(104, 31, 10) +
    seedAt(126, 35, -20) +
    seedAt(144, 40, 25) +
    seedAt(86, 38, -25) +
    ring(112, 14, 5, STEEL, 2.8) +
    ring(246, 52, 5, STEEL, 2.6)
  );
};

const knife = r =>
  shape(
    loose(
      [
        [148, 5],
        [190, 3],
        [226, 3],
        [237, 7],
        [236, 13],
        [222, 16],
        [148, 14],
      ],
      r,
      0.5,
    ),
    STEEL,
    2.6,
  ) +
  line('M160,7L218,6', 2, '#FFFFFF', { opacity: '.8' }) +
  shape(box(124, 5, 152, 15, r, 10, 0.5), WOOD, 2.6);
const rotor = () => {
  const half = knife(seeded(937));
  return half + `<g transform="rotate(180 120 10)">${half}</g>` + ring(120, 10, 6, CHEESE, 2.6);
};
const tailRotor = () => {
  const blade = shape('M18,18L16,5Q20,0 24,5L22,18Z', STEEL, 2.2);
  return (
    [0, 90, 180, 270].map(a => `<g transform="rotate(${a} 20 20)">${blade}</g>`).join('') +
    ring(20, 20, 4.2, CHEESE, 2.2)
  );
};
const beam = () =>
  Array.from({ length: 9 }, (_, i) => [98 - i * 9, 0.055])
    .map(([h, o]) =>
      soft(
        `M${num(100 - h * 0.1)},0L${num(100 + h * 0.1)},0L${100 + h},378Q${num(100 + h * 0.9)},${num(378 + h * 0.2)} 100,${num(378 + h * 0.2)}Q${num(100 - h * 0.9)},${num(378 + h * 0.2)} ${100 - h},378Z`,
        GLOW,
        { opacity: o },
      ),
    )
    .join('');

const starPath = r =>
  curve(
    wobble(
      star(24, 26, 24, 12.6, 5).flatMap((p, i, a) => {
        const q = a[(i + 1) % a.length];
        return [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]];
      }),
      r,
      0.4,
    ),
  );
const fullStar = () =>
  shape(starPath(seeded(941)), CHEESE, 3) +
  line('M16,22Q19,20 21,15', 2.6, '#FFE9A8') +
  dot(28, 24, 2.6, '#E0902A') +
  dot(21, 31, 2, '#E0902A') +
  dot(31, 33, 1.6, '#E0902A');
const emptyStar = () => {
  const d = starPath(seeded(941));
  return (
    line(d, 4.6, INK) + soft(d, INK, { opacity: '.4' }) + line(d, 1.8, PAPER, { opacity: '.85' })
  );
};

const standing = () => {
  const r = seeded(947);
  const arm = d => line(d, 9) + line(d, 5, BLUE);
  const boot = x =>
    line(`M${x},158L${x},176`, 11) +
    line(`M${x},158L${x},174`, 6.4, BLUE_DARK) +
    shape(
      drawn(
        [
          [x - 10, 173],
          [x + 12, 173],
          [x + 15, 185],
          [x - 11, 185],
        ],
        r,
        7,
        0.8,
      ),
      BARK,
      3,
    );
  return (
    boot(53) +
    boot(86) +
    officer(r, 70, 164, 98, true, true) +
    ring(56, 154, 2.8, CHEESE, 1.8) +
    ring(84, 154, 2.8, CHEESE, 1.8) +
    arm('M25,152Q12,148 14,132') +
    `<g transform="rotate(12 16 116)">${shape('M12,104L20,104L20,128L16,136L12,128Z', ORANGE, 2.4)}${line('M12,127L20,127', 2)}</g>` +
    ring(14, 126, 6.4, CRUST, 2.6) +
    `<g transform="rotate(8 118 142)">${shape(box(103, 122, 133, 160, r, 10, 0.8), PAPER, 3)}${shape(box(103, 121, 133, 129, r, 10, 0.5), RED, 2.6)}${line('M109,137L127,137M109,144L127,144M109,151L120,151', 2, INK, { opacity: '.5' })}</g>` +
    arm('M112,156Q116,160 112,154') +
    ring(108, 151, 6.4, CRUST, 2.6)
  );
};

const barrier = () => {
  const r = seeded(953);
  const leg = x =>
    line(`M${x},40L${x - 13},104M${x},40L${x + 13},104`, 9.4) +
    line(`M${x},40L${x - 13},103M${x},40L${x + 13},103`, 5, WOOD);
  const plank = (y, h, n) => {
    const d = box(6, y, 154, y + h, r, 22, 1),
      step = 144 / n;
    return (
      shape(d, CREAM, 3.4) +
      Array.from({ length: n / 2 }, (_, i) => {
        const x = 12 + i * 2 * step;
        return soft(
          `M${num(x + 7)},${y + 1}L${num(x + 7 + step)},${y + 1}L${num(x + step - 3)},${y + h - 1}L${num(x - 3)},${y + h - 1}Z`,
          ORANGE,
        );
      }).join('') +
      shape(d, 'none', 3.4)
    );
  };
  return (
    leg(34) +
    leg(126) +
    plank(66, 16, 8) +
    plank(32, 24, 8) +
    shape('M66,24L94,24L94,32L66,32Z', SLATE, 2.6) +
    lampBody(80, 17)
  );
};

const list = [
  ['politibil', 220, 130, car],
  ['politi-skilt', 220, 130, sign],
  ['politi-hjul', 40, 40, wheel],
  ['politi-lampe', 40, 24, lamp],
  ['politi-blink', 120, 90, blink],
  ['politi-lygte', 200, 90, headlight],
  ['helikopter', 260, 150, helicopter],
  ['heli-rotor', 240, 20, rotor],
  ['heli-hale', 40, 40, tailRotor],
  ['heli-lys', 200, 400, beam],
  ['stjerne', 48, 48, fullStar],
  ['stjerne-tom', 48, 48, emptyStar],
  ['betjent', 140, 190, standing],
  ['spaerring', 160, 110, barrier],
];
const svg = `<svg xmlns="http://www.w3.org/2000/svg">${list.map(([id, w, h, draw]) => `<symbol id="${id}" viewBox="0 0 ${w} ${h}"><g stroke-linecap="round" stroke-linejoin="round">${draw().replace(/ stroke-line(cap|join)="round"/g, '')}</g></symbol>`).join('')}</svg>\n`;
const taken = new Set(
  [
    ...fs.readFileSync(path.join(ROOT, 'site/assets/gade.svg'), 'utf8').matchAll(/id="([^"]+)"/g),
  ].map(m => m[1]),
);
console.log(
  'collisions',
  list
    .map(l => l[0])
    .filter(id => taken.has(id))
    .join() || 'none',
  'forbidden',
  (
    svg.match(/NaN|undefined|<text|<script|style=|filter|href|url\(|<!--|var\(/g) || ['none']
  ).join(),
);
fs.writeFileSync(OUT, svg);
console.log(svg.length, 'bytes', svg.match(/<symbol/g).length, 'symbols');
