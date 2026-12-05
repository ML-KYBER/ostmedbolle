'use strict';
const fs = require('fs');
const path = require('path');

const INK = '#2B1D14',
  CREAM = '#FFF9EE',
  CHEESE = '#FFB43F',
  ORANGE = '#FF632C',
  ORANGE_DARK = '#E0501D',
  SKY = '#7CC8F2',
  PINK = '#FF9AC8',
  OUT = path.join(__dirname, '..', 'coming-soon', 'assets');

const num = v => String(Math.round(v * 10) / 10);
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const curve = (points, closed = true) => {
  const n = points.length;
  let d = `M${num(points[0][0])},${num(points[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = points[(i - 1 + n) % n],
      p1 = points[i],
      p2 = points[(i + 1) % n],
      p3 = points[(i + 2) % n],
      a0 = closed || i > 0 ? p0 : p1,
      a3 = closed || i + 2 < n ? p3 : p2;
    d += `C${num(p1[0] + (p2[0] - a0[0]) / 6)},${num(p1[1] + (p2[1] - a0[1]) / 6)} ${num(p2[0] - (a3[0] - p1[0]) / 6)},${num(p2[1] - (a3[1] - p1[1]) / 6)} ${num(p2[0])},${num(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
};

const densify = (corners, step, closed = true) => {
  const points = [],
    n = corners.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [x1, y1] = corners[i],
      [x2, y2] = corners[(i + 1) % n],
      parts = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step));
    for (let j = 0; j < parts; j++)
      points.push([x1 + ((x2 - x1) * j) / parts, y1 + ((y2 - y1) * j) / parts]);
  }
  if (!closed) points.push(corners[n - 1]);
  return points;
};

const wobble = (points, random, amount) =>
  points.map(([x, y]) => [x + (random() - 0.5) * amount, y + (random() - 0.5) * amount]);

const oval = (cx, cy, rx, ry, count = 28) =>
  Array.from({ length: count }, (_, i) => {
    const t = (2 * Math.PI * i) / count;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
  });

const star = (cx, cy, outer, inner, tips, turn = 0) =>
  Array.from({ length: tips * 2 }, (_, i) => {
    const t = turn + (Math.PI * i) / tips - Math.PI / 2,
      radius = i % 2 ? inner : outer;
    return [cx + radius * Math.cos(t), cy + radius * Math.sin(t)];
  });

const drawn = (corners, random, step = 8, amount = 1.2) =>
  curve(wobble(densify(corners, step), random, amount));

const attributes = extra =>
  Object.entries(extra)
    .map(([key, value]) => ` ${key}="${value}"`)
    .join('');

const shape = (d, color, width = 3.6, extra = {}) =>
  `<path d="${d}" fill="${color}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"${attributes(extra)}/>`;
let shapes = 0;
const sticker = (d, color, width = 3.6) => {
  const id = `f${++shapes}`;
  return `<defs><path id="${id}" d="${d}"/></defs><use href="#${id}" fill="${INK}" transform="translate(4 4)"/><use href="#${id}" fill="${color}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"/>`;
};
const line = (d, width, color = INK, extra = {}) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${attributes(extra)}/>`;
const dot = (x, y, r, color, extra = {}) =>
  `<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${color}"${attributes(extra)}/>`;

const sparkle = (x, y, size, color = CREAM) =>
  shape(curve(star(x, y, size, size * 0.34, 4)), color, 2.2);

const bun = (random, x, y, width, mood) => {
  const s = width / 100,
    at = (px, py) => [x + px * s, y + py * s],
    ink = Math.max(2.2, 3.2 * s),
    bottom = drawn(
      [at(-48, -24), at(48, -24), at(47, -10), at(40, -1), at(-40, -1), at(-47, -10)],
      random,
      9 * s,
      1.4 * s,
    ),
    cheese = curve(
      wobble(
        [
          at(-54, -31),
          at(-18, -33),
          at(18, -31),
          at(54, -32),
          at(52, -25),
          at(40, -23),
          at(36, -15),
          at(29, -14),
          at(25, -23),
          at(5, -24),
          at(1, -11),
          at(-6, -9),
          at(-10, -23),
          at(-30, -24),
          at(-34, -17),
          at(-41, -16),
          at(-44, -24),
        ],
        random,
        s,
      ),
    ),
    dome = curve(
      wobble(
        [
          ...Array.from({ length: 17 }, (_, i) => {
            const t = Math.PI + (Math.PI * i) / 16;
            return at(50 * Math.cos(t), -29 + 44 * Math.sin(t));
          }),
          at(30, -27),
          at(0, -26),
          at(-30, -27),
        ],
        random,
        1.2 * s,
      ),
    ),
    seed = (px, py, angle) => {
      const [cx, cy] = at(px, py);
      return `<ellipse cx="${num(cx)}" cy="${num(cy)}" rx="${num(3.4 * s)}" ry="${num(1.7 * s)}" transform="rotate(${angle} ${num(cx)} ${num(cy)})" fill="#FFF3D6" stroke="${INK}" stroke-width="${num(Math.max(0.8, s))}"/>`;
    },
    eye = (px, py, lookX = 0, lookY = 0) => {
      const [cx, cy] = at(px, py);
      return `<ellipse cx="${num(cx)}" cy="${num(cy)}" rx="${num(3.8 * s)}" ry="${num(5 * s)}" fill="${INK}"/>${dot(cx + (lookX - 1.2) * s, cy + (lookY - 1.8) * s, 1.4 * s, '#FFFFFF')}`;
    },
    squint = px => line(curve([at(px - 5.5, -44), at(px, -50), at(px + 5.5, -44)], false), 2.8 * s),
    face = {
      grin:
        squint(-15) +
        squint(15) +
        `<path d="M${at(-13, -39).map(num)}Q${at(0, -22).map(num)} ${at(13, -39).map(num)}Z" fill="${INK}"/>` +
        `<path d="M${at(-10.5, -38.2).map(num)}L${at(10.5, -38.2).map(num)}L${at(9, -34.6).map(num)}L${at(-9, -34.6).map(num)}Z" fill="#FFFFFF"/>`,
      look:
        eye(-14, -47, 1.6, -1.4) +
        eye(14, -47, 1.6, -1.4) +
        `<ellipse cx="${num(x)}" cy="${num(y - 36 * s)}" rx="${num(2.8 * s)}" ry="${num(3.4 * s)}" fill="${INK}"/>`,
      smile:
        eye(-14, -46) +
        eye(14, -46) +
        line(curve([at(-7, -38), at(0, -33), at(7, -38)], false), 2.6 * s),
    }[mood];
  return [
    shape(bottom, '#E0AA72', ink),
    line(
      `M${at(30, -12).map(num)}l${num(4 * s)},${num(-5 * s)}M${at(17, -9).map(num)}l${num(4 * s)},${num(-5 * s)}`,
      1.6 * s,
      INK,
      { opacity: '.35' },
    ),
    shape(cheese, CHEESE, ink),
    shape(dome, '#F0AE55', ink),
    line(curve([at(-33, -50), at(-22, -62), at(-6, -67)], false), 4.5 * s, '#FFE0A6'),
    seed(8, -64, 15) + seed(26, -58, -25) + seed(-22, -61, 30) + seed(38, -47, -50),
    `<ellipse cx="${num(x - 26 * s)}" cy="${num(y - 39 * s)}" rx="${num(5.5 * s)}" ry="${num(3.2 * s)}" fill="#FF8FA3" opacity=".6"/>`,
    `<ellipse cx="${num(x + 26 * s)}" cy="${num(y - 39 * s)}" rx="${num(5.5 * s)}" ry="${num(3.2 * s)}" fill="#FF8FA3" opacity=".6"/>`,
    face,
  ].join('');
};

const rosette = () => {
  const random = seeded(11),
    cx = 100,
    cy = 82,
    tail = side =>
      drawn(
        [
          [cx + 26 * side, cy + 28],
          [cx + 4 * side, cy + 40],
          [cx + 20 * side, cy + 106],
          [cx + 31 * side, cy + 94],
          [cx + 45 * side, cy + 100],
        ],
        random,
        7,
        1.2,
      ),
    edge = curve(
      wobble(
        Array.from({ length: 84 }, (_, i) => {
          const t = (2 * Math.PI * i) / 84,
            r = 52 + 9 * Math.sin(Math.PI * ((i % 6) / 6)) ** 0.6;
          return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
        }),
        random,
        0.8,
      ),
    ),
    inner = curve(wobble(oval(cx, cy, 41, 41, 30), random, 1.2)),
    one = curve(
      wobble(
        [
          [cx - 25, cy - 10],
          [cx - 16, cy - 21],
          [cx - 14, cy + 21],
        ],
        random,
        0.8,
      ),
      false,
    ),
    zero = curve(wobble(oval(cx + 11, cy, 12.5, 20.5, 16), random, 1.2));
  return [
    sticker(tail(-1), SKY),
    sticker(tail(1), PINK),
    sticker(edge, CREAM),
    shape(inner, CHEESE, 3),
    `<circle cx="${cx}" cy="${cy}" r="48" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="3.5 5" stroke-linecap="round" opacity=".45"/>`,
    line(one, 9),
    line(zero, 9),
    sparkle(34, 38, 12),
    sparkle(167, 40, 9),
    sparkle(166, 128, 8),
  ].join('');
};

const magnifier = () => {
  const random = seeded(23),
    cx = 84,
    cy = 80,
    k = Math.SQRT1_2,
    axis = (d, o) => [cx + (d - o) * k, cy + (d + o) * k],
    handle = drawn(
      [
        axis(50, -11),
        axis(116, -12),
        axis(124, -7),
        axis(126, 0),
        axis(124, 7),
        axis(116, 12),
        axis(50, 11),
      ],
      random,
      7,
      1,
    ),
    collar = drawn([axis(50, -15), axis(68, -15), axis(68, 15), axis(50, 15)], random, 6, 0.8),
    rim = curve(wobble(oval(cx, cy, 58, 58, 36), random, 1)),
    glass = curve(wobble(oval(cx, cy, 45, 45, 30), random, 0.8)),
    question = curve(
      [
        [146, 40],
        [148, 27],
        [159, 20],
        [171, 25],
        [173, 37],
        [165, 46],
        [159, 52],
        [159, 61],
      ],
      false,
    );
  return [
    sticker(handle, '#A86B3C'),
    line(`M${axis(80, -5).map(num)}L${axis(110, -6).map(num)}`, 2.4, '#D9A066'),
    sticker(collar, CHEESE),
    sticker(rim, ORANGE),
    `<clipPath id="glas"><path d="${glass}"/></clipPath>`,
    shape(glass, '#EAF6FB', 3),
    `<g clip-path="url(#glas)">${bun(random, cx + 4, cy + 56, 94, 'look')}</g>`,
    line(glass, 3),
    line(
      curve(
        [
          [cx - 35, cy - 2],
          [cx - 31, cy - 20],
          [cx - 19, cy - 32],
        ],
        false,
      ),
      5,
      '#FFFFFF',
      { opacity: '.9' },
    ),
    dot(cx - 36, cy + 10, 2.6, '#FFFFFF', { opacity: '.9' }),
    line(question, 14),
    line(question, 7, CREAM),
    dot(159, 76, 7, INK),
    dot(159, 76, 3.4, CREAM),
  ].join('');
};

const polaroid = () => {
  const random = seeded(37),
    frame = drawn(
      [
        [38, 26],
        [162, 26],
        [162, 174],
        [38, 174],
      ],
      random,
      9,
      1.3,
    ),
    photo = drawn(
      [
        [50, 38],
        [150, 38],
        [150, 138],
        [50, 138],
      ],
      random,
      10,
      0.8,
    ),
    tape = drawn(
      [
        [78, 17],
        [124, 20],
        [122, 35],
        [76, 32],
      ],
      random,
      8,
      0.8,
    ),
    heart = curve([
      [140, 152],
      [146, 147],
      [151, 152],
      [140, 164],
      [129, 152],
      [134, 147],
    ]),
    confetti = [
      [62, 52, PINK],
      [72, 70, CHEESE],
      [140, 96, SKY],
      [60, 104, '#9BD88F'],
      [96, 50, CREAM],
    ]
      .map(([x, y, color]) => dot(x, y, 3, color))
      .join('');
  return `<g transform="rotate(-7 100 100)">${[
    sticker(frame, CREAM),
    `<clipPath id="foto"><path d="${photo}"/></clipPath>`,
    `<g clip-path="url(#foto)"><rect x="40" y="30" width="120" height="120" fill="#2A3765"/>${confetti}${shape(curve(star(130, 60, 17, 7, 8)), '#FFF6C8', 2.4)}${bun(random, 98, 148, 80, 'grin')}</g>`,
    line(photo, 3),
    shape(tape, '#FFF3D6', 1.6, { opacity: '.85' }),
    line(
      curve(
        [
          [56, 157],
          [65, 152],
          [75, 159],
          [85, 153],
          [95, 158],
          [104, 154],
        ],
        false,
      ),
      2.8,
      INK,
      { opacity: '.55' },
    ),
    shape(heart, PINK, 2.4),
  ].join('')}</g>`;
};

const jacket = () => {
  const random = seeded(51),
    body = drawn(
      [
        [80, 28],
        [44, 42],
        [30, 84],
        [18, 166],
        [44, 174],
        [54, 104],
        [56, 184],
        [144, 184],
        [146, 104],
        [156, 174],
        [182, 166],
        [170, 84],
        [156, 42],
        [120, 28],
        [100, 62],
      ],
      random,
      8,
      1.2,
    ),
    lining = drawn(
      [
        [76, 24],
        [124, 24],
        [100, 72],
      ],
      random,
      8,
      0.8,
    ),
    lapel = side =>
      drawn(
        [
          [100 - 20 * side, 28],
          [100, 62],
          [100 - 8 * side, 76],
          [100 - 32 * side, 40],
        ],
        random,
        7,
        0.8,
      ),
    cuff = side =>
      drawn(
        [
          [100 - 81 * side, 154],
          [100 - 54 * side, 160],
          [100 - 56 * side, 174],
          [100 - 82 * side, 166],
        ],
        random,
        6,
        0.8,
      ),
    hem = drawn(
      [
        [56, 172],
        [144, 172],
        [144, 184],
        [56, 184],
      ],
      random,
      8,
      0.8,
    ),
    pocket = drawn(
      [
        [57, 116],
        [93, 113],
        [94, 148],
        [58, 150],
      ],
      random,
      7,
      0.8,
    );
  return [
    shape(lining, SKY),
    sticker(body, ORANGE),
    line(
      curve(
        [
          [34, 110],
          [38, 124],
        ],
        false,
      ),
      2.4,
      INK,
      { opacity: '.3' },
    ),
    line(
      curve(
        [
          [166, 110],
          [162, 124],
        ],
        false,
      ),
      2.4,
      INK,
      { opacity: '.3' },
    ),
    shape(cuff(1), ORANGE_DARK, 3),
    shape(cuff(-1), ORANGE_DARK, 3),
    shape(hem, ORANGE_DARK, 3),
    `<path d="M100,76L100,172" fill="none" stroke="${CREAM}" stroke-width="7" stroke-dasharray="2.5 3.5"/>`,
    line('M100,76L100,172', 1.8),
    shape(lapel(1), CREAM, 3),
    shape(lapel(-1), CREAM, 3),
    shape(
      drawn(
        [
          [96, 88],
          [104, 88],
          [104, 100],
          [96, 100],
        ],
        random,
        4,
        0.5,
      ),
      CREAM,
      2.2,
    ),
    bun(random, 76, 123, 46, 'smile'),
    shape(pocket, ORANGE, 3),
    line(
      drawn(
        [
          [61, 120],
          [89, 118],
          [90, 144],
          [62, 146],
        ],
        random,
        7,
        0.6,
      ),
      1.8,
      CREAM,
      { 'stroke-dasharray': '3 4' },
    ),
    line(
      curve(
        [
          [114, 142],
          [140, 136],
        ],
        false,
      ),
      3.4,
    ),
  ].join('');
};

const covers = {
  'ti-ud-af-ti': rosette,
  'bolle-hvor-er-du': magnifier,
  'sig-ost': polaroid,
  'bollen-i-min-jakke': jacket,
};

for (const [slug, draw] of Object.entries(covers)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">${draw()}</svg>\n`,
    file = path.join(OUT, `omslag-${slug}.svg`);
  fs.writeFileSync(file, svg);
  console.log(path.basename(file), svg.length, 'bytes');
}
