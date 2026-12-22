'use strict';
const fs = require('fs');
const path = require('path');

const INK = '#2B1D14',
  CREAM = '#FFF9EE',
  PAPER = '#FFF3D6',
  CHEESE = '#FFB43F',
  ORANGE = '#FF632C',
  ORANGE_DARK = '#E0501D',
  SKY = '#7CC8F2',
  PINK = '#FF9AC8',
  SALMON = '#FF8F67',
  NAVY = '#2A3765',
  DEEP = '#1B2446',
  BARK = '#3A2A20',
  WOOD = '#8A5A3A',
  TILE = '#D2693F',
  SLATE = '#5A4A42',
  PLUM = '#5B4B8A',
  LILAC = '#8F6BBF',
  LEAF = '#7FBB8A',
  CRUST = '#E0AA72',
  OUT = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(__dirname, '..', '..', 'site', 'assets', 'gade.svg');

const num = v => String(Math.round(v * 10) / 10);
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const pt = ([x, y]) => `${Math.round(x)},${Math.round(y)}`;
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

const curve = (points, closed = true) => {
  const n = points.length;
  if (closed) {
    let d = `M${pt(mid(points[n - 1], points[0]))}`;
    for (let i = 0; i < n; i++) d += `Q${pt(points[i])} ${pt(mid(points[i], points[(i + 1) % n]))}`;
    return d + 'Z';
  }
  let d = `M${pt(points[0])}`;
  for (let i = 1; i < n - 1; i++) d += `Q${pt(points[i])} ${pt(mid(points[i], points[i + 1]))}`;
  return d + `L${pt(points[n - 1])}`;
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

const drawn = (corners, random, step = 20, amount = 1.2, closed = true) =>
  curve(wobble(densify(corners, step, closed), random, amount), closed);

const box = (x1, y1, x2, y2, random, step = 26, amount = 1.4) =>
  drawn(
    [
      [x1, y1],
      [x2, y1],
      [x2, y2],
      [x1, y2],
    ],
    random,
    step,
    amount,
  );

const attributes = extra =>
  Object.entries(extra)
    .map(([key, value]) => ` ${key}="${value}"`)
    .join('');

const shape = (d, color, width = 3.4, extra = {}) =>
  `<path d="${d}" fill="${color}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"${attributes(extra)}/>`;
const soft = (d, color, extra = {}) => `<path d="${d}" fill="${color}"${attributes(extra)}/>`;
const line = (d, width, color = INK, extra = {}) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${attributes(extra)}/>`;
const dot = (x, y, r, color, extra = {}) =>
  `<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${color}"${attributes(extra)}/>`;
const ring = (x, y, r, color, width = 3.4, extra = {}) =>
  `<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${color}" stroke="${INK}" stroke-width="${width}"${attributes(extra)}/>`;
const sparkle = (x, y, size, color = CREAM, width = 2.2) =>
  shape(curve(star(x, y, size, size * 0.34, 4)), color, width);
const plate = (d, color, random, width = 3.4) =>
  `<g transform="translate(3 3)">${soft(d, INK)}</g>${shape(d, color, width)}`;
const snowCap = (points, random) =>
  `<path d="${drawn(points, random, 9, 1.6)}" fill="var(--sne, transparent)" stroke="var(--sne-kant, transparent)" stroke-width="3" stroke-linejoin="round"/>`;
const bulbs = (points, colors, random) =>
  line(drawn(points, random, 10, 1.2, false), 2.4, 'var(--jul-snor, transparent)') +
  points
    .map(
      ([x, y], i) =>
        `<circle cx="${num(x)}" cy="${num(y + 5)}" r="4" fill="var(--jul-${colors[i % colors.length]}, transparent)"/>`,
    )
    .join('');

const pieces = [];
let pieceHost = null;
const piece = (name, content, box = null) => {
  if (!pieceHost) return content;
  pieces.push({ host: pieceHost, name, content, box });
  return '';
};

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
      return `<ellipse cx="${num(cx)}" cy="${num(cy)}" rx="${num(3.4 * s)}" ry="${num(1.7 * s)}" transform="rotate(${angle} ${num(cx)} ${num(cy)})" fill="#B47A3E"/>`;
    },
    eye = (px, py, lookX = 0, lookY = 0) => {
      const [cx, cy] = at(px, py);
      return `<ellipse cx="${num(cx)}" cy="${num(cy)}" rx="${num(3.8 * s)}" ry="${num(5 * s)}" fill="${INK}"/>${dot(cx + (lookX - 1.2) * s, cy + (lookY - 1.6) * s, 1.4 * s, '#FFFFFF')}`;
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
      cool:
        line(`M${at(-46, -53).map(num)}L${at(46, -53).map(num)}`, 2.8 * s) +
        [-1, 1]
          .map(side =>
            soft(
              `M${at(side * 3, -55).map(num)}L${at(side * 29, -55).map(num)}Q${at(side * 30, -38).map(num)} ${at(side * 16, -38).map(num)}Q${at(side * 4, -38).map(num)} ${at(side * 3, -55).map(num)}Z`,
              INK,
            ),
          )
          .join('') +
        line(
          `M${at(-24, -50).map(num)}L${at(-18, -44).map(num)}M${at(8, -50).map(num)}L${at(14, -44).map(num)}`,
          2.2 * s,
          '#FFFFFF',
          { opacity: '.75' },
        ) +
        line(curve([at(-9, -33), at(1, -28), at(11, -35)], false), 2.6 * s),
      ouch:
        line(
          `M${at(-20, -52).map(num)}L${at(-10, -47).map(num)}L${at(-20, -42).map(num)}M${at(20, -52).map(num)}L${at(10, -47).map(num)}L${at(20, -42).map(num)}`,
          3 * s,
        ) +
        `<ellipse cx="${num(x)}" cy="${num(y - 34 * s)}" rx="${num(4.6 * s)}" ry="${num(3.6 * s)}" fill="${INK}"/>`,
    }[mood];
  return [
    shape(bottom, CRUST, ink),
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

const smallBun = (random, x, y, w) => {
  const s = w / 60;
  return (
    shape(
      drawn(
        [
          [x - 30 * s, y],
          [x + 30 * s, y],
          [x + 28 * s, y - 10 * s],
          [x - 28 * s, y - 10 * s],
        ],
        random,
        8 * s,
        1.2 * s,
      ),
      CRUST,
      2.4,
    ) +
    shape(
      curve(
        wobble(
          [
            [x - 34 * s, y - 12 * s],
            [x + 34 * s, y - 12 * s],
            [x + 30 * s, y - 7 * s],
            [x - 30 * s, y - 7 * s],
          ],
          random,
          s,
        ),
      ),
      CHEESE,
      2.2,
    ) +
    shape(curve(wobble(oval(x, y - 24 * s, 30 * s, 16 * s, 20), random, 1.1 * s)), '#F0AE55', 2.4)
  );
};

const stripes = (x1, y1, x2, y2, count, a, b) =>
  Array.from({ length: count }, (_, i) => {
    const w = (x2 - x1) / count,
      sx = x1 + i * w;
    return `<path d="M${num(sx)},${num(y1)}L${num(sx + w)},${num(y1)}L${num(sx + w + 4)},${num(y2)}L${num(sx + 4)},${num(y2)}Z" fill="${i % 2 ? b : a}"/>`;
  }).join('');

const awning = (random, top, a, b) => {
  const y1 = top + 110,
    y2 = top + 150;
  return (
    `<g>${stripes(22, y1, 226, y2, 7, a, b)}</g>` +
    line(
      drawn(
        [
          [22, y1],
          [226, y1],
          [230, y2],
          [18, y2],
        ],
        random,
        10,
        1.3,
      ),
      3.4,
    ) +
    Array.from({ length: 7 }, (_, i) => {
      const cx = 18 + 212 / 14 + (i * 212) / 7;
      return `<path d="M${num(cx - 212 / 14)},${num(y2)}A${num(212 / 14)},9 0 0 0 ${num(cx + 212 / 14)},${num(y2)}Z" fill="${i % 2 ? b : a}" stroke="${INK}" stroke-width="3"/>`;
    }).join('')
  );
};

const wall = (random, top, color) =>
  shape(box(12, top, 308, top + 400, random, 34, 1.8), `var(--mur, ${color})`, 3.6);

const cornice = (random, top, color, tone = 'tag') =>
  shape(box(4, top - 8, 316, top + 16, random, 30, 1.2), `var(--${tone}, ${color})`, 3.4);

const windowFrame = (random, top, props = '', panes = 'transom') => {
  const y1 = top + 118,
    y2 = top + 286;
  return (
    shape(box(36, y1, 214, y2, random, 28, 1.2), 'var(--glas, #DDEFF8)', 3.4) +
    props +
    (panes === 'grid'
      ? line(
          `M125,${num(y1)}L125,${num(y2)}M36,${num(top + 174)}L214,${num(top + 174)}M36,${num(top + 230)}L214,${num(top + 230)}`,
          3,
        )
      : line(`M36,${num(top + 152)}L214,${num(top + 152)}`, 3)) +
    line(`M48,${num(y1 + 10)}L48,${num(top + 144)}`, 3, '#FFFFFF', { opacity: '.6' }) +
    shape(box(28, y2, 222, y2 + 12, random, 30, 1), 'var(--karm, #F3E2C6)', 3)
  );
};

const door = (random, top, color, fan = true) => {
  const y1 = top + 200,
    y2 = top + 400;
  return (
    (fan
      ? `<path d="M228,${num(y1)}A32,30 0 0 1 292,${num(y1)}Z" fill="var(--glas, #DDEFF8)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>` +
        line(
          `M260,${num(y1)}L260,${num(y1 - 26)}M240,${num(y1)}L248,${num(y1 - 20)}M280,${num(y1)}L272,${num(y1 - 20)}`,
          2.4,
        )
      : '') +
    shape(box(228, y1, 292, y2, random, 30, 1.4), 'var(--entre, #2A1C14)', 3.4) +
    soft(
      `M236,${num(y1 + 8)}L284,${num(y1 + 8)}L284,${num(y2)}L236,${num(y2)}Z`,
      'var(--entre-lys, #4A3324)',
      {
        opacity: '.8',
      },
    )
  );
};

const leaf = () => {
  const random = seeded(89);
  return (
    shape(box(3, 3, 61, 197, random, 30, 1.2), 'var(--doer, #8A5A3A)', 3.4) +
    line(box(14, 18, 50, 88, random, 24, 0.8), 2.2, INK, { opacity: '.45' }) +
    line(box(14, 106, 50, 184, random, 24, 0.8), 2.2, INK, { opacity: '.45' }) +
    ring(53, 100, 4, CREAM, 2.4)
  );
};

const board = (random, top) =>
  plate(box(36, top + 302, 214, top + 388, random, 26, 1.3), CREAM, random);

const sign = (random, top) =>
  line(`M70,${num(top + 14)}L70,${num(top + 30)}M250,${num(top + 14)}L250,${num(top + 30)}`, 2.6) +
  dot(70, top + 14, 3.4, INK) +
  dot(250, top + 14, 3.4, INK) +
  `<g transform="rotate(-1.4 160 ${num(top + 67)})">${plate(box(28, top + 28, 292, top + 106, random, 28, 1.4), PAPER, random)}</g>`;

const puff = (x, y, r, random) =>
  `<path d="${curve(wobble(oval(x, y, r * 1.2, r, 16), random, 1.4))}" fill="var(--roeg, ${CREAM})" stroke="var(--roeg-kant, ${INK})" stroke-width="2.6" opacity=".92"/>`;

const stepped = (random, top, h, color, hole = true) => {
  const s = h / 4;
  const pts = [
    [12, top + 4],
    [12, top - h + 3 * s],
    [52, top - h + 3 * s],
    [52, top - h + 2 * s],
    [92, top - h + 2 * s],
    [92, top - h + s],
    [124, top - h + s],
    [124, top - h],
    [196, top - h],
    [196, top - h + s],
    [228, top - h + s],
    [228, top - h + 2 * s],
    [268, top - h + 2 * s],
    [268, top - h + 3 * s],
    [308, top - h + 3 * s],
    [308, top + 4],
  ];
  const caps = [
    [12, 52, 3],
    [52, 92, 2],
    [92, 124, 1],
    [124, 196, 0],
    [196, 228, 1],
    [228, 268, 2],
    [268, 308, 3],
  ]
    .map(([x1, x2, k]) =>
      snowCap(
        [
          [x1 - 2, top - h + k * s - 8],
          [x2 + 2, top - h + k * s - 8],
          [x2 + 2, top - h + k * s + 4],
          [x1 - 2, top - h + k * s + 4],
        ],
        random,
      ),
    )
    .join('');
  return (
    shape(drawn(pts, random, 22, 1.6), `var(--mur, ${color})`, 3.6) +
    caps +
    (hole
      ? ring(160, top - h + 42, 17, 'var(--glas, #DDEFF8)', 3.2) +
        line(
          `M160,${num(top - h + 25)}L160,${num(top - h + 59)}M143,${num(top - h + 42)}L177,${num(top - h + 42)}`,
          2.4,
        )
      : '')
  );
};

const vane = y => {
  const zig = `M132,${num(y - 32)}L146,${num(y - 44)}L158,${num(y - 36)}L182,${num(y - 56)}`;
  return (
    piece(
      'stang',
      line(`M160,${num(y + 2)}L160,${num(y - 40)}`, 4) + ring(160, y - 6, 4.6, CHEESE, 2.4),
      { up: 80 },
    ) +
    piece(
      'fane',
      line(zig, 8.4) +
        line(zig, 4.4, ORANGE) +
        shape(
          poly([
            [189.7, y - 62.4],
            [186.5, y - 50.6],
            [177.5, y - 61.4],
          ]),
          ORANGE,
          2.6,
        ) +
        ring(160, y - 40, 4.4, CHEESE, 2.4),
      { up: 80 },
    )
  );
};

const pan = (x, y, load) =>
  line(
    `M${x},${num(y - 44)}L${x - 11},${num(y - 22)}M${x},${num(y - 44)}L${x + 11},${num(y - 22)}`,
    1.8,
  ) +
  load +
  shape(`M${x - 15},${num(y - 22)}Q${x},${num(y - 8)} ${x + 15},${num(y - 22)}Z`, CHEESE, 2.6);

const scales = y =>
  piece(
    'stang',
    shape(
      poly([
        [150, y + 3],
        [170, y + 3],
        [165, y - 5],
        [155, y - 5],
      ]),
      WOOD,
      2.6,
    ) + line(`M160,${num(y - 4)}L160,${num(y - 44)}`, 4),
    { up: 80 },
  ) +
  piece(
    'skaal-v',
    pan(
      128,
      y,
      `<ellipse cx="128" cy="${num(y - 25)}" rx="7" ry="2.6" fill="${CHEESE}" stroke="${INK}" stroke-width="1.6"/>` +
        `<ellipse cx="128" cy="${num(y - 28.6)}" rx="7" ry="2.6" fill="${CHEESE}" stroke="${INK}" stroke-width="1.6"/>`,
    ),
    { up: 80 },
  ) +
  piece(
    'skaal-h',
    pan(
      192,
      y,
      shape(
        poly([
          [183, y - 22],
          [201, y - 22],
          [201, y - 32],
        ]),
        CHEESE,
        2,
      ),
    ),
    { up: 80 },
  ) +
  piece(
    'bjaelke',
    line(`M128,${num(y - 44)}L192,${num(y - 44)}`, 6.4) +
      line(`M128,${num(y - 44)}L192,${num(y - 44)}`, 2.6, CHEESE) +
      ring(160, y - 44, 4.6, CHEESE, 2.4),
    { up: 80 },
  );

const pediment = (random, top, h, color, clock = true) =>
  shape(
    drawn(
      [
        [2, top + 4],
        [2, top - 40],
        [74, top - 40],
        [160, top - h],
        [246, top - 40],
        [318, top - 40],
        [318, top + 4],
      ],
      random,
      12,
      1.6,
    ),
    `var(--tag, ${color})`,
    3.6,
  ) +
  snowCap(
    [
      [66, top - 48],
      [160, top - h - 8],
      [254, top - 48],
      [246, top - 36],
      [160, top - h + 8],
      [74, top - 36],
    ],
    random,
  ) +
  (clock
    ? ring(160, top - 46, 22, CREAM, 3.4) +
      piece('viser-t', line(`M160,${num(top - 46)}L170,${num(top - 40)}`, 3.2)) +
      piece(
        'viser-m',
        line(`M160,${num(top - 46)}L160,${num(top - 60)}`, 3.2) + dot(160, top - 46, 2.6, INK),
      )
    : sparkle(160, top - 50, 12, CHEESE, 2.8));

const crenel = (random, top, h, color) => {
  const pts = [[12, top + 4]];
  for (let i = 0; i < 7; i++) {
    const x = 12 + (i * 296) / 7;
    pts.push(
      [x, top - h + 24],
      [x + 296 / 14, top - h + 24],
      [x + 296 / 14, top - h],
      [x + 296 / 7, top - h],
    );
  }
  pts.push([308, top - h + 24], [308, top + 4]);
  const flags = [
    [86, CHEESE],
    [160, SKY],
    [234, PINK],
  ]
    .map(
      ([x, c], i) =>
        line(`M${x},${num(top - h)}L${x},${num(top - h - 70)}`, 4) +
        piece(
          `flag-${i + 1}`,
          shape(
            drawn(
              [
                [x, top - h - 70],
                [x + 46, top - h - 58],
                [x, top - h - 44],
              ],
              random,
              8,
              1.2,
            ),
            c,
            3,
          ),
        ),
    )
    .join('');
  return flags + shape(drawn(pts, random, 18, 1.4), `var(--mur, ${color})`, 3.6);
};

const dome = (random, top, h, color) => {
  const base = top - 46,
    ry = h - 56,
    pts = Array.from({ length: 19 }, (_, i) => {
      const t = Math.PI + (Math.PI * i) / 18;
      return [160 + 112 * Math.cos(t), base + ry * Math.sin(t)];
    });
  return (
    piece(
      'kikkert',
      line(`M164,${num(base - ry + 30)}L246,${num(base - ry - 34)}`, 16) +
        line(`M164,${num(base - ry + 30)}L246,${num(base - ry - 34)}`, 9, CREAM) +
        line(`M234,${num(base - ry - 24)}L252,${num(base - ry - 38)}`, 6),
    ) +
    shape(box(46, base, 274, top + 4, random, 30, 1.4), `var(--tag, ${color})`, 3.6) +
    shape(
      curve(wobble([...pts, [272, base], [48, base]], random, 1.6)),
      `var(--tag, ${color})`,
      3.6,
    ) +
    soft(
      `M150,${num(base - ry + 6)}L172,${num(base - ry + 6)}L176,${num(base)}L146,${num(base)}Z`,
      INK,
      {
        opacity: '.55',
      },
    ) +
    snowCap(
      [
        [70, base - ry * 0.62],
        [160, base - ry - 6],
        [250, base - ry * 0.62],
        [240, base - ry * 0.5],
        [160, base - ry + 10],
        [80, base - ry * 0.5],
      ],
      random,
    ) +
    piece('glimt-1', sparkle(68, base - 24, 7)) +
    piece('glimt-2', sparkle(262, base - 30, 6)) +
    piece('glimt-3', sparkle(96, base - ry + 30, 5)) +
    piece('glimt-4', dot(226, base - ry + 44, 3, CREAM))
  );
};

const tent = (random, top, h, color) => {
  const scallops = Array.from({ length: 8 }, (_, i) => {
    const w = 320 / 8,
      x = i * w;
    return `<path d="M${num(x)},${num(top + 2)}A${num(w / 2)},12 0 0 0 ${num(x + w)},${num(top + 2)}Z" fill="${CREAM}" stroke="${INK}" stroke-width="3"/>`;
  }).join('');
  return (
    shape(
      drawn(
        [
          [-4, top + 4],
          [160, top - h + 6],
          [324, top + 4],
        ],
        random,
        12,
        1.8,
      ),
      `var(--tag, ${color})`,
      3.6,
    ) +
    snowCap(
      [
        [40, top - h * 0.3],
        [160, top - h - 4],
        [280, top - h * 0.3],
        [268, top - h * 0.22],
        [160, top - h + 14],
        [52, top - h * 0.22],
      ],
      random,
    ) +
    scallops +
    piece('top', sparkle(160, top - h - 4, 12, CHEESE, 3)) +
    piece(
      'maane',
      `<path d="M104,${num(top - 52)}A20,20 0 1 1 118,${num(top - 24)}A14,14 0 1 0 104,${num(top - 52)}Z" fill="${CREAM}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
    ) +
    piece('glimt-1', sparkle(214, top - 48, 7)) +
    piece('glimt-2', sparkle(186, top - 86, 5)) +
    piece('glimt-3', sparkle(244, top - 86, 5))
  );
};

const mansard = (random, top, h, color, dormer = true) =>
  shape(
    drawn(
      [
        [2, top + 4],
        [36, top - h + 40],
        [284, top - h + 40],
        [318, top + 4],
      ],
      random,
      12,
      1.6,
    ),
    `var(--tag, ${color})`,
    3.6,
  ) +
  snowCap(
    [
      [30, top - h + 32],
      [290, top - h + 32],
      [288, top - h + 44],
      [32, top - h + 44],
    ],
    random,
  ) +
  (dormer
    ? shape(box(128, top - h + 56, 192, top - 4, random, 10, 1.2), `var(--mur, ${CREAM})`, 3.2) +
      shape(
        drawn(
          [
            [118, top - h + 58],
            [160, top - h + 22],
            [202, top - h + 58],
          ],
          random,
          10,
          1.2,
        ),
        `var(--tag, ${color})`,
        3.2,
      ) +
      shape(box(142, top - h + 70, 178, top - 22, random, 8, 0.8), 'var(--glas, #DDEFF8)', 2.8) +
      line(`M160,${num(top - h + 70)}L160,${num(top - 22)}`, 2.2)
    : '');

const questionMark = (x, y, size, color) => {
  const s = size / 40,
    pts = [
      [x - 13 * s, y - 24 * s],
      [x - 10 * s, y - 36 * s],
      [x, y - 40 * s],
      [x + 11 * s, y - 36 * s],
      [x + 13 * s, y - 24 * s],
      [x + 6 * s, y - 14 * s],
      [x, y - 8 * s],
      [x, y],
    ],
    d = curve(pts, false);
  return line(d, 10 * s) + line(d, 5 * s, color) + ring(x, y + 11 * s, 4.4 * s, color, 2.6);
};

const speechBubble = (random, x, y, w, h) =>
  shape(
    drawn(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x + w * 0.46, y + h],
        [x + w * 0.3, y + h + 22],
        [x + w * 0.32, y + h],
        [x, y + h],
      ],
      random,
      10,
      1.4,
    ),
    CREAM,
    3.4,
  );

const chart = top =>
  [60, 84, 108, 132, 156]
    .map((x, i) => {
      const hgt = 28 + i * 18,
        y = top + 276 - hgt;
      return shape(
        `M${x},${num(y)}L${x + 18},${num(y)}L${x + 18},${num(top + 276)}L${x},${num(top + 276)}Z`,
        i % 2 ? CHEESE : ORANGE,
        2.6,
      );
    })
    .join('') + line(`M50,${num(top + 276)}L190,${num(top + 276)}`, 3);

const ticker = top =>
  line(
    `M44,${num(top + 212)}L206,${num(top + 212)}M44,${num(top + 250)}L206,${num(top + 250)}`,
    1.8,
    INK,
    { opacity: '.25' },
  ) +
  line(
    curve(
      [
        [46, top + 262],
        [76, top + 250],
        [104, top + 264],
        [138, top + 214],
        [168, top + 228],
        [200, top + 180],
      ],
      false,
    ),
    8,
  ) +
  line(
    curve(
      [
        [46, top + 262],
        [76, top + 250],
        [104, top + 264],
        [138, top + 214],
        [168, top + 228],
        [200, top + 180],
      ],
      false,
    ),
    4,
    ORANGE,
  ) +
  shape(`M196,${num(top + 192)}L206,${num(top + 170)}L184,${num(top + 176)}Z`, ORANGE, 2.4);

const shelves = (random, top) =>
  line(
    `M44,${num(top + 214)}L206,${num(top + 214)}M44,${num(top + 268)}L206,${num(top + 268)}`,
    4,
    WOOD,
  ) +
  [68, 118, 168].map(x => smallBun(random, x, top + 212, 40)).join('') +
  [68, 118, 168].map(x => smallBun(random, x, top + 266, 40)).join('') +
  soft(
    `M44,${num(top + 230)}L206,${num(top + 230)}L206,${num(top + 262)}L44,${num(top + 262)}Z`,
    '#FFD36A',
    {
      opacity: '.35',
    },
  );

const tags = (random, top) =>
  [
    [78, 150, PINK],
    [126, 162, CHEESE],
    [176, 148, SKY],
  ]
    .map(
      ([x, len, c]) =>
        line(`M${x},${num(top + 120)}L${x},${num(top + len)}`, 2, INK, { opacity: '.6' }) +
        shape(
          drawn(
            [
              [x - 16, top + len],
              [x + 16, top + len],
              [x + 16, top + len + 40],
              [x - 16, top + len + 40],
            ],
            random,
            8,
            1,
          ),
          c,
          2.6,
        ) +
        dot(x, top + len + 8, 3, CREAM) +
        line(
          `M${x - 8},${num(top + len + 22)}L${x + 8},${num(top + len + 22)}M${x - 8},${num(top + len + 30)}L${x + 4},${num(top + len + 30)}`,
          2,
          INK,
          { opacity: '.5' },
        ),
    )
    .join('') +
  shape(box(52, top + 254, 198, top + 282, random, 10, 1.2), WOOD, 2.6) +
  line(
    `M70,${num(top + 254)}L70,${num(top + 282)}M125,${num(top + 254)}L125,${num(top + 282)}M180,${num(top + 254)}L180,${num(top + 282)}`,
    2,
    INK,
    { opacity: '.5' },
  );

const planet = (random, top) =>
  ring(125, top + 212, 30, '#F0AE55', 3.2) +
  `<ellipse cx="125" cy="${num(top + 214)}" rx="46" ry="11" fill="none" stroke="${INK}" stroke-width="3.2" transform="rotate(-16 125 ${num(top + 214)})"/>` +
  `<ellipse cx="125" cy="${num(top + 214)}" rx="46" ry="11" fill="none" stroke="${CHEESE}" stroke-width="1.6" transform="rotate(-16 125 ${num(top + 214)})"/>` +
  sparkle(68, top + 164, 7) +
  sparkle(186, top + 176, 6) +
  sparkle(180, top + 252, 5) +
  dot(58, top + 232, 2.6, CREAM) +
  dot(94, top + 150, 2.2, CREAM);

const scoreboard = (random, top) =>
  shape(box(56, top + 136, 194, top + 190, random, 10, 1.2), INK, 3) +
  shape(box(68, top + 148, 112, top + 178, random, 8, 0.8), CREAM, 2.2) +
  shape(box(138, top + 148, 182, top + 178, random, 8, 0.8), CREAM, 2.2) +
  line(
    `M80,${num(top + 163)}L100,${num(top + 163)}M150,${num(top + 163)}L170,${num(top + 163)}`,
    4,
    ORANGE,
  ) +
  line(`M125,${num(top + 152)}L125,${num(top + 174)}`, 3, CREAM, { opacity: '.7' }) +
  line(`M125,${num(top + 190)}L125,${num(top + 212)}`, 3) +
  shape(
    drawn(
      [
        [114, top + 212],
        [136, top + 212],
        [132, top + 236],
        [118, top + 236],
      ],
      random,
      8,
      1,
    ),
    ORANGE,
    2.6,
  ) +
  ring(125, top + 252, 20, CHEESE, 3) +
  sparkle(125, top + 252, 9, CREAM, 2);

const crystal = (random, top) =>
  [
    [52, 94],
    [198, 156],
  ]
    .map(([x1, x2]) =>
      shape(
        drawn(
          [
            [x1, top + 120],
            [x2, top + 120],
            [x2 + (x1 < x2 ? 10 : -10), top + 200],
            [x2, top + 284],
            [x1, top + 284],
          ],
          random,
          10,
          1.4,
        ),
        LILAC,
        3,
      ),
    )
    .join('') +
  shape(
    drawn(
      [
        [104, top + 284],
        [146, top + 284],
        [140, top + 262],
        [110, top + 262],
      ],
      random,
      8,
      1,
    ),
    WOOD,
    2.6,
  ) +
  ring(125, top + 232, 30, '#D7F0FF', 3.2) +
  line(
    curve(
      [
        [110, top + 214],
        [118, top + 206],
        [128, top + 205],
      ],
      false,
    ),
    3.4,
    '#FFFFFF',
  ) +
  sparkle(142, top + 220, 6, CHEESE, 2);

const radar = top => {
  const c = [125, top + 206],
    r = 44,
    pts = k => star(c[0], c[1], r * k, r * k, 5).filter((_, i) => i % 2 === 0),
    dots = [1, 0.7, 0.85, 0.55, 0.9].map((k, i) => {
      const t = (2 * Math.PI * i) / 5 - Math.PI / 2;
      return [c[0] + r * k * Math.cos(t), c[1] + r * k * Math.sin(t)];
    });
  return (
    line(curve(pts(1)), 2.4, INK, { opacity: '.4' }) +
    line(curve(pts(0.62)), 2, INK, { opacity: '.3' }) +
    pts(1)
      .map(([x, y]) =>
        line(`M${num(c[0])},${num(c[1])}L${num(x)},${num(y)}`, 2, INK, { opacity: '.3' }),
      )
      .join('') +
    shape(curve(dots), ORANGE, 3, { 'fill-opacity': '.55' }) +
    [
      [78, top + 268, PINK],
      [125, top + 272, SKY],
      [172, top + 268, CHEESE],
    ]
      .map(
        ([x, y, col]) =>
          shape(
            `M${x - 13},${num(y)}L${x + 13},${num(y)}L${x + 10},${num(y + 16)}L${x - 10},${num(y + 16)}Z`,
            col,
            2.6,
          ) + line(`M${x + 13},${num(y + 4)}A6,6 0 0 1 ${x + 13},${num(y + 12)}`, 2.6),
      )
      .join('')
  );
};

const mailboxFace = (random, top) =>
  line(`M60,${num(top + 262)}L190,${num(top + 262)}`, 4, WOOD) +
  [
    [74, PINK],
    [104, SKY],
    [134, CHEESE],
    [164, CREAM],
  ]
    .map(
      ([x, c]) =>
        shape(box(x - 12, top + 220, x + 12, top + 262, random, 8, 1), c, 2.6) +
        line(`M${x - 6},${num(top + 232)}L${x + 6},${num(top + 232)}`, 2, INK, { opacity: '.5' }),
    )
    .join('') +
  speechBubble(random, 70, top + 136, 110, 54) +
  questionMark(125, top + 178, 28, ORANGE);

const panes = top =>
  [
    [80, top + 146],
    [170, top + 146],
    [80, top + 202],
    [170, top + 202],
    [80, top + 258],
    [170, top + 258],
  ]
    .map(([x, y], i) =>
      i === 2 ? sparkle(x, y, 9, CHEESE, 2.2) : dot(x, y, 4, i % 2 ? SKY : PINK, { opacity: '.9' }),
    )
    .join('');

const facadeStars = top =>
  sparkle(48, top + 60, 5) +
  sparkle(276, top + 160, 5) +
  dot(30, top + 230, 2.2, CREAM) +
  dot(300, top + 60, 2.2, CREAM) +
  sparkle(24, top + 330, 4);

const lights = (random, top) =>
  bulbs(
    [
      [20, top + 22],
      [56, top + 34],
      [92, top + 24],
      [128, top + 36],
      [164, top + 24],
      [200, top + 36],
      [236, top + 24],
      [272, top + 36],
      [302, top + 24],
    ],
    ['gul', 'roed', 'blaa', 'lyseroed'],
    random,
  );

const townHouse = name => {
  const house = require(`./byhuse/${name}.js`);
  return { ...house, draw: (random, top) => house.draw(kit(), random, top) };
};

const houses = [
  townHouse('boers'),
  townHouse('galaksen'),
  townHouse('taarnet'),
  {
    id: 'gaet',
    head: 40,
    seed: 41,
    roof: 118,
    wallColor: SKY,
    roofColor: SLATE,
    draw: (r, top) =>
      wall(r, top, SKY) +
      mansard(r, top, 118, SLATE) +
      line(`M160,${num(top - 118 + 24)}L160,${num(top - 118 + 10)}`, 4) +
      questionMark(160, top - 118 + 8, 34, CHEESE) +
      cornice(r, top, SLATE) +
      windowFrame(r, top, panes(top), 'grid') +
      door(r, top, SLATE, false) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
  townHouse('indeks'),
  townHouse('regnskab'),
  townHouse('bydel'),
  townHouse('bag'),
  townHouse('horoskop'),
  {
    id: 'smag',
    head: 14,
    seed: 101,
    roof: 84,
    wallColor: CREAM,
    roofColor: TILE,
    draw: (r, top) =>
      wall(r, top, CREAM) +
      pediment(r, top, 84, TILE, false) +
      cornice(r, top, '#F3E2C6') +
      windowFrame(r, top, radar(top)) +
      door(r, top, WOOD) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
  {
    id: 'spoerg',
    head: 40,
    seed: 113,
    roof: 108,
    wallColor: CHEESE,
    roofColor: TILE,
    draw: (r, top) =>
      wall(r, top, CHEESE) +
      mansard(r, top, 108, TILE, false) +
      speechBubble(r, 104, top - 108 - 30, 112, 56) +
      questionMark(160, top - 108 + 6, 30, ORANGE) +
      cornice(r, top, TILE) +
      windowFrame(r, top, mailboxFace(r, top)) +
      door(r, top, ORANGE_DARK) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
];

const lamp = () => {
  const r = seeded(7);
  return (
    line('M30,250L30,60', 7) +
    shape(box(18, 236, 42, 256, r, 8, 1), INK, 3) +
    shape(
      drawn(
        [
          [10, 24],
          [50, 24],
          [30, 4],
        ],
        r,
        8,
        1,
      ),
      INK,
      3,
    ) +
    shape(
      drawn(
        [
          [14, 62],
          [46, 62],
          [42, 26],
          [18, 26],
        ],
        r,
        8,
        1.2,
      ),
      'var(--lys, #FFF3D6)',
      3.4,
    ) +
    line('M30,26L30,62', 2.4, INK, { opacity: '.35' }) +
    dot(30, 4, 4, INK)
  );
};

const bike = () => {
  const r = seeded(19),
    wheel = (x, y) =>
      ring(x, y, 28, 'none', 4) + ring(x, y, 20, 'none', 2, { opacity: '.35' }) + dot(x, y, 4, INK),
    frame =
      'M40,70L72,32M40,70L80,74M80,74L72,32M72,32L112,30M80,74L112,30M112,30L120,70M112,30L116,20M106,18L126,18',
    saddle = 'M60,28L82,28';
  return (
    wheel(40, 70) +
    wheel(120, 70) +
    line(frame, 8) +
    line(frame, 3.6, SKY) +
    line(saddle, 7) +
    shape(box(120, 32, 148, 50, r, 8, 1), CREAM, 2.8) +
    line('M124,38L144,38M124,44L144,44', 1.8, INK, { opacity: '.5' })
  );
};

const bench = () => {
  const r = seeded(29);
  return (
    shape(box(10, 36, 150, 48, r, 10, 1.2), WOOD, 3) +
    shape(box(10, 20, 150, 32, r, 10, 1.2), WOOD, 3) +
    shape(box(14, 54, 150, 66, r, 10, 1.2), WOOD, 3) +
    line('M24,66L20,88M136,66L140,88M24,48L24,54M136,48L136,54', 5) +
    line('M18,34L18,20M142,34L142,20', 4)
  );
};

const bollard = () => {
  const r = seeded(31);
  return (
    shape(box(8, 10, 22, 68, r, 8, 1), '#6B5A4C', 3) +
    shape(curve(wobble(oval(15, 10, 8, 5, 14), r, 0.6)), '#6B5A4C', 3) +
    line('M8,28L22,28', 3, CREAM, { opacity: '.8' })
  );
};

const mailbox = () => {
  const r = seeded(43);
  return (
    line('M30,96L30,120', 7) +
    shape(box(8, 20, 52, 96, r, 10, 1.2), ORANGE_DARK, 3.2) +
    `<path d="M8,20A22,16 0 0 1 52,20Z" fill="${ORANGE_DARK}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>` +
    line('M16,40L44,40', 4) +
    line('M18,58L42,58M18,66L36,66', 2, INK, { opacity: '.45' })
  );
};

const spruce = () => {
  const r = seeded(47);
  return (
    [
      [60, 50, 30],
      [60, 86, 40],
      [60, 124, 52],
    ]
      .map(([x, y, w]) =>
        shape(
          drawn(
            [
              [x - w, y + 34],
              [x, y - 18],
              [x + w, y + 34],
            ],
            r,
            8,
            1.4,
          ),
          LEAF,
          3,
        ),
      )
      .join('') +
    shape(box(50, 156, 70, 178, r, 6, 0.8), WOOD, 2.6) +
    sparkle(60, 32, 11, CHEESE, 2.6) +
    [
      [46, 82, ORANGE],
      [76, 100, PINK],
      [40, 130, SKY],
      [82, 140, CHEESE],
      [60, 112, ORANGE],
    ]
      .map(([x, y, c]) => dot(x, y, 4.5, c, { stroke: INK, 'stroke-width': '1.8' }))
      .join('')
  );
};

const cloud = seed => {
  const r = seeded(seed);
  return `<path d="${curve(
    wobble(
      [
        [20, 70],
        [8, 50],
        [30, 32],
        [62, 36],
        [84, 14],
        [122, 12],
        [146, 30],
        [174, 34],
        [192, 56],
        [176, 74],
      ],
      r,
      2,
    ),
  )}" fill="var(--sky-fyld, #FFFFFF)" stroke="var(--sky-kant, ${INK})" stroke-width="3" stroke-linejoin="round"/>`;
};

const sun = () =>
  Array.from({ length: 8 }, (_, i) => {
    const t = (Math.PI * i) / 4,
      x1 = 60 + 46 * Math.cos(t),
      y1 = 60 + 46 * Math.sin(t),
      x2 = 60 + 58 * Math.cos(t),
      y2 = 60 + 58 * Math.sin(t);
    return line(`M${num(x1)},${num(y1)}L${num(x2)},${num(y2)}`, 4.4);
  }).join('') + ring(60, 60, 36, CHEESE, 3.4);

const moon = () =>
  `<path d="M76,14.5A44,44 0 1 0 76,85.5A36,36 0 1 1 76,14.5Z" fill="${CREAM}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>` +
  dot(30, 40, 4, '#E8DCC2') +
  dot(24, 60, 5, '#E8DCC2') +
  dot(38, 76, 3, '#E8DCC2');

const skyline = () => {
  const r = seeded(59),
    pts = [[0, 320]];
  const push = (...p) => pts.push(...p);
  push(
    [0, 240],
    [40, 240],
    [60, 200],
    [80, 240],
    [120, 240],
    [120, 210],
    [150, 180],
    [180, 210],
    [180, 240],
  );
  push([210, 240], [210, 130], [214, 122], [262, 122], [266, 130], [266, 240]);
  push(
    [300, 240],
    [300, 200],
    [330, 170],
    [360, 200],
    [360, 240],
    [400, 240],
    [400, 220],
    [430, 190],
    [460, 220],
    [460, 240],
  );
  push([520, 240], [520, 160], [540, 160], [545, 150], [560, 160], [580, 160], [580, 240]);
  push(
    [640, 240],
    [640, 200],
    [690, 200],
    [700, 150],
    [706, 150],
    [708, 60],
    [712, 30],
    [716, 60],
    [718, 150],
    [724, 150],
    [734, 200],
    [780, 200],
    [780, 240],
  );
  push(
    [840, 240],
    [840, 220],
    [870, 190],
    [900, 220],
    [900, 240],
    [940, 240],
    [940, 215],
    [970, 185],
    [1000, 215],
    [1000, 240],
  );
  push(
    [1040, 240],
    [1040, 190],
    [1050, 150],
    [1080, 120],
    [1120, 108],
    [1160, 120],
    [1190, 150],
    [1200, 190],
    [1200, 240],
  );
  push(
    [1260, 240],
    [1260, 200],
    [1300, 200],
    [1300, 240],
    [1330, 240],
    [1330, 120],
    [1336, 112],
    [1358, 112],
    [1364, 120],
    [1364, 100],
    [1372, 60],
    [1380, 100],
    [1380, 240],
  );
  push(
    [1430, 240],
    [1430, 160],
    [1434, 160],
    [1434, 240],
    [1480, 240],
    [1480, 140],
    [1600, 110],
    [1600, 150],
    [1486, 170],
    [1486, 240],
  );
  push([1600, 240], [1600, 320]);
  return (
    `<path d="${curve(wobble(densify(pts, 30), r, 1.4))}" fill="var(--silhuet, #B9C8D6)"/>` +
    line('M708,60L712,70M710,90L714,100M708,120L712,130', 2.2, 'var(--silhuet-kant, #8FA3B6)') +
    soft('M1050,150L1190,150L1190,160L1050,160Z', 'var(--silhuet-kant, #8FA3B6)', {
      opacity: '.5',
    }) +
    line('M1434,160L1480,160M1434,200L1480,200', 2.4, 'var(--silhuet-kant, #8FA3B6)')
  );
};

const bollenaut = () => {
  const r = seeded(67);
  return (
    shape(box(98, 72, 128, 118, r, 8, 1.2), '#9AA8C8', 3.2) +
    line('M104,84L122,84M104,96L122,96', 2.2, INK, { opacity: '.4' }) +
    line('M70,30L70,10', 3.2) +
    dot(70, 8, 4.5, ORANGE, { stroke: INK, 'stroke-width': '2.4' }) +
    bun(r, 70, 112, 92, 'look') +
    `<ellipse cx="70" cy="76" rx="58" ry="52" fill="rgba(255,255,255,.22)" stroke="${INK}" stroke-width="3.4"/>` +
    line(
      curve(
        [
          [26, 64],
          [36, 42],
          [56, 30],
        ],
        false,
      ),
      4,
      '#FFFFFF',
      { opacity: '.85' },
    )
  );
};

const leg = () => {
  const r = seeded(73);
  return (
    line('M15,0L15,36', 6) +
    shape(
      drawn(
        [
          [6, 32],
          [28, 32],
          [31, 47],
          [3, 47],
        ],
        r,
        6,
        0.8,
      ),
      ORANGE,
      3,
    )
  );
};

const PARCH = '#F6E4B8',
  PARCH_DARK = '#E6CD96',
  PARCH_LIGHT = '#FFF3D6',
  RED = '#D63A3A',
  FELT = '#2E7D5B',
  FELT_DARK = '#1F5A41',
  NEON_BASE = '#1B1330';

const poly = points => `M${points.map(pt).join('L')}Z`;

const pin = (x, y, r, color, width = 2.8) => {
  const hy = y - r * 2.1;
  const d = `M${num(x)},${num(y)}C${num(x - r * 0.3)},${num(y - r * 0.9)} ${num(x - r)},${num(hy + r * 0.9)} ${num(x - r)},${num(hy)}A${num(r)},${num(r)} 0 1 1 ${num(x + r)},${num(hy)}C${num(x + r)},${num(hy + r * 0.9)} ${num(x + r * 0.3)},${num(y - r * 0.9)} ${num(x)},${num(y)}Z`;
  return (
    shape(d, color, width) + dot(x, hy, r * 0.42, CREAM, { stroke: INK, 'stroke-width': '1.8' })
  );
};

const spireSide = (half, t) => half * (0.4 * t + 0.6 * t * t) + (t > 0.8 ? (t - 0.8) * 55 : 0);

const spire = (random, cx, baseY, half, h, color, snow = true) => {
  const ts = [0.25, 0.5, 0.75, 1],
    right = ts.map(t => [cx + spireSide(half, t), baseY - h * (1 - t)]),
    left = ts.map(t => [cx - spireSide(half, t), baseY - h * (1 - t)]).reverse(),
    tiles = [-2, -1, 0, 1, 2]
      .map(k =>
        line(
          `M${num(cx + k * 1.5)},${num(baseY - h + 10)}L${num(cx + k * half * 0.4)},${num(baseY - 4)}`,
          2,
          INK,
          { opacity: '.22' },
        ),
      )
      .join(''),
    f = 0.36,
    sy = baseY - h * (1 - f),
    sw = spireSide(half, f),
    cap = snow
      ? snowCap(
          [
            [cx, baseY - h - 2],
            [cx + spireSide(half, f / 2) + 2, baseY - h * (1 - f / 2)],
            [cx + sw + 3, sy],
            [cx + sw * 0.6, sy + 9],
            [cx + sw * 0.25, sy + 1],
            [cx - sw * 0.1, sy + 10],
            [cx - sw * 0.5, sy + 1],
            [cx - sw - 3, sy + 4],
            [cx - spireSide(half, f / 2) - 2, baseY - h * (1 - f / 2)],
          ],
          random,
        )
      : '';
  return (
    shape(
      drawn([[cx, baseY - h], ...right, ...left], random, 14, 1.4),
      `var(--tag, ${color})`,
      3.6,
    ) +
    tiles +
    soft(
      poly([
        [cx - 4, baseY - h + 8],
        [cx - half * 0.55, baseY - 6],
        [cx - half * 0.2, baseY - 6],
      ]),
      CREAM,
      { opacity: '.18' },
    ) +
    cap
  );
};

const parapet = (random, x1, x2, merTop, wallTop, bottom, n, color, snow = true) => {
  const mw = (x2 - x1) / (n + (n - 1) * 0.7),
    gw = mw * 0.7,
    pts = [[x1, bottom]];
  let caps = '';
  for (let i = 0; i < n; i++) {
    const a = x1 + i * (mw + gw);
    pts.push([a, merTop], [a + mw, merTop]);
    if (i < n - 1) pts.push([a + mw, wallTop], [a + mw + gw, wallTop]);
    if (snow)
      caps += snowCap(
        [
          [a - 2, merTop - 7],
          [a + mw + 2, merTop - 7],
          [a + mw + 2, merTop + 4],
          [a - 2, merTop + 4],
        ],
        random,
      );
  }
  pts.push([x2, bottom]);
  return shape(drawn(pts, random, 20, 1.2), `var(--mur, ${color})`, 3.6) + caps;
};

const crease = (x, y1, y2, light = 3) =>
  line(`M${x},${num(y1)}L${x},${num(y2)}`, 2.6, INK, { opacity: '.38' }) +
  line(`M${x + light},${num(y1)}L${x + light},${num(y2)}`, 2.4, '#FFFFFF', { opacity: '.55' });

const shade = (x1, y1, x2, y2, random, opacity = 0.11) =>
  soft(box(x1, y1, x2, y2, random, 40, 0.6), INK, { opacity: String(opacity) });

const contours = (cx, cy, rx, ry, n, opacity = 0.2) =>
  Array.from({ length: n }, (_, i) => {
    const k = 1 - i / (n + 0.4);
    return line(curve(wobble(oval(cx, cy, rx * k, ry * k, 16), seeded(cx + i), 2.4)), 2, INK, {
      opacity: String(opacity),
    });
  }).join('');

const patch = (random, cx, cy, rx, ry, color, opacity = 0.34) => {
  const d = curve(wobble(oval(cx, cy, rx, ry, 14), random, rx * 0.22));
  return (
    soft(d, color, { opacity: String(opacity) }) +
    line(d, 2, INK, { opacity: '.28', 'stroke-dasharray': '6 5' })
  );
};

const river = (d, width = 7) =>
  line(d, width + 3.6, INK, { opacity: '.4' }) +
  line(d, width, SKY) +
  line(d, 2, '#FFFFFF', { opacity: '.7' });

const streets = (random, x1, y1, x2, y2, opacity = 0.16) => {
  const out = [],
    rows = Math.max(2, Math.round((y2 - y1) / 44)),
    cols = Math.max(2, Math.round((x2 - x1) / 60));
  for (let i = 1; i < rows; i++) {
    const y = y1 + ((y2 - y1) * i) / rows + (random() - 0.5) * 12,
      a = x1 + random() * 24,
      b = x2 - random() * 24;
    out.push(`M${num(a)},${num(y)}L${num(b)},${num(y + (random() - 0.5) * 8)}`);
  }
  for (let i = 1; i < cols; i++) {
    const x = x1 + ((x2 - x1) * i) / cols + (random() - 0.5) * 14,
      a = y1 + random() * 20,
      b = y2 - random() * 20;
    out.push(`M${num(x)},${num(a)}L${num(x + (random() - 0.5) * 8)},${num(b)}`);
  }
  return line(out.join(''), 2, INK, { opacity: String(opacity), 'stroke-dasharray': '26 7 5 7' });
};

const archWin = (random, cx, y, w, h, extra = '') =>
  `<path d="M${num(cx - w / 2)},${num(y + h)}L${num(cx - w / 2)},${num(y + w / 2)}A${num(w / 2)},${num(w / 2)} 0 0 1 ${num(cx + w / 2)},${num(y + w / 2)}L${num(cx + w / 2)},${num(y + h)}Z" fill="var(--glas, #DDEFF8)" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>` +
  line(
    `M${num(cx)},${num(y + 4)}L${num(cx)},${num(y + h)}M${num(cx - w / 2)},${num(y + h * 0.55)}L${num(cx + w / 2)},${num(y + h * 0.55)}`,
    2.4,
  ) +
  line(
    `M${num(cx - w / 2 + 5)},${num(y + w / 2)}L${num(cx - w / 2 + 5)},${num(y + h * 0.4)}`,
    2.4,
    '#FFFFFF',
    { opacity: '.6' },
  ) +
  extra;

const compass = (cx, cy, r) => {
  const ticks = Array.from({ length: 24 }, (_, i) => {
      const t = (Math.PI * 2 * i) / 24,
        a = r * (i % 6 === 0 ? 0.74 : 0.84);
      return `M${num(cx + a * Math.cos(t))},${num(cy + a * Math.sin(t))}L${num(cx + r * 0.94 * Math.cos(t))},${num(cy + r * 0.94 * Math.sin(t))}`;
    }).join(''),
    cardinal = star(cx, cy, r * 0.82, r * 0.15, 4, 0),
    diagonal = star(cx, cy, r * 0.5, r * 0.13, 4, Math.PI / 4);
  return (
    ring(cx, cy, r + 13, PARCH_DARK, 3.6) +
    ring(cx, cy, r + 3, 'none', 2.4) +
    ring(cx, cy, r, 'var(--glas, #DDEFF8)', 3.6) +
    line(ticks, 2, INK, { opacity: '.55' }) +
    piece(
      'kompas',
      shape(poly(diagonal), CHEESE, 2.2) +
        shape(poly(cardinal), CREAM, 2.6) +
        shape(
          poly([
            [cx, cy - r * 0.82],
            [cx - r * 0.12, cy],
            [cx + r * 0.12, cy],
          ]),
          ORANGE,
          2.2,
        ) +
        dot(cx, cy, 5, INK) +
        dot(cx, cy, 2, CREAM),
    )
  );
};

const sundial = (cx, cy, r) => {
  const root = [cx, cy - r * 0.46],
    reach = angle => {
      const down = r * 0.46 * Math.cos(angle);
      return down + Math.sqrt(down * down + r * r * (1 - 0.46 * 0.46));
    },
    hours = [-72, -54, -36, -18, 0, 18, 36, 54, 72]
      .map(deg => {
        const t = (deg * Math.PI) / 180,
          far = reach(t) - 4,
          near = far - (deg % 36 ? 7 : 12);
        return `M${num(root[0] + near * Math.sin(t))},${num(root[1] + near * Math.cos(t))}L${num(root[0] + far * Math.sin(t))},${num(root[1] + far * Math.cos(t))}`;
      })
      .join(''),
    long = r * 1.02;
  return (
    ring(cx, cy, r + 9, PARCH_DARK, 3.4) +
    ring(cx, cy, r, 'var(--glas, #DDEFF8)', 3.2) +
    line(hours, 2.4, INK, { opacity: '.7' }) +
    piece(
      'solur',
      `<g transform="rotate(-34 ${num(root[0])} ${num(root[1])})">${soft(
        `M${num(root[0] - 1.5)},${num(root[1])}L${num(root[0] - 5.5)},${num(root[1] + long)}L${num(root[0] + 5.5)},${num(root[1] + long)}L${num(root[0] + 1.5)},${num(root[1])}Z`,
        INK,
        { opacity: '.62' },
      )}</g>`,
    )
  );
};

const gnomon = (cx, cy, r) =>
  shape(
    `M${num(cx)},${num(cy - r * 0.6)}L${num(cx + 6)},${num(cy + r * 0.16)}L${num(cx - 6)},${num(cy + r * 0.16)}Z`,
    ORANGE,
    2.4,
  );

const pennant = (x, y, h, color, random) =>
  line(`M${x - 17},${y}L${x + 17},${y}`, 4) +
  shape(
    drawn(
      [
        [x - 14, y + 2],
        [x + 14, y + 2],
        [x + 14, y + h],
        [x, y + h - 16],
        [x - 14, y + h],
      ],
      random,
      12,
      0.8,
    ),
    color,
    3,
  ) +
  ring(x, y + 24, 7, CHEESE, 2.4) +
  dot(x, y + 24, 2.2, INK);

const bridgeAndMoat = random =>
  shape(
    drawn(
      [
        [0, 730],
        [60, 726],
        [140, 732],
        [225, 728],
        [225, 760],
        [0, 760],
      ],
      random,
      22,
      1.8,
    ),
    'var(--himmel-1, #7CC8F2)',
    3.4,
  ) +
  shape(
    drawn(
      [
        [375, 728],
        [440, 733],
        [505, 726],
        [505, 760],
        [375, 760],
      ],
      random,
      22,
      1.8,
    ),
    'var(--himmel-1, #7CC8F2)',
    3.4,
  ) +
  line(
    'M20,744L58,744M70,754L120,754M150,742L196,742M392,742L430,742M446,752L490,752',
    2.6,
    '#FFFFFF',
    { opacity: '.8' },
  ) +
  [
    [92, 736],
    [122, 730],
    [150, 738],
  ]
    .map(([x, y], i) =>
      piece(
        `orm-${i + 2}`,
        shape(
          `M${x - 14},${num(y + 14)}A14,${i === 1 ? 22 : 16} 0 0 1 ${x + 14},${num(y + 14)}Z`,
          LEAF,
          2.8,
        ) +
          line(
            `M${x - 6},${num(y + 6)}L${x - 3},${num(y + 11)}M${x + 4},${num(y + 6)}L${x + 7},${num(y + 11)}`,
            1.8,
            INK,
            { opacity: '.4' },
          ),
      ),
    )
    .join('') +
  piece(
    'orm-1',
    shape(
      poly([
        [54, 746],
        [58, 730],
        [68, 724],
        [78, 730],
        [76, 746],
      ]),
      LEAF,
      3,
    ) +
      dot(66, 732, 2.4, INK) +
      line('M58,738Q64,741 70,738', 1.8) +
      shape(
        poly([
          [60, 726],
          [62, 718],
          [66, 726],
        ]),
        ORANGE,
        2,
      ),
  );

const drawbridge = random =>
  shape(box(206, 748, 394, 760, random, 24, 1), WOOD, 3.2) +
  line(
    'M222,748L222,760M246,748L246,760M270,748L270,760M294,748L294,760M318,748L318,760M342,748L342,760M366,748L366,760M386,748L386,760',
    2,
    INK,
    { opacity: '.4' },
  ) +
  line('M228,574L206,744M372,574L394,744', 3.4, INK) +
  dot(228, 574, 5, CHEESE, { stroke: INK, 'stroke-width': '2.4' }) +
  dot(372, 574, 5, CHEESE, { stroke: INK, 'stroke-width': '2.4' });

const castle = () => {
  let pinNo = 0;
  const castlePin = (...args) => piece(`pin-${++pinNo}`, pin(...args));
  const r = seeded(131),
    doorsX = [738, 888],
    emblems = [
      (cx, cy) =>
        line(
          curve(
            [
              [cx - 8, cy - 5],
              [cx - 6, cy - 12],
              [cx, cy - 14],
              [cx + 7, cy - 12],
              [cx + 7, cy - 4],
              [cx, cy + 1],
              [cx, cy + 4],
            ],
            false,
          ),
          3.4,
        ) + dot(cx, cy + 10, 2.4, INK),
      (cx, cy) => shape(poly(star(cx, cy, 12, 12, 5).filter((_, i) => i % 2 === 0)), ORANGE, 2.4),
    ];
  const cloudAt = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">${cloud(7)}</g>`;
  const back =
    cloudAt(440, 36, 0.8) +
    cloudAt(790, 120, 0.7) +
    sparkle(30, 150, 9, CHEESE, 2.4) +
    sparkle(560, 60, 7, CHEESE, 2.2) +
    sparkle(930, 90, 8, CHEESE, 2.4) +
    dot(250, 80, 3, CREAM) +
    dot(880, 190, 3, CREAM) +
    dot(40, 50, 3, CREAM);
  const ridge = pts =>
    shape(drawn(pts, r, 22, 1.6), 'var(--silhuet, #BCCBD9)', 3.2) +
    line(
      pts
        .filter((_, i) => i % 2 === 1 && i < pts.length - 2)
        .map(([x, y]) => `M${x},${y + 6}L${x - 16},${y + 52}M${x},${y + 6}L${x + 14},${y + 44}`)
        .join(''),
      2,
      'var(--silhuet-kant, #93A7BA)',
    ) +
    snowCap(
      pts
        .filter((_, i) => i % 2 === 1 && i < pts.length - 2)
        .flatMap(([x, y]) => [
          [x - 14, y + 18],
          [x, y - 3],
          [x + 14, y + 18],
          [x + 4, y + 14],
          [x - 3, y + 21],
          [x - 9, y + 14],
        ])
        .slice(0, 6),
      r,
    );
  const mountains = ridge([
    [760, 540],
    [812, 440],
    [862, 372],
    [900, 440],
    [960, 540],
  ]);
  const keep =
    shape(box(664, 230, 784, 520, r, 36, 1.4), `var(--mur, ${PARCH_LIGHT})`, 3.6) +
    shade(724, 230, 784, 520, r) +
    crease(724, 232, 518) +
    streets(r, 670, 250, 778, 510, 0.14) +
    patch(r, 688, 450, 18, 28, LEAF, 0.4) +
    patch(r, 762, 470, 14, 22, SKY, 0.5) +
    archWin(r, 696, 270, 34, 68) +
    archWin(r, 752, 270, 34, 68) +
    ring(724, 410, 24, 'var(--glas, #DDEFF8)', 3.4) +
    line('M724,386L724,434M700,410L748,410', 2.2) +
    shape(box(658, 222, 790, 240, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
    spire(r, 724, 224, 78, 112, ORANGE_DARK) +
    line('M724,112L724,96', 4) +
    castlePin(724, 98, 14, ORANGE);
  const rightTower =
    shape(box(888, 330, 952, 520, r, 36, 1.2), `var(--mur, ${PARCH})`, 3.6) +
    shade(922, 330, 952, 520, r, 0.1) +
    archWin(r, 920, 372, 24, 50) +
    shape(box(882, 322, 958, 338, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
    spire(r, 920, 326, 50, 84, PLUM) +
    castlePin(920, 244, 10, CHEESE);
  const hall =
    shape(box(500, 500, 960, 760, r, 40, 1.8), `var(--mur, ${PARCH})`, 3.6) +
    shade(655, 500, 805, 760, r) +
    shade(805, 500, 960, 760, r, 0.12) +
    crease(655, 502, 758) +
    crease(805, 502, 758) +
    streets(r, 510, 508, 950, 750, 0.15) +
    patch(r, 540, 705, 28, 24, LEAF, 0.4) +
    line('M505,580L560,596L640,570L760,600L890,580L955,598', 2.4, INK, {
      opacity: '.25',
      'stroke-dasharray': '10 5 2 5',
    }) +
    line('M510,520L950,520', 2, INK, { opacity: '.0' });
  const hallTop = parapet(r, 500, 960, 466, 500, 520, 11, PARCH);
  const turret = (cx, color, pinColor) =>
    shape(box(cx - 30, 390, cx + 30, 760, r, 40, 1.2), `var(--mur, ${PARCH_LIGHT})`, 3.6) +
    shade(cx + 6, 390, cx + 30, 760, r, 0.1) +
    archWin(r, cx, 440, 26, 60) +
    archWin(r, cx, 540, 22, 48) +
    shape(box(cx - 36, 382, cx + 36, 398, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
    spire(r, cx, 388, 42, 78, color) +
    castlePin(cx, 312, 10, pinColor);
  const sunGate = (() => {
    const own = seeded(947),
      cx = 586,
      spring = 652,
      inner = 56,
      outer = 76,
      around = (radius, deg, y = spring) => {
        const t = (deg * Math.PI) / 180;
        return [cx + radius * Math.cos(t), y - radius * Math.sin(t)].map(num);
      },
      opening = `M${cx - inner},760L${cx - inner},${spring}A${inner},${inner} 0 0 1 ${cx + inner},${spring}L${cx + inner},760Z`,
      ray = deg => {
        const t = (deg * Math.PI) / 180,
          up = (760 - spring) * Math.sin(t),
          far =
            inner * Math.abs(Math.tan(t)) < 760 - spring
              ? inner / Math.abs(Math.cos(t))
              : up + Math.sqrt(up * up + inner * inner - (760 - spring) ** 2);
        return around(far, deg, 760);
      },
      beams = [0, 2, 4, 6, 8, 10]
        .map(i => {
          const edge = Array.from({ length: 7 }, (_, k) => ray(((i + k / 6) * 180) / 11));
          return `M${cx},760L${edge.join('L')}Z`;
        })
        .join(''),
      arch = Array.from({ length: 9 }, (_, i) =>
        shape(
          `M${around(outer, i * 20)}A${outer},${outer} 0 0 0 ${around(outer, i * 20 + 20)}L${around(inner, i * 20 + 20)}A${inner},${inner} 0 0 1 ${around(inner, i * 20)}Z`,
          i % 2 ? CREAM : CHEESE,
          2.8,
        ),
      ).join(''),
      jambs = [spring, spring + 36, spring + 72]
        .flatMap((y, i) =>
          [cx - outer, cx + inner].map(x =>
            shape(box(x, y, x + outer - inner, y + 36, own, 20, 0.8), i % 2 ? CHEESE : CREAM, 2.8),
          ),
        )
        .join(''),
      sun = 356,
      rays = star(cx, sun, 80, 60, 12).map(point => point.map(num).join(',')),
      sunrise =
        piece('sol', shape(`M${rays.join('L')}Z`, ORANGE, 3)) +
        piece(
          'solbolle',
          ring(cx, sun, 53, CHEESE, 3.2) +
            line(curve(oval(cx, sun, 43, 43, 24).slice(13, 18), false), 4, '#FFFFFF', {
              opacity: '.55',
            }) +
            bun(own, cx, sun + 37, 78, 'cool'),
        ),
      wall =
        shape(box(500, 430, 672, 760, own, 40, 1.6), `var(--mur, ${PARCH})`, 3.6) +
        shade(586, 430, 672, 760, own, 0.07) +
        patch(own, 516, 600, 12, 40, LEAF, 0.4) +
        patch(own, 656, 470, 14, 24, SKY, 0.45) +
        streets(own, 506, 448, 666, 560, 0.2) +
        sundial(cx, 486, 34) +
        soft(opening, CREAM) +
        soft(beams, CHEESE) +
        line(opening, 3.6) +
        arch +
        jambs +
        shade(673, 502, 685, 748, own, 0.13);
    return (
      wall +
      sunrise +
      piece('solmur', parapet(own, 498, 674, 394, 418, 440, 4, PARCH) + gnomon(cx, 486, 34))
    );
  })();
  const doorAt = (cx, i) =>
    shape(box(cx - 44, 620, cx + 44, 760, r, 30, 1.4), PARCH_DARK, 3.6) +
    shape(box(cx - 35, 640, cx + 35, 760, r, 30, 1.2), 'var(--entre, #2A1C14)', 3.4) +
    soft(
      `M${cx - 28},648L${cx + 28},648L${cx + 28},760L${cx - 28},760Z`,
      'var(--entre-lys, #4A3324)',
      { opacity: '.8' },
    ) +
    shape(box(cx - 48, 616, cx + 48, 634, r, 26, 1), PARCH_LIGHT, 3.2) +
    ring(cx, 590, 20, PARCH_LIGHT, 3.2) +
    emblems[i](cx, 590);
  const route =
    line(
      curve(
        [
          [944, 545],
          [905, 556],
          [866, 534],
          [820, 552],
          [772, 530],
          [716, 552],
          [698, 546],
        ],
        false,
      ),
      4.4,
      RED,
      { 'stroke-dasharray': '0.1 10' },
    ) +
    line('M688,538L704,554M704,538L688,554', 5, INK) +
    line('M688,538L704,554M704,538L688,554', 2.6, RED) +
    ring(946, 545, 6, CREAM, 2.6);
  const gatehouse =
    shape(box(180, 252, 420, 760, r, 40, 1.6), `var(--mur, ${PARCH})`, 3.6) +
    shade(300, 252, 420, 760, r, 0.07) +
    crease(300, 254, 332) +
    crease(300, 450, 548) +
    patch(r, 200, 640, 18, 60, LEAF, 0.4) +
    patch(r, 400, 640, 18, 60, SKY, 0.45) +
    streets(r, 190, 270, 410, 340, 0.2) +
    streets(r, 190, 480, 410, 548, 0.22) +
    compass(300, 392, 58) +
    `<path d="M225,760L225,625A75,75 0 0 1 375,625L375,760Z" fill="var(--entre, #2A1C14)" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>` +
    shape(
      `M214,760L214,620A86,86 0 0 1 386,620L386,760L375,760L375,625A75,75 0 0 0 225,625L225,760Z`,
      PARCH_DARK,
      3.4,
    ) +
    [-3, -2, -1, 0, 1, 2, 3]
      .map(k =>
        line(
          `M${300 + k * 22},560L${300 + k * 22},${num(626 - Math.abs(k) * 10)}`,
          3,
          'var(--entre-lys, #4A3324)',
        ),
      )
      .join('') +
    line('M236,586L364,586M228,622L372,622', 3, 'var(--entre-lys, #4A3324)') +
    castlePin(300, 538, 11, ORANGE) +
    shape(box(196, 462, 214, 520, r, 12, 0.8), PARCH_DARK, 3) +
    shape(box(386, 462, 404, 520, r, 12, 0.8), PARCH_DARK, 3) +
    shape(box(197, 448, 213, 466, r, 8, 0.8), 'var(--lys, #FFF3D6)', 2.8) +
    shape(box(387, 448, 403, 466, r, 8, 0.8), 'var(--lys, #FFF3D6)', 2.8);
  const pennants = pennant(204, 274, 96, ORANGE, r) + pennant(396, 274, 96, SKY, r);
  const gateTop = parapet(r, 180, 420, 222, 252, 270, 5, PARCH);
  const towerA =
    shape(box(60, 196, 180, 760, r, 40, 1.8), `var(--mur, ${PARCH_LIGHT})`, 3.6) +
    shade(130, 196, 180, 760, r, 0.1) +
    [0, 1, 2]
      .map(k =>
        line(`M64,${300 + k * 100}Q120,${330 + k * 100} 176,${300 + k * 100}`, 2.4, INK, {
          opacity: '.28',
        }),
      )
      .join('') +
    patch(r, 96, 440, 26, 40, LEAF, 0.4) +
    river('M82,214Q70,300 90,380Q104,440 80,520Q66,620 88,728') +
    archWin(r, 120, 250, 34, 76) +
    archWin(r, 120, 500, 30, 66) +
    shape(box(54, 372, 186, 388, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
    [70, 96, 144, 170]
      .map(x =>
        shape(
          poly([
            [x - 5, 388],
            [x + 5, 388],
            [x, 400],
          ]),
          PARCH_DARK,
          2.4,
        ),
      )
      .join('') +
    shape(box(52, 186, 188, 206, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
    spire(r, 120, 192, 66, 96, ORANGE) +
    line('M120,98L120,44', 5) +
    dot(120, 44, 4.2, CHEESE, { stroke: INK, 'stroke-width': '2.4' });
  const towerB =
    shape(box(420, 220, 500, 760, r, 40, 1.6), `var(--mur, ${PARCH_LIGHT})`, 3.6) +
    shade(470, 220, 500, 760, r, 0.1) +
    archWin(r, 460, 270, 28, 62) +
    archWin(r, 460, 440, 26, 56) +
    shape(box(412, 212, 508, 230, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
    spire(r, 460, 216, 50, 86, SKY) +
    castlePin(460, 128, 11, ORANGE);
  const banner =
    line('M168,146L432,146', 6) +
    line('M168,146L432,146', 3, WOOD) +
    dot(166, 146, 5, CHEESE, { stroke: INK, 'stroke-width': '2.4' }) +
    dot(434, 146, 5, CHEESE, { stroke: INK, 'stroke-width': '2.4' }) +
    line('M200,146L200,152M400,146L400,152', 3) +
    `<g transform="translate(3 3)">${soft(
      poly([
        [180, 150],
        [420, 150],
        [420, 200],
        [180, 200],
      ]),
      INK,
    )}</g>` +
    shape(
      drawn(
        [
          [180, 150],
          [420, 150],
          [420, 200],
          [180, 200],
        ],
        r,
        30,
        1,
      ),
      CREAM,
      3.4,
    ) +
    shape(
      poly([
        [204, 202],
        [216, 202],
        [216, 224],
        [210, 218],
        [204, 224],
      ]),
      ORANGE,
      2.4,
    ) +
    shape(
      poly([
        [384, 202],
        [396, 202],
        [396, 224],
        [390, 218],
        [384, 224],
      ]),
      ORANGE,
      2.4,
    );
  const ground =
    shape(box(0, 748, 960, 760, r, 40, 1.4), LEAF, 3) +
    line('M520,756L548,756M610,753L640,753M720,756L756,756M860,753L890,753', 2.4, INK, {
      opacity: '.3',
    });
  const lightsRow = (points, y) =>
    bulbs(
      points.map((x, i) => [x, y + (i % 2 ? 9 : 0)]),
      ['gul', 'roed', 'blaa', 'lyseroed'],
      r,
    );
  const garland =
    lightsRow([196, 226, 256, 286, 316, 346, 376, 404], 280) +
    lightsRow([684, 716, 756, 796, 836, 876, 916, 950], 522);
  return (
    back +
    mountains +
    keep +
    rightTower +
    hall +
    hallTop +
    turret(813, LEAF, CHEESE) +
    route +
    doorsX.map((cx, i) => doorAt(cx, i)).join('') +
    towerA +
    sunGate +
    towerB +
    gatehouse +
    gateTop +
    pennants +
    garland +
    ground +
    bridgeAndMoat(r) +
    drawbridge(r) +
    shape(box(508, 747, 664, 760, seeded(953), 24, 1), PARCH_LIGHT, 3.2) +
    banner
  );
};

const vinylDisc = (cx, cy, r, label) =>
  ring(cx, cy, r, '#231A33', 3.4) +
  [0.86, 0.72, 0.58]
    .map(
      k =>
        `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r * k)}" fill="none" stroke="#FFFFFF" stroke-width="1.4" opacity=".18"/>`,
    )
    .join('') +
  line(
    `M${num(cx + r * 0.66)},${num(cy + r * 0.3)}A${num(r * 0.72)},${num(r * 0.72)} 0 0 1 ${num(cx + r * 0.3)},${num(cy + r * 0.66)}`,
    2.6,
    '#FFFFFF',
    { opacity: '.22' },
  ) +
  ring(cx, cy, r * 0.34, label, 2.6) +
  line(
    `M${num(cx - r * 0.2)},${num(cy - r * 0.1)}A${num(r * 0.22)},${num(r * 0.22)} 0 0 1 ${num(cx + r * 0.08)},${num(cy - r * 0.21)}`,
    2.4,
    CREAM,
  ) +
  dot(cx + r * 0.14, cy + r * 0.14, r * 0.045, CREAM) +
  dot(cx, cy, r * 0.07, INK);

const vinylShine = (cx, cy, r) =>
  line(
    `M${num(cx - r * 0.62)},${num(cy - r * 0.5)}A${num(r * 0.8)},${num(r * 0.8)} 0 0 1 ${num(cx - r * 0.2)},${num(cy - r * 0.78)}`,
    3.4,
    '#FFFFFF',
    { opacity: '.35' },
  );

const vinyl = (cx, cy, r, label, random) =>
  ring(cx, cy, r, '#231A33', 3.4) +
  [0.86, 0.72, 0.58]
    .map(
      k =>
        `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r * k)}" fill="none" stroke="#FFFFFF" stroke-width="1.4" opacity=".18"/>`,
    )
    .join('') +
  line(
    `M${num(cx - r * 0.62)},${num(cy - r * 0.5)}A${num(r * 0.8)},${num(r * 0.8)} 0 0 1 ${num(cx - r * 0.2)},${num(cy - r * 0.78)}`,
    3.4,
    '#FFFFFF',
    { opacity: '.35' },
  ) +
  ring(cx, cy, r * 0.34, label, 2.6) +
  dot(cx, cy, r * 0.07, INK);

const speaker = (random, x1, y1, x2, y2, name = '') => {
  const w = x2 - x1,
    cx = (x1 + x2) / 2;
  return (
    shape(box(x1, y1, x2, y2, random, 16, 1.2), '#2B2342', 3.4) +
    piece(
      name,
      ring(cx, y1 + w * 0.42, w * 0.3, '#4A3F6B', 3) + dot(cx, y1 + w * 0.42, w * 0.1, INK),
    ) +
    ring(cx, y2 - w * 0.3, w * 0.17, '#4A3F6B', 2.6) +
    dot(cx, y2 - w * 0.3, w * 0.05, INK)
  );
};

const beam = (x, y, spread, len, angle, color) => {
  const a = (angle * Math.PI) / 180,
    dx = Math.sin(a),
    dy = -Math.cos(a),
    px = Math.cos(a),
    py = Math.sin(a),
    ex = x + dx * len,
    ey = y + dy * len;
  return `<path d="M${num(x)},${num(y)}L${num(ex - px * spread)},${num(ey - py * spread)}L${num(ex + px * spread)},${num(ey + py * spread)}Z" fill="${color}" opacity=".55"/>`;
};

const mirrorBall = (cx, cy, r) => {
  const grid =
    Array.from({ length: 5 }, (_, i) => {
      const y = cy - r + ((i + 1) * 2 * r) / 6,
        half = Math.sqrt(Math.max(0, r * r - (y - cy) * (y - cy)));
      return `M${num(cx - half)},${num(y)}L${num(cx + half)},${num(y)}`;
    }).join('') +
    [-0.55, -0.2, 0.2, 0.55]
      .map(
        k =>
          `M${num(cx + r * k)},${num(cy - r * 0.9)}Q${num(cx + r * k * 1.3)},${num(cy)} ${num(cx + r * k)},${num(cy + r * 0.9)}`,
      )
      .join('');
  return (
    line(`M${num(cx)},${num(cy - r - 42)}L${num(cx)},${num(cy - r)}`, 3) +
    ring(cx, cy, r, '#CFD8E8', 3.4) +
    line(grid, 1.6, INK, { opacity: '.45' }) +
    soft(
      `M${num(cx - r * 0.7)},${num(cy - r * 0.3)}A${num(r * 0.8)},${num(r * 0.8)} 0 0 1 ${num(cx - r * 0.1)},${num(cy - r * 0.8)}L${num(cx - r * 0.35)},${num(cy - r * 0.2)}Z`,
      '#FFFFFF',
      { opacity: '.7' },
    ) +
    sparkle(cx - r - 10, cy - r * 0.6, 8, CREAM, 2) +
    sparkle(cx + r + 8, cy + r * 0.2, 7, CHEESE, 2) +
    sparkle(cx + r * 0.4, cy - r - 12, 5, PINK, 1.8)
  );
};

const neonFrame = (random, top) => {
  const tube = [
    [24, top + 24],
    [296, top + 24],
    [296, top + 108],
    [24, top + 108],
  ];
  return (
    line(poly(tube), 14, PINK, { opacity: '.3' }) +
    shape(
      drawn(
        [
          [16, top + 16],
          [304, top + 16],
          [304, top + 116],
          [16, top + 116],
        ],
        random,
        30,
        1.2,
      ),
      '#2B2342',
      3.4,
    ) +
    line(drawn(tube, random, 28, 1), 5.4, PINK) +
    line(drawn(tube, random, 28, 1), 1.8, '#FFFFFF', { opacity: '.8' }) +
    shape(box(30, top + 30, 290, top + 102, random, 30, 0.8), PAPER, 2.6) +
    shape(
      poly([
        [40, top + 8],
        [52, top + 8],
        [52, top + 16],
        [40, top + 16],
      ]),
      INK,
      1,
    ) +
    shape(
      poly([
        [268, top + 8],
        [280, top + 8],
        [280, top + 16],
        [268, top + 16],
      ]),
      INK,
      1,
    )
  );
};

const eqBars = (top, x1, y) =>
  [0, 1, 2, 3, 4, 5]
    .map(i => {
      const h = [22, 36, 18, 44, 28, 38][i],
        colors = [PINK, SKY, CHEESE, PINK, SKY, CHEESE];
      return shape(
        `M${x1 + i * 26},${num(y)}L${x1 + i * 26 + 18},${num(y)}L${x1 + i * 26 + 18},${num(y - h)}L${x1 + i * 26},${num(y - h)}Z`,
        colors[i],
        2.4,
      );
    })
    .join('');

const tekRoof = (random, top) => {
  const lampL = [48, top - 98],
    lampR = [272, top - 98];
  return (
    piece('plade', vinylDisc(160, top + 2, 72, ORANGE)) +
    vinylShine(160, top + 2, 72) +
    speaker(random, 14, top - 92, 76, top + 4, 'bas-v') +
    speaker(random, 244, top - 92, 306, top + 4, 'bas-h') +
    shape(
      drawn(
        [
          [lampL[0] - 12, lampL[1]],
          [lampL[0] + 12, lampL[1]],
          [lampL[0] + 8, lampL[1] - 16],
          [lampL[0] - 8, lampL[1] - 16],
        ],
        random,
        8,
        0.8,
      ),
      INK,
      3,
    ) +
    shape(
      drawn(
        [
          [lampR[0] - 12, lampR[1]],
          [lampR[0] + 12, lampR[1]],
          [lampR[0] + 8, lampR[1] - 16],
          [lampR[0] - 8, lampR[1] - 16],
        ],
        random,
        8,
        0.8,
      ),
      INK,
      3,
    ) +
    snowCap(
      [
        [14, top - 98],
        [76, top - 98],
        [76, top - 90],
        [14, top - 90],
      ],
      random,
    ) +
    snowCap(
      [
        [244, top - 98],
        [306, top - 98],
        [306, top - 90],
        [244, top - 90],
      ],
      random,
    ) +
    piece('lys-v', beam(48, top - 108, 11, 86, 62, PINK) + beam(48, top - 108, 9, 76, 36, SKY)) +
    piece(
      'lys-h',
      beam(272, top - 108, 11, 86, -62, CHEESE) + beam(272, top - 108, 9, 76, -36, PINK),
    )
  );
};

const tekWindow = (random, top) =>
  vinyl(125, top + 205, 66, CHEESE, random) +
  eqBars(top, 44, top + 282) +
  sparkle(48, top + 140, 6, CREAM, 1.8) +
  sparkle(200, top + 150, 5, CHEESE, 1.8);

const ropeRunner = top =>
  shape(
    poly([
      [240, top + 326],
      [280, top + 326],
      [298, top + 400],
      [222, top + 400],
    ]),
    RED,
    3,
  ) +
  line(
    `M240,${num(top + 346)}L280,${num(top + 346)}M236,${num(top + 372)}L284,${num(top + 372)}`,
    2,
    CHEESE,
    { opacity: '.9' },
  );

const stanchion = (x, top) =>
  line(`M${x},${num(top + 372)}L${x},${num(top + 398)}`, 4) +
  ring(x, top + 368, 5, CHEESE, 2.6) +
  line(`M${x},${num(top + 372)}L${x},${num(top + 398)}`, 2, CHEESE);

const bunSuit = (random, x, y, w) => smallBun(random, x, y, w);

const die = (random, x, y, size, turn = 0) => {
  const h = size / 2,
    pips = [
      [-0.5, -0.5],
      [0.5, 0.5],
      [0, 0],
      [-0.5, 0.5],
      [0.5, -0.5],
    ];
  return (
    `<g transform="rotate(${turn} ${num(x)} ${num(y)})">` +
    shape(box(x - h, y - h, x + h, y + h, random, 12, 0.8), CHEESE, 3) +
    soft(
      poly([
        [x - h + 3, y - h + 3],
        [x + h - 3, y - h + 3],
        [x + h - 3, y - h + 8],
        [x - h + 3, y - h + 8],
      ]),
      '#FFFFFF',
      { opacity: '.5' },
    ) +
    pips
      .map(
        ([px, py]) =>
          `<ellipse cx="${num(x + px * h * 1.15)}" cy="${num(y + py * h * 1.15)}" rx="${num(size * 0.09)}" ry="${num(size * 0.07)}" fill="#E89A1E" stroke="${INK}" stroke-width="1.6"/>`,
      )
      .join('') +
    '</g>'
  );
};

const playingCard = (random, x, y, w, h, turn, mark = true) =>
  `<g transform="rotate(${turn} ${num(x)} ${num(y)})">` +
  shape(box(x - w / 2, y - h / 2, x + w / 2, y + h / 2, random, 14, 0.8), CREAM, 3) +
  (mark ? bunSuit(random, x, y + h * 0.18, w * 0.62) : '') +
  sparkle(x - w / 2 + 8, y - h / 2 + 9, 4, ORANGE, 1.4) +
  sparkle(x + w / 2 - 8, y + h / 2 - 9, 4, ORANGE, 1.4) +
  '</g>';

const casinoWindow = (random, top) =>
  soft(box(40, top + 250, 210, top + 282, random, 30, 0.8), FELT, { opacity: '.9' }) +
  playingCard(random, 150, top + 214, 44, 64, 14) +
  playingCard(random, 176, top + 218, 44, 64, 28, false) +
  playingCard(random, 124, top + 218, 44, 64, -8, false) +
  die(random, 74, top + 232, 38, -10) +
  die(random, 100, top + 266, 24, 16) +
  [0, 1, 2]
    .map(i =>
      shape(box(172, top + 262 - i * 8, 204, top + 270 - i * 8, random, 10, 0.5), CHEESE, 2.2),
    )
    .join('');

const casinoBulbs = (random, top) => {
  const y2 = top + 150,
    cx = i => 18 + 212 / 14 + (i * 212) / 7;
  const along = [0, 1, 2, 3, 4, 5, 6]
    .map(
      i =>
        `<circle cx="${num(cx(i))}" cy="${num(y2 + 11)}" r="4.4" fill="var(--paere-${i % 2 ? 'b' : 'a'}, var(--lys, #FFF3D6))" stroke="${INK}" stroke-width="1.6"/>`,
    )
    .join('');
  const roofSign = [
    [66, top - 92],
    [96, top - 92],
    [126, top - 92],
    [156, top - 92],
    [186, top - 92],
    [216, top - 92],
    [246, top - 92],
    [254, top - 66],
    [254, top - 40],
    [66, top - 66],
    [66, top - 40],
    [96, top - 14],
    [126, top - 14],
    [156, top - 14],
    [186, top - 14],
    [216, top - 14],
    [246, top - 14],
  ]
    .map(
      ([x, y], i) =>
        `<circle cx="${x}" cy="${num(y)}" r="4.4" fill="var(--paere-${i % 2 ? 'b' : 'a'}, var(--lys, #FFF3D6))" stroke="${INK}" stroke-width="1.6"/>`,
    )
    .join('');
  return `<g class="paerer">${along}${roofSign}</g>`;
};

const casinoRoof = (random, top) =>
  shape(box(88, top - 40, 98, top + 4, random, 10, 0.6), WOOD, 3) +
  shape(box(222, top - 40, 232, top + 4, random, 10, 0.6), WOOD, 3) +
  shape(
    drawn(
      [
        [60, top - 98],
        [260, top - 98],
        [260, top - 8],
        [60, top - 8],
      ],
      random,
      24,
      1.2,
    ),
    FELT_DARK,
    3.6,
  ) +
  shape(
    drawn(
      [
        [72, top - 86],
        [248, top - 86],
        [248, top - 20],
        [72, top - 20],
      ],
      random,
      24,
      1,
    ),
    CREAM,
    3,
  ) +
  snowCap(
    [
      [56, top - 106],
      [264, top - 106],
      [264, top - 94],
      [56, top - 94],
    ],
    random,
  ) +
  die(random, 36, top - 22, 36, -12) +
  playingCard(random, 286, top - 34, 40, 58, 10) +
  snowCap(
    [
      [18, top - 44],
      [54, top - 44],
      [54, top - 36],
      [18, top - 36],
    ],
    random,
  );

const slotWindows = top => {
  const r = seeded(241),
    wy = top - 80,
    wh = 54,
    ww = 48;
  const frame = (x, content) =>
    shape(
      drawn(
        [
          [x, wy],
          [x + ww, wy],
          [x + ww, wy + wh],
          [x, wy + wh],
        ],
        r,
        6,
        0.7,
      ),
      `var(--glas, #DDEFF8)`,
      3.2,
    ) +
    line(`M${x + 5},${wy + 6}L${x + 5},${wy + 20}`, 2.4, '#FFFFFF', { opacity: '.85' }) +
    content;
  const cheeseWedge = x => {
    const cx = x + ww / 2;
    return (
      shape(
        drawn(
          [
            [cx - 19, wy + 42],
            [cx + 19, wy + 42],
            [cx + 19, wy + 14],
          ],
          r,
          5,
          0.6,
        ),
        CHEESE,
        3,
      ) +
      shape(
        drawn(
          [
            [cx - 19, wy + 42],
            [cx + 19, wy + 42],
            [cx + 19, wy + 34],
            [cx - 19, wy + 34],
          ],
          r,
          4,
          0.5,
        ),
        '#E89A1E',
        2.4,
      ) +
      dot(cx + 9, wy + 27, 3.2, '#E89A1E', { stroke: INK, 'stroke-width': '1.8' }) +
      dot(cx + 1, wy + 38, 2.4, '#C97A12')
    );
  };
  const xs = [82, 136, 190];
  const back = shape(
    drawn(
      [
        [78, wy - 4],
        [242, wy - 4],
        [242, wy + wh + 4],
        [78, wy + wh + 4],
      ],
      r,
      6,
      0.7,
    ),
    RED,
    3,
  );
  const face1 = bun(r, xs[0] + ww / 2, wy + wh - 6, 40, 'smile');
  const win1 = frame(xs[0], face1);
  const face2 = cheeseWedge(xs[1]);
  const win2 = frame(xs[1], face2);
  const face3 = bun(r, xs[2] + ww / 2, wy + wh - 6, 40, 'smile');
  const win3 = frame(xs[2], face3);
  const wedgeAt = (x, rand) => {
    const cx = x + ww / 2;
    return (
      shape(
        drawn(
          [
            [cx - 19, wy + 42],
            [cx + 19, wy + 42],
            [cx + 19, wy + 14],
          ],
          rand,
          5,
          0.6,
        ),
        CHEESE,
        3,
      ) +
      shape(
        drawn(
          [
            [cx - 19, wy + 42],
            [cx + 19, wy + 42],
            [cx + 19, wy + 34],
            [cx - 19, wy + 34],
          ],
          rand,
          4,
          0.5,
        ),
        '#E89A1E',
        2.4,
      ) +
      dot(cx + 9, wy + 27, 3.2, '#E89A1E', { stroke: INK, 'stroke-width': '1.8' }) +
      dot(cx + 1, wy + 38, 2.4, '#C97A12')
    );
  };
  const kinds = ['ost', 'stjerne', 'grin', 'ost', 'kig', 'stjerne', 'ost', 'grin'];
  const strip = (i, x, last) => {
    const rand = seeded(2411 + i * 7),
      x0 = x + 2.5,
      y0 = wy + 2.5,
      cx = x + ww / 2;
    const faceOf = kind =>
      kind === 'ost'
        ? wedgeAt(x, rand)
        : kind === 'stjerne'
          ? sparkle(cx, wy + 28, 15, CHEESE, 2.6)
          : bun(rand, cx, wy + wh - 6, 40, kind === 'grin' ? 'grin' : 'look');
    const cells = [...kinds.slice(i * 3), ...kinds.slice(0, i * 3)].map(faceOf).concat(last);
    return cells
      .map(
        (face, k) =>
          `<g transform="translate(${num(-x0)} ${num(-y0 + 49 * (8 - k))})"><rect x="${num(x0)}" y="${num(y0)}" width="43" height="49" fill="var(--glas, #DDEFF8)"/>${line(`M${x + 5},${wy + 6}L${x + 5},${wy + 20}`, 2.4, '#FFFFFF', { opacity: '.85' })}${face}</g>`,
      )
      .join('');
  };
  return (
    back +
    win1 +
    win2 +
    win3 +
    piece('rulle-1', strip(0, xs[0], face1), { w: 43, h: 441 }) +
    piece('rulle-2', strip(1, xs[1], face2), { w: 43, h: 441 }) +
    piece('rulle-3', strip(2, xs[2], face3), { w: 43, h: 441 })
  );
};

const redAwning = (random, top) => awning(random, top, RED, CREAM);

const kasinoPilasters = (random, top) =>
  shape(box(14, top + 16, 30, top + 400, random, 34, 1), `var(--mur-to, ${CHEESE})`, 3) +
  shape(box(290, top + 16, 306, top + 400, random, 34, 1), `var(--mur-to, ${CHEESE})`, 3);

const tekWalls = (random, top) =>
  wall(random, top, PLUM) +
  soft(box(12, top + 290, 308, top + 400, random, 40, 0.6), INK, { opacity: '.12' });

const extraHouses = [
  { ...townHouse('tek'), id2: 'h-tek' },
  { ...townHouse('kasino'), id2: 'h-kasino' },
];

const shoe = (random, x, y) =>
  shape(
    drawn(
      [
        [x - 11, y - 2],
        [x + 13, y - 2],
        [x + 15, y + 11],
        [x - 13, y + 11],
      ],
      random,
      6,
      0.8,
    ),
    ORANGE,
    2.8,
  );

const standingLegs = (random, y) =>
  line(`M46,${y}L46,${y + 28}`, 6) +
  line(`M74,${y}L74,${y + 28}`, 6) +
  shoe(random, 46, y + 28) +
  shoe(random, 74, y + 28);

const arm = (d, color = CRUST) => line(d, 8.4) + line(d, 4.6, color);

const taellerFigure = () => {
  const r = seeded(151);
  const bunY = 118,
    s = 0.78;
  const cap =
    shape(`M33,70Q33,36 60,36Q87,36 87,70Z`, SKY, 3.2) +
    line('M60,37L60,68M46,42Q50,56 48,68M74,42Q70,56 72,68', 2, INK, { opacity: '.3' }) +
    shape(
      drawn(
        [
          [34, 66],
          [64, 60],
          [106, 66],
          [108, 76],
          [66, 74],
          [36, 74],
        ],
        r,
        8,
        0.8,
      ),
      '#5BA8D8',
      3,
    ) +
    dot(60, 36, 3.6, CHEESE, { stroke: INK, 'stroke-width': '1.8' });
  const pencil =
    arm('M26,104Q14,98 12,86') +
    dot(11, 84, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' }) +
    `<g transform="rotate(-8 11 80)">${shape(
      poly([
        [8, 82],
        [14, 82],
        [14, 52],
        [8, 52],
      ]),
      CHEESE,
      2.4,
    )}${shape(
      poly([
        [8, 52],
        [14, 52],
        [11, 44],
      ]),
      CRUST,
      2,
    )}${shape(
      poly([
        [8, 82],
        [14, 82],
        [14, 86],
        [8, 86],
      ]),
      PINK,
      2,
    )}</g>`;
  const board =
    `<g transform="rotate(7 100 108)">` +
    shape(
      drawn(
        [
          [80, 82],
          [118, 82],
          [118, 134],
          [80, 134],
        ],
        r,
        14,
        0.8,
      ),
      WOOD,
      3,
    ) +
    shape(
      drawn(
        [
          [84, 90],
          [114, 90],
          [114, 130],
          [84, 130],
        ],
        r,
        12,
        0.6,
      ),
      CREAM,
      2.2,
    ) +
    line('M88,98L88,110M92,98L92,110M96,98L96,110M100,98L100,110M86,106L102,102', 2.2) +
    line('M88,118L88,126M92,118L92,126M96,118L96,126', 2.2) +
    shape(
      poly([
        [93, 78],
        [105, 78],
        [105, 88],
        [93, 88],
      ]),
      INK,
      2,
    ) +
    dot(99, 83, 2, CHEESE) +
    '</g>' +
    arm('M96,112Q92,118 90,120') +
    dot(90, 121, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' });
  return standingLegs(r, bunY - 2) + bun(r, 60, bunY, 78, 'look') + cap + pencil + board;
};

const heroldFigure = () => {
  const r = seeded(157);
  const bunY = 118;
  const hat =
    shape(
      drawn(
        [
          [24, 70],
          [60, 62],
          [98, 70],
          [96, 78],
          [60, 74],
          [26, 78],
        ],
        r,
        8,
        0.8,
      ),
      PLUM,
      3,
    ) +
    shape(`M36,68Q38,34 62,34Q86,34 86,68Z`, PLUM, 3.2) +
    line('M38,60L84,60', 5, CHEESE) +
    line(
      curve(
        [
          [84, 44],
          [102, 18],
          [112, 6],
          [116, 18],
          [108, 40],
          [94, 54],
        ],
        false,
      ),
      5,
      INK,
    ) +
    shape(
      poly([
        [88, 46],
        [104, 22],
        [110, 8],
        [114, 18],
        [108, 38],
        [96, 52],
      ]),
      PINK,
      2.6,
    ) +
    line('M96,40L108,28M92,46L106,36M100,32L110,22', 1.8, INK, { opacity: '.5' });
  const hornParts =
    line('M12,86L12,62', 7, INK) +
    line('M12,86L12,62', 3.6, CHEESE) +
    shape(
      poly([
        [12, 68],
        [-1, 36],
        [25, 36],
      ]),
      CHEESE,
      3,
    ) +
    line('M-1,36L25,36', 3.4) +
    ring(12, 76, 4.2, CHEESE, 2.4) +
    soft(
      poly([
        [9, 58],
        [6, 44],
        [11, 44],
      ]),
      '#FFFFFF',
      { opacity: '.55' },
    );
  const trumpet =
    arm('M24,104Q17,100 17,88') + dot(17, 86, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' });
  const horn = `<g transform="translate(5 0)">${hornParts}</g>`;
  const wave =
    arm('M96,104Q108,96 110,84') + dot(110, 82, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' });
  return standingLegs(r, bunY - 2) + bun(r, 60, bunY, 78, 'grin') + hat + wave + trumpet + horn;
};

const barrierParts = () => {
  const r = seeded(163);
  const diag = (x1, y1, x2, y2, n, a, b) =>
    Array.from({ length: n }, (_, i) => {
      const w = (x2 - x1) / n,
        sx = x1 + i * w;
      return soft(
        `M${num(sx)},${num(y1)}L${num(sx + w)},${num(y1)}L${num(sx + w + 8)},${num(y2)}L${num(sx + 8)},${num(y2)}Z`,
        i % 2 ? b : a,
      );
    }).join('');
  const bands = (x1, y1, x2, y2, n, a, b) =>
    Array.from({ length: n }, (_, i) => {
      const h = (y2 - y1) / n;
      return soft(
        `M${x1},${num(y1 + i * h)}L${x2},${num(y1 + i * h)}L${x2},${num(y1 + (i + 1) * h)}L${x1},${num(y1 + (i + 1) * h)}Z`,
        i % 2 ? b : a,
      );
    }).join('');
  const armShape = drawn(
    [
      [26, 36],
      [230, 36],
      [230, 62],
      [26, 62],
    ],
    r,
    24,
    1.2,
  );
  const arm =
    shape(armShape, CREAM, 3.6) +
    diag(34, 37, 226, 61, 9, ORANGE, CREAM) +
    shape(armShape, 'none', 3.6) +
    ring(226, 49, 6, RED, 2.6) +
    snowCap(
      [
        [30, 31],
        [226, 31],
        [226, 39],
        [30, 39],
      ],
      r,
    ) +
    ring(26, 49, 7, SLATE, 3) +
    dot(26, 49, 2.4, CREAM);
  const postShape = drawn(
    [
      [8, 16],
      [42, 16],
      [42, 154],
      [8, 154],
    ],
    r,
    28,
    1.2,
  );
  const post =
    shape(
      drawn(
        [
          [206, 62],
          [234, 62],
          [234, 154],
          [206, 154],
        ],
        r,
        24,
        1,
      ),
      CREAM,
      3.4,
    ) +
    shape(box(210, 62, 230, 70, r, 12, 0.6), ORANGE, 2.6) +
    snowCap(
      [
        [208, 56],
        [232, 56],
        [232, 64],
        [208, 64],
      ],
      r,
    ) +
    shape(postShape, CREAM, 3.6) +
    bands(9, 20, 41, 146, 8, ORANGE, CREAM) +
    shape(postShape, 'none', 3.6) +
    shape(box(2, 148, 48, 160, r, 20, 1), SLATE, 3) +
    shape(box(202, 148, 238, 160, r, 20, 1), SLATE, 3) +
    ring(25, 10, 9, CHEESE, 3);
  return { post, arm };
};

const cheeseSlice = () => {
  const r = seeded(167);
  return (
    shape(
      drawn(
        [
          [4, 40],
          [44, 40],
          [44, 10],
        ],
        r,
        12,
        0.8,
      ),
      CHEESE,
      3.2,
    ) +
    shape(
      drawn(
        [
          [4, 40],
          [44, 40],
          [44, 33],
          [4, 33],
        ],
        r,
        12,
        0.6,
      ),
      '#E89A1E',
      2.6,
    ) +
    `<ellipse cx="32" cy="29" rx="4.4" ry="3.6" fill="#E89A1E" stroke="${INK}" stroke-width="1.8"/>` +
    `<ellipse cx="22" cy="31" rx="3" ry="2.4" fill="#E89A1E" stroke="${INK}" stroke-width="1.6"/>` +
    `<ellipse cx="38" cy="19" rx="2.6" ry="2.2" fill="#E89A1E" stroke="${INK}" stroke-width="1.6"/>` +
    line('M36,16L12,36', 2.6, '#FFFFFF', { opacity: '.55' })
  );
};

const resized = (art, x, y, scale, weight) =>
  `<g transform="translate(${num(x)} ${num(y)}) scale(${scale})">${art.replace(/stroke-width="([\d.]+)"/g, (_, width) => `stroke-width="${num((width * weight) / scale)}"`)}</g>`;

const kioskShelves = () =>
  [
    [hatFest, 47, 271, 0.6],
    [hatBager, 87, 271, 0.46],
    [hatNisse, 122, 271, 0.41],
    [hatViking, 48, 335, 0.36],
    [hatOst, 88, 335, 0.45],
    [hatKrone, 127, 335, 0.45],
  ]
    .map(([hat, x, shelf, scale]) =>
      resized(hat(), x - 70 * scale, shelf - 39 * scale, scale, 0.62),
    )
    .join('') + line('M28,272L146,272M28,336L146,336', 4.4, WOOD);

const hatter = random => {
  const tape = 'M176,286Q195,298 214,286';
  return (
    bun(random, 195, 304, 52, 'smile') +
    line(tape, 7) +
    line(tape, 4, '#FFE08A') +
    line('M181,290L180,302M209,290L210,302', 7) +
    line('M181,290L180,302M209,290L210,302', 4, '#FFE08A') +
    line('M188,291.4L187,294M195,292L195,295M202,291.4L203,294', 1.4) +
    piece(
      'hat',
      shape(box(183, 249, 207, 269, random, 10, 0.8), PLUM, 2.8) +
        line('M184.6,264L205.4,264', 4, ORANGE) +
        shape(box(176, 267, 214, 273, random, 10, 0.6), PLUM, 2.8),
    )
  );
};

const hatBoxes = random =>
  [
    [164, 384, 228, 420, CHEESE, ORANGE],
    [173, 352, 219, 384, SKY, CREAM],
  ]
    .map(
      ([x1, y1, x2, y2, side, band]) =>
        shape(box(x1 + 3, y1 + 8, x2 - 3, y2, random, 16, 0.8), side, 2.8) +
        shape(
          poly([
            [195 - 5, y1 + 8],
            [195 + 5, y1 + 8],
            [195 + 5, y2],
            [195 - 5, y2],
          ]),
          band,
          2,
        ) +
        shape(box(x1, y1, x2, y1 + 10, random, 16, 0.8), side, 2.8),
    )
    .join('') +
  shape('M195,352Q181,340 184,350Q186,356 195,352Q204,356 206,350Q209,340 195,352Z', CREAM, 2.2);

const kioskHatch = random =>
  shape(box(160, 214, 230, 302, random, 20, 1.2), 'var(--entre, #2A1C14)', 3.4) +
  soft('M166,220L224,220L224,302L166,302Z', 'var(--entre-lys, #4A3324)', { opacity: '.8' }) +
  hatter(seeded(977)) +
  shape(box(154, 301, 236, 314, random, 20, 0.8), WOOD, 3) +
  shape('M150,232L154,206L234,206L238,232Z', RED, 3) +
  stripes(154, 206, 234, 232, 4, RED, CREAM) +
  line('M150,232L154,206L234,206L238,232Z', 3.2) +
  Array.from(
    { length: 4 },
    (_, i) =>
      `<path d="M${num(150 + i * 22)},232A11,8 0 0 0 ${num(172 + i * 22)},232Z" fill="${i % 2 ? CREAM : RED}" stroke="${INK}" stroke-width="2.6"/>`,
  ).join('') +
  hatBoxes(random);

const kiosk = () => {
  const r = seeded(173);
  return (
    spire(r, 120, 128, 116, 58, FELT, false) +
    piece('hjelm', resized(hatViking(), -2.5, 13, 1.75, 1.15), { up: 60 }) +
    shape(box(10, 124, 230, 148, r, 30, 1.2), `var(--mur-to, ${FELT_DARK})`, 3.4) +
    shape(box(14, 148, 226, 420, r, 40, 1.6), `var(--mur, ${PINK})`, 3.6) +
    shade(14, 148, 40, 420, r, 0.1) +
    line(
      'M162,324h14M204,332h16M160,342h10M17,182h7M17,252h7M17,332h7M152,264h6M218,190h6',
      2.2,
      '#A63D75',
      { opacity: '.45' },
    ) +
    shape(box(24, 156, 216, 200, r, 30, 1), PAPER, 3.2) +
    shape(box(24, 206, 150, 350, r, 30, 1), 'var(--glas, #DDEFF8)', 3.4) +
    kioskShelves() +
    line('M34,214L34,240', 3, '#FFFFFF', { opacity: '.6' }) +
    shape(box(18, 350, 156, 362, r, 20, 0.8), `var(--karm, #F3E2C6)`, 3) +
    shape(box(24, 368, 150, 412, r, 30, 1), CREAM, 3) +
    line('M160,214H230V302H160Z', 12, 'var(--luge-skaer, transparent)', { opacity: '.45' }) +
    kioskHatch(r) +
    snowCap(
      [
        [4, 118],
        [236, 118],
        [236, 126],
        [4, 126],
      ],
      r,
    ) +
    bulbs(
      [
        [24, 152],
        [58, 160],
        [92, 152],
        [126, 160],
        [160, 152],
        [194, 160],
        [216, 152],
      ],
      ['gul', 'roed', 'blaa', 'lyseroed'],
      r,
    )
  );
};

const KAL_A = fallback => `var(--kal-a, ${fallback})`;

const pennantFlag = () =>
  line('M0,3L24,3', 2.2) +
  shape(
    poly([
      [2, 3],
      [22, 3],
      [12, 30],
    ]),
    KAL_A(ORANGE),
    2.4,
  ) +
  line('M8,8L16,8', 1.8, '#FFFFFF', { opacity: '.7' });

const partyHat = () => {
  const r = seeded(211);
  return (
    line('M5,38Q15,44 25,38', 1.6, INK, { opacity: '.5' }) +
    shape(
      drawn(
        [
          [3, 37],
          [27, 37],
          [15, 5],
        ],
        r,
        8,
        0.8,
      ),
      PINK,
      2.8,
    ) +
    line('M7,29L23,29M10,21L20,21M12,14L18,14', 2.4, CHEESE) +
    dot(15, 5, 4, CHEESE, { stroke: INK, 'stroke-width': '2' })
  );
};

const burstA = () => {
  const rays = Array.from({ length: 14 }, (_, i) => {
    const t = (Math.PI * 2 * i) / 14,
      a = i % 2 ? 40 : 52,
      b = i % 2 ? 58 : 76;
    return `M${num(80 + a * Math.cos(t))},${num(80 + a * Math.sin(t))}L${num(80 + b * Math.cos(t))},${num(80 + b * Math.sin(t))}`;
  }).join('');
  const tips = Array.from({ length: 14 }, (_, i) => {
    const t = (Math.PI * 2 * i) / 14,
      b = i % 2 ? 66 : 80;
    return dot(80 + b * Math.cos(t), 80 + b * Math.sin(t), 3.2, i % 2 ? '#FFFFFF' : KAL_A(CHEESE));
  }).join('');
  return line(rays, 4.4, KAL_A(CHEESE)) + tips + dot(80, 80, 5, '#FFFFFF');
};

const burstB = () => {
  const ring = (n, r, size, color, turn = 0) =>
    Array.from({ length: n }, (_, i) => {
      const t = turn + (Math.PI * 2 * i) / n;
      return dot(80 + r * Math.cos(t), 80 + r * Math.sin(t), size, color);
    }).join('');
  const arms = Array.from({ length: 8 }, (_, i) => {
    const t = (Math.PI * 2 * i) / 8;
    return `M${num(80 + 18 * Math.cos(t))},${num(80 + 18 * Math.sin(t))}Q${num(80 + 40 * Math.cos(t + 0.4))},${num(80 + 40 * Math.sin(t + 0.4))} ${num(80 + 62 * Math.cos(t + 0.2))},${num(80 + 62 * Math.sin(t + 0.2))}`;
  }).join('');
  return (
    line(arms, 3.4, KAL_A(PINK)) +
    ring(16, 74, 3.4, KAL_A(PINK)) +
    ring(8, 48, 3, '#FFFFFF', 0.2) +
    sparkle(80, 80, 9, '#FFFFFF', 0)
  );
};

const catBarrel = () => {
  const r = seeded(223);
  const barrel = drawn(
    [
      [22, 50],
      [98, 50],
      [108, 92],
      [98, 140],
      [22, 140],
      [12, 92],
    ],
    r,
    14,
    1.4,
  );
  const planks = [34, 46, 60, 74, 86].map(x => `M${x},52L${x < 60 ? x - 3 : x + 3},138`).join('');
  return (
    line('M60,2L36,52M60,2L84,52', 3.4) +
    dot(60, 4, 4, CHEESE, { stroke: INK, 'stroke-width': '2.2' }) +
    shape(barrel, WOOD, 3.6) +
    line(planks, 2, INK, { opacity: '.32' }) +
    shape(
      drawn(
        [
          [14, 66],
          [106, 66],
          [108, 78],
          [12, 78],
        ],
        r,
        20,
        0.8,
      ),
      SLATE,
      2.8,
    ) +
    shape(
      drawn(
        [
          [12, 114],
          [108, 114],
          [106, 126],
          [14, 126],
        ],
        r,
        20,
        0.8,
      ),
      SLATE,
      2.8,
    ) +
    shape(
      drawn(
        [
          [28, 94],
          [32, 82],
          [40, 90],
          [60, 86],
          [80, 90],
          [88, 82],
          [92, 94],
          [92, 108],
          [60, 114],
          [28, 108],
        ],
        r,
        8,
        0.8,
      ),
      CHEESE,
      2.8,
    ) +
    shape(
      poly([
        [30, 92],
        [33, 85],
        [38, 90],
      ]),
      PINK,
      1.6,
    ) +
    shape(
      poly([
        [90, 92],
        [87, 85],
        [82, 90],
      ]),
      PINK,
      1.6,
    ) +
    `<ellipse cx="46" cy="98" rx="3" ry="4" fill="${INK}"/><ellipse cx="74" cy="98" rx="3" ry="4" fill="${INK}"/>` +
    shape(
      poly([
        [57, 104],
        [63, 104],
        [60, 108],
      ]),
      PINK,
      1.4,
    ) +
    line('M60,108L60,111M54,112Q60,115 60,111Q60,115 66,112', 1.6) +
    line('M34,104L48,106M34,110L48,108M86,104L72,106M86,110L72,108', 1.4, INK, { opacity: '.6' }) +
    sparkle(104, 62, 5, CREAM, 1.4)
  );
};

const lentenBun = () => {
  const r = seeded(227);
  return (
    line('M20,2Q14,6 20,9Q26,6 20,2', 1.8) +
    shape(
      drawn(
        [
          [4, 30],
          [36, 30],
          [38, 20],
          [2, 20],
        ],
        r,
        8,
        0.8,
      ),
      CRUST,
      2.6,
    ) +
    shape(
      drawn(
        [
          [3, 20],
          [37, 20],
          [36, 15],
          [4, 15],
        ],
        r,
        8,
        0.6,
      ),
      CREAM,
      2.2,
    ) +
    shape(curve(wobble(oval(20, 12, 18, 10, 14), r, 1)), '#F0AE55', 2.6) +
    shape(
      drawn(
        [
          [7, 9],
          [18, 4],
          [32, 8],
          [34, 12],
          [26, 14],
          [18, 11],
          [10, 15],
          [6, 13],
        ],
        r,
        6,
        0.6,
      ),
      PINK,
      1.8,
    ) +
    dot(15, 8, 1.3, CREAM) +
    dot(24, 9, 1.3, SKY) +
    dot(29, 11, 1.3, CHEESE) +
    dot(11, 12, 1.3, CHEESE)
  );
};

const lentenTwigs = () => {
  const r = seeded(229);
  const twigs = [-20, -10, 0, 10, 20]
    .map(k => `M35,122Q${35 + k * 0.7},${80} ${35 + k * 1.6},${30 + Math.abs(k) * 0.5}`)
    .join('');
  const feathers = [
    [14, 48, PINK],
    [56, 42, CHEESE],
    [24, 28, SKY],
    [48, 24, ORANGE],
    [36, 20, PINK],
  ]
    .map(([x, y, c]) =>
      shape(
        drawn(
          [
            [x, y],
            [x - 5, y - 7],
            [x, y - 20],
            [x + 5, y - 7],
          ],
          r,
          6,
          0.6,
        ),
        c,
        2,
      ),
    )
    .join('');
  return (
    line(twigs, 5, INK) +
    line(twigs, 2.4, WOOD) +
    feathers +
    shape(
      drawn(
        [
          [24, 96],
          [46, 96],
          [44, 112],
          [26, 112],
        ],
        r,
        8,
        0.6,
      ),
      PINK,
      2.4,
    ) +
    shape(
      drawn(
        [
          [18, 118],
          [52, 118],
          [48, 148],
          [22, 148],
        ],
        r,
        10,
        0.8,
      ),
      TILE,
      3,
    ) +
    line('M20,126L50,126', 2, INK, { opacity: '.4' })
  );
};

const daffodil = (closed = false) => {
  const r = seeded(233);
  const bloom = (x, y, k) =>
    closed
      ? shape(
          drawn(
            [
              [x - 5, y + 8],
              [x - 6, y - 4],
              [x, y - 14],
              [x + 6, y - 4],
              [x + 5, y + 8],
            ],
            r,
            6,
            0.6,
          ),
          '#F0C85A',
          2.2,
        )
      : `<g transform="rotate(${k} ${x} ${y})">` +
        [0, 1, 2, 3, 4, 5]
          .map(i => {
            const t = (Math.PI * 2 * i) / 6;
            return shape(
              curve(oval(x + 6.5 * Math.cos(t), y + 6.5 * Math.sin(t), 4.6, 3.2, 8)),
              '#FFD84A',
              1.6,
            );
          })
          .join('') +
        ring(x, y, 4, ORANGE, 1.8) +
        '</g>';
  return (
    line('M14,60L10,24M25,62L26,18M36,60L42,28', 3.4, INK) +
    line('M14,60L10,24M25,62L26,18M36,60L42,28', 1.6, LEAF) +
    shape(
      poly([
        [16, 60],
        [4, 34],
        [12, 52],
      ]),
      LEAF,
      2,
    ) +
    shape(
      poly([
        [34, 60],
        [46, 38],
        [38, 54],
      ]),
      LEAF,
      2,
    ) +
    bloom(11, 24, -12) +
    bloom(26, 17, 0) +
    bloom(40, 27, 14) +
    shape(
      drawn(
        [
          [10, 62],
          [40, 62],
          [36, 86],
          [14, 86],
        ],
        r,
        8,
        0.8,
      ),
      TILE,
      3,
    ) +
    shape(
      drawn(
        [
          [8, 58],
          [42, 58],
          [42, 66],
          [8, 66],
        ],
        r,
        8,
        0.8,
      ),
      '#E5875A',
      2.8,
    )
  );
};

const easterEgg = () => {
  const r = seeded(239);
  return (
    shape(curve(wobble(oval(14, 19, 11, 15, 16), r, 0.8)), KAL_A(PINK), 2.6) +
    line('M3.5,16Q14,22 24.5,16M4,24Q14,30 24,24', 2.4, '#FFFFFF', { opacity: '.9' }) +
    dot(10, 12, 1.8, CHEESE) +
    dot(18, 11, 1.8, SKY)
  );
};

const bonfire = () => {
  const r = seeded(241);
  const log = (x1, y1, x2, y2) =>
    line(`M${x1},${y1}L${x2},${y2}`, 12, INK) +
    line(`M${x1},${y1}L${x2},${y2}`, 7.4, WOOD) +
    line(`M${x1},${y1 - 1}L${x2},${y2 - 1}`, 1.6, '#C99A6A', { opacity: '.7' });
  return (
    log(24, 140, 120, 84) +
    log(146, 140, 48, 84) +
    log(36, 128, 134, 128) +
    log(52, 112, 112, 112) +
    log(60, 98, 108, 62) +
    log(106, 98, 62, 62) +
    shape(
      drawn(
        [
          [66, 66],
          [102, 66],
          [98, 38],
          [70, 38],
        ],
        r,
        10,
        0.8,
      ),
      '#2B2342',
      2.8,
    ) +
    line('M70,62L98,62', 2, PLUM, { opacity: '.7' }) +
    ring(84, 30, 8, LEAF, 2.4) +
    line('M80,32Q84,35 88,32', 1.6) +
    dot(81, 29, 1.2, INK) +
    dot(87, 29, 1.2, INK) +
    shape(
      drawn(
        [
          [68, 24],
          [100, 24],
          [96, 20],
          [72, 20],
        ],
        r,
        8,
        0.6,
      ),
      PLUM,
      2.6,
    ) +
    shape(
      drawn(
        [
          [75, 21],
          [93, 21],
          [86, 4],
          [82, -8],
          [80, 4],
        ].map(([x, y]) => [x, y + 8]),
        r,
        8,
        0.6,
      ),
      PLUM,
      2.6,
    ) +
    line('M77,24L91,24', 2.6, CHEESE) +
    line('M96,48L132,28', 4.4, INK) +
    line('M96,48L132,28', 2, WOOD) +
    shape(
      drawn(
        [
          [130, 22],
          [146, 18],
          [142, 30],
          [128, 34],
        ],
        r,
        6,
        0.8,
      ),
      '#E0AA72',
      2.2,
    )
  );
};

const bonfireFlames = () => {
  const r = seeded(243);
  const flame = (x, w, h, color) =>
    shape(
      drawn(
        [
          [x - w, 134],
          [x - w * 0.8, 134 - h * 0.5],
          [x - w * 0.3, 134 - h * 0.62],
          [x, 134 - h],
          [x + w * 0.3, 134 - h * 0.6],
          [x + w * 0.8, 134 - h * 0.5],
          [x + w, 134],
        ],
        r,
        10,
        1,
      ),
      color,
      2.4,
    );
  return (
    flame(84, 50, 128, RED) +
    flame(58, 26, 84, ORANGE) +
    flame(112, 24, 78, ORANGE) +
    flame(84, 30, 92, CHEESE) +
    flame(84, 14, 52, '#FFF1B8')
  );
};

const spark = () => dot(5, 5, 3.6, CHEESE) + dot(5, 5, 1.6, '#FFFFFF');

const blob = (cx, cy, rx, ry, bumps, random, amount = 1.6) =>
  curve(
    wobble(
      Array.from({ length: 30 }, (_, i) => {
        const t = (Math.PI * 2 * i) / 30,
          k = 1 + 0.08 * Math.sin(t * bumps);
        return [cx + rx * k * Math.cos(t), cy + ry * k * Math.sin(t)];
      }),
      random,
      amount,
    ),
  );

const crown = (random, cx, cy, rx, ry, color, light) =>
  shape(blob(cx, cy, rx, ry, 7, random), color, 3.6) +
  soft(blob(cx - rx * 0.3, cy - ry * 0.32, rx * 0.42, ry * 0.32, 5, random, 1), light, {
    opacity: '.55',
  }) +
  line(
    `M${num(cx - rx * 0.5)},${num(cy + ry * 0.1)}q6,-6 12,0M${num(cx + rx * 0.2)},${num(cy - ry * 0.3)}q6,-6 12,0M${num(cx + rx * 0.35)},${num(cy + ry * 0.35)}q6,-6 12,0`,
    2.2,
    INK,
    { opacity: '.3' },
  );

const trunk = (random, x, top, bottom, w) =>
  shape(box(x - w / 2, top, x + w / 2, bottom, random, 18, 1), WOOD, 3.4) +
  line(`M${num(x - w * 0.15)},${num(top + 14)}L${num(x - w * 0.1)},${num(bottom - 12)}`, 1.8, INK, {
    opacity: '.3',
  });

const tulip = (x, y, color) =>
  line(`M${x},${y}L${x},${y - 18}`, 2.4, '#3F7A4C') +
  shape(
    `M${x - 6},${y - 26}Q${x - 6},${y - 15} ${x},${y - 15}Q${x + 6},${y - 15} ${x + 6},${y - 26}L${x + 3},${y - 22}L${x},${y - 27}L${x - 3},${y - 22}Z`,
    color,
    1.8,
  );

const holgerFigure = () => {
  const r = seeded(167);
  const shoeAt = (x, y) =>
    shape(
      drawn(
        [
          [x - 11, y - 2],
          [x + 12, y - 2],
          [x + 14, y + 10],
          [x - 12, y + 10],
        ],
        r,
        6,
        0.8,
      ),
      BARK,
      2.8,
    );
  const brow = flip => {
    const X = x => (flip ? 120 - x : x);
    return shape(
      `M${X(41)},73Q${X(44)},66 ${X(50)},69Q${X(54)},65 ${X(58)},70Q${X(53)},73 ${X(48)},72Q${X(44)},75 ${X(41)},73Z`,
      CREAM,
      1.8,
    );
  };
  const lens = x =>
    `<circle cx="${x}" cy="82" r="8" fill="#FFFFFF" opacity=".25"/>` + ring(x, 82, 8, 'none', 2.2);
  return (
    line('M47,112L45,140', 6.4) +
    line('M73,112L75,140', 6.4) +
    shoeAt(44, 142) +
    shoeAt(76, 142) +
    line('M14,104L9,152', 5.4) +
    line('M14,104L9,152', 2.6, WOOD) +
    line('M14,105Q13,95 20,96Q25,97 24,104', 5.4) +
    line('M14,105Q13,95 20,96Q25,97 24,104', 2.6, WOOD) +
    bun(r, 60, 118, 78, 'smile') +
    lens(49) +
    lens(71) +
    line('M57,81Q60,79 63,81', 2) +
    brow(false) +
    brow(true) +
    shape(
      'M60,88Q54,84 48,87Q42,90 39,96Q46,94 50,96Q55,97 60,92Q65,97 70,96Q74,94 81,96Q78,90 72,87Q66,84 60,88Z',
      CREAM,
      2,
    ) +
    shape('M27,68Q25,46 60,42Q93,41 96,62Q90,67 62,66Q42,66 27,68Z', '#8C7B6B', 3) +
    line('M40,62L50,48M54,62L64,46M68,62L78,47M82,63L89,52', 2, INK, { opacity: '.25' }) +
    shape('M22,71Q34,61 64,63L63,68Q44,68 25,76Z', '#7A6A5B', 2.8) +
    dot(60, 43, 3.2, '#6B5B4B', { stroke: INK, 'stroke-width': '1.8' }) +
    arm('M24,104Q17,106 15,111') +
    dot(15, 111, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' }) +
    arm('M96,104Q106,103 108,108') +
    shape(
      drawn(
        [
          [101, 108],
          [117, 108],
          [119, 128],
          [99, 128],
        ],
        r,
        6,
        0.6,
      ),
      PAPER,
      2.4,
    ) +
    line('M101,112L117,112', 1.6, INK, { opacity: '.35' }) +
    dot(108, 109, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' })
  );
};

const luluFigure = () => {
  const r = seeded(173);
  const heel = x =>
    shape(
      drawn(
        [
          [x - 9, 139],
          [x + 10, 139],
          [x + 11, 149],
          [x - 10, 149],
        ],
        r,
        6,
        0.6,
      ),
      PINK,
      2.6,
    ) + line(`M${x + 7},149L${x + 7.5},153`, 4);
  const cup = corners => shape(drawn(corners, r, 6, 0.6), PLUM, 2.6);
  const band = 'M24,97Q21,55 60,55Q99,55 96,97';
  return (
    line('M51,112L49,140', 6.2) +
    line('M69,112L71,140', 6.2) +
    heel(48) +
    heel(72) +
    arm('M25,104Q14,108 21,115') +
    dot(21, 115, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' }) +
    arm('M95,103Q106,99 107,90') +
    ring(110, 79, 12.5, INK, 2) +
    `<circle cx="110" cy="79" r="8.4" fill="none" stroke="#5A4A42" stroke-width="1.2"/>` +
    ring(110, 79, 4.4, ORANGE, 1.6) +
    dot(110, 79, 1.3, CREAM) +
    dot(107, 90, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' }) +
    bun(r, 60, 118, 76, 'smile') +
    line('M47,80.5L43.5,77.5', 1.8) +
    line('M49.5,79.4L48.5,75.6', 1.8) +
    line('M73,80.5L76.5,77.5', 1.8) +
    line('M70.5,79.4L71.5,75.6', 1.8) +
    shape('M54.2,89Q60,95.6 65.8,89Q60,91.6 54.2,89Z', '#E8467C', 1.6) +
    line(band, 6.4) +
    line(band, 3, LILAC) +
    cup([
      [13, 88],
      [27, 86],
      [29, 107],
      [15, 109],
    ]) +
    cup([
      [93, 86],
      [107, 88],
      [105, 109],
      [91, 107],
    ]) +
    line('M18,92L19,102', 1.6, CREAM, { opacity: '.5' }) +
    shape('M38,60L27,52L28,68Z', PINK, 2.2) +
    shape('M38,60L49,52L48,68Z', PINK, 2.2) +
    ring(38, 60, 3.6, PINK, 2)
  );
};

const vogterFigure = () => {
  const r = seeded(181);
  const boot = x =>
    shape(
      drawn(
        [
          [x - 11, 147],
          [x + 12, 147],
          [x + 13, 156],
          [x - 11, 156],
        ],
        r,
        6,
        0.8,
      ),
      BARK,
      2.8,
    );
  const hood = 'M23,104Q18,52 60,50Q102,52 97,104';
  return (
    shape(
      drawn(
        [
          [60, 38],
          [84, 46],
          [98, 70],
          [104, 104],
          [110, 150],
          [60, 154],
          [10, 150],
          [16, 104],
          [22, 70],
          [36, 46],
        ],
        r,
        14,
        1,
      ),
      PLUM,
      3,
    ) +
    line('M40,120L36,148M80,120L84,148', 2, INK, { opacity: '.3' }) +
    boot(46) +
    boot(74) +
    dot(104, 46, 16, '#FFC25A', { opacity: '.3' }) +
    line('M104,156L104,58', 6.4) +
    line('M104,156L104,58', 3, WOOD) +
    line('M104,58L104,53', 2.4) +
    shape(
      drawn(
        [
          [97, 38],
          [111, 38],
          [113, 54],
          [95, 54],
        ],
        r,
        6,
        0.5,
      ),
      CHEESE,
      2.4,
    ) +
    line('M95,38L113,38M104,38L104,54', 2.2) +
    bun(r, 60, 120, 74, 'look') +
    line('M43,75L53,78', 3.2) +
    line('M77,75L67,78', 3.2) +
    line(hood, 8) +
    line(hood, 4.4, PLUM) +
    arm('M25,106Q12,98 11,86') +
    line('M6,77L6,71M10.5,75L10.5,68M15,77L15,71', 3.6) +
    line('M6,77L6,71M10.5,75L10.5,68M15,77L15,71', 1.6, CRUST) +
    ring(10.5, 81, 6.2, CRUST, 2.2) +
    arm('M95,106Q101,106 104,104') +
    ring(104, 104, 5, CRUST, 2.2)
  );
};

const pigeon = () =>
  shape('M29,17L40,13L39,22L29,22Z', '#5E6670', 1.8) +
  shape(curve(oval(22, 18, 12, 8, 20)), '#A7B0BA', 2) +
  shape('M16,14Q26,10 34,17Q26,22 16,19Z', '#8C96A2', 1.6) +
  line('M23,15L25,20M27,15L29,20', 1.6, '#3B414A') +
  soft('M10,15Q14,11 17,14Q15,19 11,19Z', '#6FB59B', { opacity: '.9' }) +
  soft('M11,18Q14,17 16,19Q13,21 11,20Z', '#9C7BC4', { opacity: '.8' }) +
  ring(9, 11, 5.2, '#A7B0BA', 2) +
  dot(7.6, 10.2, 1.6, ORANGE) +
  dot(7.6, 10.2, 0.6, INK) +
  shape('M4.4,10.6L0.8,12.6L4.4,13.6Z', '#5A4A42', 1.2) +
  line('M20,25L19,30M25,25L26,30', 1.6, '#E8838F');

const parkScene = () => {
  const r = seeded(181);
  const water = 'var(--himmel-1, #7CC8F2)';
  return (
    shape(
      drawn(
        [
          [0, 420],
          [0, 352],
          [70, 342],
          [160, 348],
          [260, 340],
          [360, 346],
          [460, 338],
          [540, 346],
          [600, 348],
          [600, 420],
        ],
        r,
        26,
        1.6,
      ),
      LEAF,
      3.4,
    ) +
    trunk(r, 60, 236, 352, 22) +
    crown(r, 60, 168, 80, 76, '#5FAE6E', '#9AD7A2') +
    trunk(r, 562, 280, 344, 16) +
    crown(r, 562, 236, 48, 46, '#4E9A63', '#8CCB96') +
    shape(blob(24, 344, 30, 17, 4, r), '#4E9A63', 3) +
    shape(blob(584, 340, 28, 16, 4, r), '#4E9A63', 3) +
    tulip(12, 352, ORANGE) +
    tulip(32, 356, PINK) +
    tulip(548, 350, CHEESE) +
    tulip(572, 354, ORANGE) +
    shape(box(120, 382, 260, 418, r, 24, 1), '#D9CDB8', 3.4) +
    shape(box(112, 370, 268, 384, r, 24, 1), '#E8DDC9', 3.2) +
    soft(`M124,377Q190,386 256,377`, water, { opacity: '.9' }) +
    line('M134,398L158,398M206,404L236,404', 2, INK, { opacity: '.18' }) +
    shape(box(180, 306, 200, 372, r, 16, 0.8), '#E8DDC9', 3) +
    shape('M158,306Q190,326 222,306Z', '#D9CDB8', 3) +
    piece(
      'vand',
      `<path d="M190,304L190,282M190,284Q164,284 152,330M190,284Q216,284 228,330M180,312Q170,326 166,366M200,312Q210,326 214,366" fill="none" stroke="${water}" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="7 6" stroke-dashoffset="var(--vand, 0)"/>`,
    ) +
    line('M320,330L320,374M424,330L424,374', 4) +
    shape(box(308, 328, 436, 340, r, 22, 0.8), WOOD, 3) +
    shape(box(308, 346, 436, 358, r, 22, 0.8), WOOD, 3) +
    shape(box(300, 370, 444, 382, r, 22, 0.8), WOOD, 3.2) +
    line('M314,382L308,420M430,382L436,420', 4.6) +
    line('M300,370Q296,352 310,350M444,370Q448,352 434,350', 3.6)
  );
};

const castleGrounds = () => {
  const r = seeded(191);
  const water = 'var(--himmel-1, #7CC8F2)';
  return (
    shape(
      drawn(
        [
          [0, 300],
          [0, 230],
          [70, 220],
          [150, 228],
          [230, 216],
          [320, 226],
          [320, 300],
        ],
        r,
        22,
        1.4,
      ),
      LEAF,
      3.4,
    ) +
    trunk(r, 214, 132, 226, 20) +
    crown(r, 214, 92, 62, 58, '#5FAE6E', '#9AD7A2') +
    shape(blob(268, 222, 30, 15, 4, r), '#4E9A63', 3) +
    shape(
      drawn(
        [
          [0, 254],
          [56, 250],
          [118, 256],
          [150, 270],
          [150, 300],
          [0, 300],
        ],
        r,
        18,
        1.4,
      ),
      water,
      3.4,
    ) +
    line('M14,270L44,270M70,284L104,284', 2.4, '#FFFFFF', { opacity: '.8' }) +
    shape(
      'M2,268Q73,226 144,268L144,300L118,300Q118,266 73,266Q28,266 28,300L2,300Z',
      '#D9CDB8',
      3.4,
    ) +
    line('M8,258Q73,218 138,258', 3.2) +
    line('M30,250L30,262M52,240L52,252M73,236L73,248M94,240L94,252M116,250L116,262', 2.6) +
    line('M40,282L50,282M98,284L110,284M60,252L70,252', 2, INK, { opacity: '.3' }) +
    `<ellipse cx="73" cy="290" rx="16" ry="4" fill="#4E9A63" stroke="${INK}" stroke-width="2"/>` +
    tulip(244, 230, PINK) +
    tulip(292, 232, ORANGE) +
    line('M286,232L286,140', 5) +
    line('M286,232L286,140', 2.4, WOOD) +
    shape(
      poly([
        [248, 148],
        [298, 148],
        [310, 160],
        [298, 172],
        [248, 172],
      ]),
      PAPER,
      2.6,
    ) +
    smallBun(r, 277, 168, 22) +
    shape(
      poly([
        [264, 182],
        [314, 182],
        [314, 204],
        [264, 204],
        [252, 193],
      ]),
      PAPER,
      2.6,
    ) +
    pin(289, 202, 6, ORANGE, 2)
  );
};

const DUSK_ROCK = '#3B3049',
  DUSK_DEEP = '#2B2340',
  DUSK_WALL = '#4A3D60',
  DUSK_WALL_LIGHT = '#5A4B73',
  DUSK_WALL_DARK = '#382E4B',
  DUSK_ROOF = '#241D36',
  EMBER = '#FF8A3D',
  GLOW = 'var(--glod, #FFC25A)';

const glowLine = (d, width = 2.6) =>
  line(d, width * 3, EMBER, { opacity: '.28' }) + line(d, width, GLOW);

const ember = (x, y, r) => dot(x, y, r + 2.2, EMBER, { opacity: '.3' }) + dot(x, y, r, GLOW);

const deadTree = (random, x, base, h, lean) => {
  const top = base - h;
  const body = curve(
    [
      [x - 13, base],
      [x - 9, base - h * 0.35],
      [x - 6 + lean * 0.4, base - h * 0.7],
      [x - 2 + lean, top],
      [x + 4 + lean, top + 4],
      [x + 6 + lean * 0.4, base - h * 0.7],
      [x + 10, base - h * 0.35],
      [x + 15, base],
    ],
    true,
  );
  const branch = (x0, y0, dx, dy, curl) =>
    line(
      `M${num(x0)},${num(y0)}Q${num(x0 + dx * 0.6)},${num(y0 + dy * 0.2)} ${num(x0 + dx)},${num(y0 + dy)}q${curl},-8 ${curl * 1.6},4`,
      5.6,
    ) +
    line(
      `M${num(x0)},${num(y0)}Q${num(x0 + dx * 0.6)},${num(y0 + dy * 0.2)} ${num(x0 + dx)},${num(y0 + dy)}q${curl},-8 ${curl * 1.6},4`,
      2.6,
      DUSK_DEEP,
    );
  return (
    branch(x - 4 + lean * 0.5, base - h * 0.62, -46, -34, -8) +
    branch(x + 4 + lean * 0.7, base - h * 0.78, 44, -30, 8) +
    branch(x + lean, base - h * 0.92, -26, -30, -6) +
    shape(body, DUSK_DEEP, 3.4) +
    line(
      `M${num(x - 3)},${num(base - 10)}Q${num(x - 1)},${num(base - h * 0.4)} ${num(x + lean * 0.5)},${num(base - h * 0.7)}`,
      1.8,
      '#5A4B73',
      { opacity: '.7' },
    )
  );
};

const mushroom = (x, base, s, cap) =>
  dot(x, base - s * 1.1, s * 1.9, cap, { opacity: '.22' }) +
  shape(
    `M${num(x - s * 0.28)},${num(base)}L${num(x - s * 0.22)},${num(base - s * 0.9)}L${num(x + s * 0.22)},${num(base - s * 0.9)}L${num(x + s * 0.3)},${num(base)}Z`,
    CREAM,
    2.2,
  ) +
  shape(
    `M${num(x - s)},${num(base - s * 0.86)}Q${num(x - s * 0.9)},${num(base - s * 1.9)} ${num(x)},${num(base - s * 1.92)}Q${num(x + s * 0.9)},${num(base - s * 1.9)} ${num(x + s)},${num(base - s * 0.86)}Z`,
    cap,
    2.6,
  ) +
  dot(x - s * 0.4, base - s * 1.36, s * 0.16, CREAM) +
  dot(x + s * 0.3, base - s * 1.5, s * 0.13, CREAM) +
  dot(x + s * 0.05, base - s * 1.12, s * 0.11, CREAM);

const shard = (x, base, w, h, color, tilt) =>
  shape(
    poly([
      [x - w / 2, base],
      [x - w / 2 + tilt * 0.3, base - h * 0.7],
      [x + tilt, base - h],
      [x + w / 2 + tilt * 0.3, base - h * 0.7],
      [x + w / 2, base],
    ]),
    color,
    2.6,
  ) +
  line(
    `M${num(x + tilt * 0.2)},${num(base - 6)}L${num(x + tilt * 0.8)},${num(base - h * 0.86)}`,
    2,
    CREAM,
    { opacity: '.55' },
  );

const bat = (x, y, s) =>
  shape(
    `M${num(x)},${num(y)}q${num(-s * 0.5)},${num(-s * 0.7)} ${num(-s * 1.3)},${num(-s * 0.5)}q${num(s * 0.2)},${num(s * 0.35)} ${num(-s * 0.1)},${num(s * 0.6)}q${num(s * 0.45)},${num(-s * 0.2)} ${num(s * 0.6)},${num(s * 0.1)}q${num(s * 0.3)},${num(-s * 0.35)} ${num(s * 0.8)},${num(-s * 0.2)}q${num(s * 0.5)},${num(-s * 0.15)} ${num(s * 0.8)},${num(s * 0.2)}q${num(s * 0.15)},${num(-s * 0.3)} ${num(s * 0.6)},${num(-s * 0.1)}q${num(-s * 0.3)},${num(-s * 0.25)} ${num(-s * 0.1)},${num(-s * 0.6)}q${num(-s * 0.8)},${num(-s * 0.2)} ${num(-s * 1.3)},${num(s * 0.5)}Z`,
    DUSK_DEEP,
    2,
  ) +
  dot(x - s * 0.18, y - s * 0.08, s * 0.08, GLOW) +
  dot(x + s * 0.12, y - s * 0.08, s * 0.08, GLOW);

const netherScene = () => {
  const r = seeded(211);
  const ground = [
    [0, 420],
    [0, 356],
    [80, 346],
    [170, 352],
    [260, 340],
    [360, 350],
    [470, 338],
    [560, 348],
    [660, 336],
    [760, 350],
    [840, 342],
    [900, 350],
    [900, 420],
  ];
  const peaks = [
    [0, 360],
    [40, 300],
    [86, 268],
    [120, 312],
    [190, 236],
    [236, 290],
    [300, 256],
    [352, 320],
    [560, 320],
    [610, 250],
    [652, 292],
    [720, 220],
    [770, 286],
    [820, 258],
    [860, 300],
    [900, 280],
    [900, 360],
  ];
  return (
    shape(drawn(peaks, r, 24, 1.6), DUSK_DEEP, 3.2) +
    line(
      'M86,268L74,300M190,236L176,276M300,256L290,290M610,250L598,286M720,220L706,262M820,258L812,288',
      2,
      '#4A3D60',
    ) +
    shape(drawn(ground, r, 26, 1.6), DUSK_ROCK, 3.4) +
    soft(blob(150, 392, 70, 14, 4, r), DUSK_DEEP, { opacity: '.45' }) +
    soft(blob(700, 396, 90, 12, 4, r), DUSK_DEEP, { opacity: '.45' }) +
    line(
      'M96,372L118,380L110,394L128,404M612,368L636,376L628,390L650,398M790,372L806,384L798,396',
      2.2,
      INK,
      { opacity: '.55' },
    ) +
    piece(
      'glod',
      glowLine('M96,372L118,380L110,394L128,404') +
        glowLine('M612,368L636,376L628,390L650,398') +
        glowLine('M790,372L806,384L798,396', 2.2),
    ) +
    deadTree(r, 150, 352, 168, 10) +
    deadTree(r, 790, 350, 120, -8) +
    piece(
      'lanterne',
      line('M104,236L104,262', 2, INK) +
        dot(104, 272, 16, EMBER, { opacity: '.25' }) +
        ring(104, 272, 9, GLOW, 2.6) +
        line('M98,266L110,266', 2, INK),
    ) +
    shape(
      drawn(
        [
          [372, 372],
          [400, 360],
          [470, 356],
          [540, 360],
          [566, 372],
          [540, 386],
          [470, 392],
          [400, 386],
        ],
        r,
        18,
        1.2,
      ),
      DUSK_DEEP,
      3.4,
    ) +
    soft(curve(wobble(oval(469, 373, 86, 14, 22), r, 1)), EMBER) +
    soft(curve(wobble(oval(462, 370, 54, 7, 18), r, 1)), GLOW, { opacity: '.9' }) +
    line('M420,374q10,-4 20,0M492,376q10,-4 20,0', 2, CREAM, { opacity: '.7' }) +
    piece(
      'bobler',
      ring(436, 366, 5, GLOW, 2) +
        ring(488, 362, 4, GLOW, 2) +
        ring(512, 370, 3, CREAM, 1.6) +
        ring(458, 360, 2.6, CREAM, 1.4),
    ) +
    shape(
      drawn(
        [
          [330, 352],
          [326, 250],
          [338, 214],
          [366, 196],
          [396, 194],
          [424, 210],
          [436, 244],
          [432, 352],
          [410, 352],
          [412, 262],
          [400, 236],
          [382, 230],
          [362, 236],
          [352, 262],
          [352, 352],
        ],
        r,
        18,
        1.2,
      ),
      DUSK_WALL,
      3.4,
    ) +
    line('M338,300L352,300M418,286L432,286M332,250L346,252', 2, INK, { opacity: '.35' }) +
    piece(
      'runer',
      glowLine('M366,214l6,8l6,-8M392,208l0,12M404,212l8,6l-8,6', 2) +
        glowLine('M339,276l6,6l-6,6M425,262l-6,6l6,6', 2),
    ) +
    shape(
      drawn(
        [
          [176, 352],
          [182, 318],
          [204, 300],
          [236, 300],
          [256, 318],
          [262, 352],
        ],
        r,
        14,
        1,
      ),
      '#6B5A7E',
      3.2,
    ) +
    line('M184,326Q219,312 254,326', 2.4, INK, { opacity: '.4' }) +
    ring(206, 330, 5, DUSK_DEEP, 2) +
    ring(232, 318, 4, DUSK_DEEP, 2) +
    ring(240, 338, 3.4, DUSK_DEEP, 2) +
    mushroom(262, 346, 15, LILAC) +
    mushroom(284, 350, 10, PINK) +
    mushroom(244, 352, 8, LILAC) +
    mushroom(668, 340, 12, PINK) +
    mushroom(690, 344, 8, LILAC) +
    shard(596, 352, 22, 52, PLUM, 4) +
    shard(618, 350, 16, 36, LILAC, -3) +
    shard(578, 354, 12, 26, LILAC, 2) +
    line('M44,350L44,282', 5) +
    line('M44,350L44,282', 2.4, WOOD) +
    shape(
      poly([
        [14, 288],
        [72, 284],
        [86, 298],
        [72, 312],
        [14, 310],
      ]),
      WOOD,
      2.8,
    ) +
    line('M24,298L66,296', 2.4, CREAM, { opacity: '.85' }) +
    line('M58,290L68,296L58,302', 2.4, CREAM, { opacity: '.85' }) +
    piece('glod-1', ember(330, 300, 2.6) + ember(352, 262, 2) + ember(318, 228, 1.6)) +
    piece('glod-2', ember(520, 310, 2.4) + ember(546, 270, 2) + ember(500, 236, 1.6)) +
    piece('glod-3', ember(720, 300, 2.2) + ember(706, 256, 1.8) + ember(736, 214, 1.4)) +
    piece('flagermus-1', bat(380, 150, 22)) +
    piece('flagermus-2', bat(640, 110, 16))
  );
};

const nibSpire = (cx, baseY, half, h) => {
  const tip = baseY - h;
  const outline = [
    [cx - half * 0.78, baseY],
    [cx - half, baseY - h * 0.22],
    [cx - half * 0.92, baseY - h * 0.42],
    [cx - half * 0.36, baseY - h * 0.8],
    [cx, tip],
    [cx + half * 0.36, baseY - h * 0.8],
    [cx + half * 0.92, baseY - h * 0.42],
    [cx + half, baseY - h * 0.22],
    [cx + half * 0.78, baseY],
  ];
  return (
    shape(poly(outline), CHEESE, 3.6) +
    soft(
      poly([
        [cx + 3, baseY - 4],
        [cx + half * 0.74, baseY - 4],
        [cx + half * 0.94, baseY - h * 0.22],
        [cx + half * 0.86, baseY - h * 0.42],
        [cx + half * 0.33, baseY - h * 0.8],
        [cx + 3, tip + 8],
      ]),
      ORANGE,
      { opacity: '.5' },
    ) +
    line(`M${cx},${num(tip + 4)}L${cx},${num(baseY - h * 0.46)}`, 3.4) +
    ring(cx, baseY - h * 0.4, 8, DUSK_DEEP, 3) +
    line(
      `M${num(cx - half * 0.86)},${num(baseY - h * 0.2)}L${num(cx + half * 0.86)},${num(baseY - h * 0.2)}`,
      3.2,
    ) +
    line(
      `M${num(cx - half * 0.6)},${num(baseY - h * 0.5)}L${num(cx - half * 0.24)},${num(baseY - h * 0.78)}`,
      2.4,
      CREAM,
      { opacity: '.75' },
    ) +
    shape(
      box(cx - half * 0.84, baseY - 8, cx + half * 0.84, baseY + 8, seeded(7), 20, 0.6),
      DUSK_WALL_DARK,
      3.2,
    )
  );
};

const keyholePath = (x, y) =>
  `M${x - 4},${y - 2}A7,7 0 1 1 ${x + 4},${y - 2}L${x + 8},${y + 14}L${x - 8},${y + 14}Z`;

const lensWindow = (cx, cy, rr) =>
  ring(cx, cy, rr + 10, DUSK_WALL_DARK, 3.6) +
  ring(cx, cy, rr, '#1E2A44', 3.4) +
  ring(cx, cy, rr * 0.7, '#2F4D73', 2.6) +
  ring(cx, cy, rr * 0.42, '#4F86B8', 2.4) +
  dot(cx, cy, rr * 0.18, '#0F1626') +
  [0, 1, 2, 3, 4, 5]
    .map(k => {
      const a = (Math.PI * 2 * k) / 6 + 0.3;
      return line(
        `M${num(cx + Math.cos(a) * rr * 0.72)},${num(cy + Math.sin(a) * rr * 0.72)}L${num(cx + Math.cos(a + 0.9) * rr * 0.98)},${num(cy + Math.sin(a + 0.9) * rr * 0.98)}`,
        2,
        INK,
        { opacity: '.55' },
      );
    })
    .join('');

const glowWin = (random, cx, y, w, h) =>
  `<path d="M${num(cx - w / 2)},${num(y + h)}L${num(cx - w / 2)},${num(y + w / 2)}A${num(w / 2)},${num(w / 2)} 0 0 1 ${num(cx + w / 2)},${num(y + w / 2)}L${num(cx + w / 2)},${num(y + h)}Z" fill="${DUSK_DEEP}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>`;

const glowFill = (cx, y, w, h) =>
  `<path d="M${num(cx - w / 2 + 4)},${num(y + h - 3)}L${num(cx - w / 2 + 4)},${num(y + w / 2)}A${num(w / 2 - 4)},${num(w / 2 - 4)} 0 0 1 ${num(cx + w / 2 - 4)},${num(y + w / 2)}L${num(cx + w / 2 - 4)},${num(y + h - 3)}Z" fill="${GLOW}"/>` +
  dot(cx, y + h * 0.6, w * 0.9, EMBER, { opacity: '.16' });

const page = (x, y, w, h, turn) =>
  `<g transform="rotate(${turn} ${num(x)} ${num(y)})">` +
  shape(
    poly([
      [x - w / 2, y - h / 2],
      [x + w / 2 - 6, y - h / 2],
      [x + w / 2, y - h / 2 + 6],
      [x + w / 2, y + h / 2],
      [x - w / 2, y + h / 2],
    ]),
    PAPER,
    2.4,
  ) +
  line(
    `M${num(x - w / 2 + 6)},${num(y - h / 2 + 10)}L${num(x + w / 2 - 8)},${num(y - h / 2 + 10)}M${num(x - w / 2 + 6)},${num(y - h / 2 + 18)}L${num(x + w / 2 - 6)},${num(y - h / 2 + 18)}M${num(x - w / 2 + 6)},${num(y - h / 2 + 26)}L${num(x + w / 4)},${num(y - h / 2 + 26)}`,
    1.8,
    INK,
    { opacity: '.5' },
  ) +
  '</g>';

const darkCastle = () => {
  const r = seeded(223);
  const peaks = [
    [0, 760],
    [0, 470],
    [60, 400],
    [110, 430],
    [170, 330],
    [230, 400],
    [300, 360],
    [660, 360],
    [730, 390],
    [790, 310],
    [850, 410],
    [910, 370],
    [960, 430],
    [960, 760],
  ];
  const tower = (cx, top, spireH) =>
    shape(box(cx - 62, top, cx + 62, 760, r, 40, 1.4), DUSK_WALL, 3.6) +
    shade(cx + 18, top, cx + 62, 760, r, 0.16) +
    glowWin(r, cx, top + 70, 26, 58) +
    glowWin(r, cx, top + 190, 22, 48) +
    shape(box(cx - 70, top - 16, cx + 70, top + 2, r, 30, 1), DUSK_WALL_DARK, 3.4) +
    spire(r, cx, top - 10, 58, spireH, DUSK_ROOF, false) +
    line(
      `M${cx + 6},${top - 10 - spireH + 14}Q${cx + 26},${top - 10 - spireH * 0.45} ${cx + 52},${top - 16}`,
      2.6,
      LILAC,
      { opacity: '.8' },
    );
  const towerGlow = (cx, top) => glowFill(cx, top + 70, 26, 58);
  const keepTop = 220;
  const gateX = 480;
  return (
    soft(curve(oval(480, 300, 330, 250, 30)), LILAC, { opacity: '.16' }) +
    soft(curve(oval(480, 260, 200, 170, 30)), LILAC, { opacity: '.18' }) +
    shape(drawn(peaks, r, 26, 1.8), DUSK_DEEP, 3.2) +
    line('M60,400L46,452M170,330L152,392M790,310L774,370M910,370L898,410', 2.2, DUSK_WALL) +
    tower(170, 330, 150) +
    tower(790, 330, 150) +
    piece('vinduer-1', towerGlow(170, 330) + towerGlow(790, 330)) +
    shape(box(60, 500, 900, 760, r, 40, 1.8), DUSK_WALL, 3.6) +
    shade(560, 500, 900, 760, r, 0.14) +
    parapet(r, 60, 900, 468, 500, 520, 17, DUSK_WALL_LIGHT, false) +
    line('M90,560L120,548L150,566L180,552M780,566L810,550L840,564L870,552', 2.4, GLOW, {
      opacity: '.5',
    }) +
    shape(box(360, keepTop, 600, 760, r, 40, 1.6), DUSK_WALL_LIGHT, 3.8) +
    shade(500, keepTop, 600, 760, r, 0.14) +
    crease(480, keepTop + 4, 300) +
    parapet(r, 350, 610, keepTop - 32, keepTop, keepTop + 18, 7, DUSK_WALL_LIGHT, false) +
    nibSpire(480, keepTop - 26, 70, 196) +
    lensWindow(480, 330, 46) +
    piece(
      'linse',
      line('M452,306A40,40 0 0 1 494,292', 4, CREAM, { opacity: '.85' }) + dot(506, 296, 3, CREAM),
    ) +
    glowWin(r, 410, 396, 30, 60) +
    glowWin(r, 480, 390, 30, 66) +
    glowWin(r, 550, 396, 30, 60) +
    piece(
      'vinduer-2',
      glowFill(410, 396, 30, 60) + glowFill(480, 390, 30, 66) + glowFill(550, 396, 30, 60),
    ) +
    ring(gateX, 500, 30, CHEESE, 3.4) +
    ring(gateX, 500, 22, DUSK_DEEP, 2.6) +
    shape(keyholePath(gateX, 498), '#120E1C', 2.2) +
    piece(
      'noeglehul',
      dot(gateX, 500, 24, EMBER, { opacity: '.3' }) + soft(keyholePath(gateX, 498), GLOW),
    ) +
    `<path d="M${gateX - 64},760L${gateX - 64},652A64,64 0 0 1 ${gateX + 64},652L${gateX + 64},760Z" fill="${DUSK_WALL_DARK}" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>` +
    `<path d="M${gateX - 52},760L${gateX - 52},656A52,52 0 0 1 ${gateX + 52},656L${gateX + 52},760Z" fill="#1A1424" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>` +
    soft(
      `M${gateX - 46},760L${gateX - 46},660A46,46 0 0 1 ${gateX + 46},660L${gateX + 46},760Z`,
      EMBER,
      { opacity: '.55' },
    ) +
    soft(
      `M${gateX - 30},760L${gateX - 30},680A30,30 0 0 1 ${gateX + 30},680L${gateX + 30},760Z`,
      GLOW,
      { opacity: '.7' },
    ) +
    [-2, -1, 0, 1, 2]
      .map(k =>
        line(`M${gateX + k * 18},${num(612 + Math.abs(k) * 6)}L${gateX + k * 18},720`, 3, INK),
      )
      .join('') +
    line(`M${gateX - 50},650L${gateX + 50},650M${gateX - 50},690L${gateX + 50},690`, 3, INK) +
    soft('M0,738Q240,726 480,736Q720,746 960,734L960,760L0,760Z', EMBER) +
    line('M0,738Q240,726 480,736Q720,746 960,734', 3.4) +
    line('M60,748q14,-5 28,0M250,744q14,-5 28,0M660,748q14,-5 28,0M850,744q14,-5 28,0', 2, GLOW) +
    shape(box(gateX - 46, 712, gateX + 46, 760, r, 18, 0.8), WOOD, 3.2) +
    line(`M${gateX - 46},728L${gateX + 46},728M${gateX - 46},744L${gateX + 46},744`, 2, INK, {
      opacity: '.5',
    }) +
    line(`M${gateX - 60},640L${gateX - 44},716M${gateX + 60},640L${gateX + 44},716`, 2.4, INK, {
      'stroke-dasharray': '5 3',
    }) +
    piece('flag-1', pennant(386, 236, 110, LILAC, r)) +
    piece('flag-2', pennant(574, 236, 110, LILAC, r)) +
    piece(
      'sider',
      page(380, 120, 34, 40, -14) + page(590, 96, 30, 36, 12) + page(640, 168, 26, 32, -6),
    ) +
    piece('pen', sparkle(480, 6, 10, CREAM, 2.4)) +
    piece(
      'glod',
      ember(220, 720, 2.4) + ember(300, 700, 1.8) + ember(660, 716, 2.2) + ember(740, 698, 1.6),
    )
  );
};

const ABYSS_ROCK = '#30283F',
  ABYSS_DEEP = '#221B31',
  ABYSS_FAR = '#1C1629',
  ABYSS_HOLE = '#120E1C',
  ABYSS_STONE = '#4A3D5C',
  ABYSS_EDGE = '#5A4B73',
  FONDUE_HOT = '#F2552C';

const stalagmite = (random, x, base, w, h, color = ABYSS_DEEP) =>
  shape(
    drawn(
      [
        [x - w / 2, base],
        [x - w * 0.32, base - h * 0.42],
        [x - w * 0.1, base - h * 0.86],
        [x + w * 0.04, base - h],
        [x + w * 0.16, base - h * 0.84],
        [x + w * 0.34, base - h * 0.4],
        [x + w / 2, base],
      ],
      random,
      10,
      1,
    ),
    color,
    3,
  ) +
  line(
    `M${num(x - w * 0.18)},${num(base - 6)}L${num(x - w * 0.04)},${num(base - h * 0.78)}`,
    2,
    ABYSS_EDGE,
    { opacity: '.8' },
  );

const brokenPaving = random =>
  [
    [4, 341, 44, -2],
    [52, 340, 38, 3],
    [96, 342, 32, -6],
    [136, 346, 22, 10],
    [176, 349, 16, -18],
    [204, 352, 10, 24],
  ]
    .map(([x, y, w, tilt]) =>
      shape(
        drawn(
          [
            [x, y],
            [x + w, y],
            [x + w - 1, y + 11],
            [x + 1, y + 11],
          ],
          random,
          10,
          0.8,
        ),
        ABYSS_EDGE,
        2.6,
        { transform: `rotate(${tilt} ${x + w / 2} ${y + 6})` },
      ),
    )
    .join('');

const ABYSS_CRACKS = [
  'M104,358L116,366L122,378L138,384L144,398L162,406M122,378L110,392L114,404',
  'M290,354L302,362L306,374L322,380L328,392',
  'M470,350L476,362L470,374L486,382L490,396L506,404M486,382L500,378',
  'M596,358L610,366L612,378L630,386',
  'M738,348L746,360L742,372L758,380L762,394L780,402M758,380L770,372',
  'M868,354L878,364L876,376L892,384',
];

const fondueJet = (random, cx, base, top, w) => {
  const h = base - top,
    side = s =>
      Array.from({ length: 6 }, (_, i) => {
        const t = i / 6,
          sway = Math.sin(t * Math.PI * 2 + 0.6) * w * 0.1;
        return [cx + s * w * (0.42 + 0.3 * t) + sway, base - (h - w * 0.35) * t];
      }),
    crown = [
      [-1.55, 1.0],
      [-1.8, 0.45],
      [-1.4, -0.1],
      [-0.75, -0.45],
      [0, -0.6],
      [0.75, -0.45],
      [1.4, -0.1],
      [1.8, 0.45],
      [1.55, 1.0],
      [1.0, 0.5],
    ].map(([dx, dy]) => [cx + dx * w, top + dy * w]),
    outline = [...side(-1), [cx - 1.0 * w, top + 0.5 * w], ...crown, ...side(1).reverse()],
    inner = outline.map(([x, y]) => [cx + (x - cx) * 0.62, y + (base - y) * 0.02 + w * 0.12]),
    core = outline.map(([x, y]) => [cx + (x - cx) * 0.28, y + (base - y) * 0.02 + w * 0.26]);
  return (
    shape(curve(wobble(outline, random, w * 0.04)), FONDUE_HOT, 3.4) +
    soft(curve(wobble(inner, random, w * 0.03)), EMBER) +
    soft(curve(core), GLOW) +
    line(
      `M${num(cx - w * 0.2)},${num(base - 10)}Q${num(cx - w * 0.3)},${num(top + h * 0.5)} ${num(cx - w * 0.16)},${num(top + w * 0.3)}`,
      3,
      CREAM,
      { opacity: '.75' },
    ) +
    ring(cx - w * 1.75, top + w * 1.6, w * 0.17, FONDUE_HOT, 2.4) +
    ring(cx + w * 1.85, top + w * 1.4, w * 0.15, EMBER, 2.4) +
    ring(cx - w * 1.5, top + w * 2.6, w * 0.12, EMBER, 2) +
    ring(cx + w * 1.6, top + w * 2.7, w * 0.12, FONDUE_HOT, 2) +
    ring(cx + w * 0.6, top - w * 1.05, w * 0.13, GLOW, 2.2) +
    ring(cx - w * 0.5, top - w * 0.95, w * 0.1, EMBER, 2)
  );
};

const abyssScene = () => {
  const r = seeded(251);
  const peaks = [
    [0, 380],
    [0, 330],
    [50, 296],
    [110, 322],
    [190, 262],
    [250, 312],
    [330, 284],
    [410, 326],
    [500, 268],
    [560, 310],
    [640, 252],
    [700, 300],
    [790, 270],
    [870, 316],
    [940, 380],
  ];
  const ground = [
    [0, 420],
    [0, 350],
    [90, 346],
    [200, 354],
    [310, 342],
    [420, 350],
    [540, 340],
    [650, 348],
    [760, 338],
    [870, 348],
    [970, 344],
    [970, 420],
  ];
  const cliff = [
    [916, 420],
    [926, 362],
    [920, 318],
    [938, 280],
    [932, 236],
    [954, 200],
    [950, 160],
    [976, 128],
    [972, 92],
    [1002, 70],
    [1028, 44],
    [1050, 54],
    [1078, 24],
    [1110, 36],
    [1140, 12],
    [1172, 30],
    [1200, 6],
    [1200, 420],
  ];
  const facet = [
    [926, 420],
    [934, 364],
    [928, 320],
    [946, 284],
    [940, 240],
    [962, 206],
    [960, 170],
    [984, 136],
    [996, 160],
    [990, 230],
    [1000, 300],
    [994, 420],
  ];
  const rim = [
    [994, 420],
    [994, 316],
    [1010, 250],
    [1048, 204],
    [1096, 188],
    [1144, 200],
    [1180, 244],
    [1196, 310],
    [1196, 420],
  ];
  const mouth = [
    [1010, 420],
    [1012, 322],
    [1026, 262],
    [1058, 224],
    [1096, 210],
    [1136, 220],
    [1164, 254],
    [1178, 314],
    [1180, 420],
  ];
  const fangs = [
    [1036, 248, 12, 22],
    [1064, 226, 14, 32],
    [1114, 216, 12, 24],
    [1148, 234, 14, 28],
  ];
  return (
    shape(drawn(peaks, r, 26, 1.6), ABYSS_FAR, 3.2) +
    line('M190,262L178,300M500,268L488,306M640,252L628,292M790,270L780,300', 2, ABYSS_DEEP) +
    shape(drawn(ground, r, 26, 1.6), ABYSS_ROCK, 3.4) +
    soft(blob(220, 398, 90, 12, 4, r), ABYSS_DEEP, { opacity: '.55' }) +
    soft(blob(560, 400, 110, 12, 4, r), ABYSS_DEEP, { opacity: '.55' }) +
    soft(blob(840, 396, 70, 10, 4, r), ABYSS_DEEP, { opacity: '.55' }) +
    ABYSS_CRACKS.map(d => line(d, 18, EMBER, { opacity: '.1' })).join('') +
    ABYSS_CRACKS.map(d => line(d, 3.4, INK, { opacity: '.75' })).join('') +
    ABYSS_CRACKS.map(d => line(d, 1.6, EMBER, { opacity: '.8' })).join('') +
    piece('revner', ABYSS_CRACKS.map(d => glowLine(d, 2.2)).join('')) +
    brokenPaving(r) +
    deadTree(r, 262, 352, 150, 12) +
    deadTree(r, 690, 346, 104, -10) +
    stalagmite(r, 404, 352, 30, 70) +
    stalagmite(r, 432, 350, 20, 40) +
    stalagmite(r, 806, 344, 26, 58) +
    stalagmite(r, 850, 348, 36, 96) +
    shape(box(540, 330, 566, 344, r, 10, 1), ABYSS_STONE, 2.6) +
    shape(box(586, 334, 600, 344, r, 8, 0.8), ABYSS_STONE, 2.4) +
    shape(drawn(cliff, r, 22, 1.8), ABYSS_DEEP, 3.6) +
    shape(drawn(facet, r, 20, 1.2), ABYSS_ROCK, 3) +
    line('M936,300L952,296M944,252L962,246M968,186L984,180', 2.4, ABYSS_EDGE) +
    line(
      'M1004,92L1040,80L1070,88M1100,60L1140,46L1176,58M1020,150L1060,140M1150,120L1186,110',
      2.6,
      INK,
      { opacity: '.5' },
    ) +
    line('M1006,96L1040,84M1104,64L1140,50M1154,124L1186,114', 1.8, ABYSS_EDGE) +
    glowLine('M1060,110L1074,124L1066,142L1082,156', 1.8) +
    glowLine('M1180,150L1170,168L1182,184', 1.6) +
    shape(drawn(rim, r, 16, 1.2), ABYSS_STONE, 3.4) +
    line(
      'M1000,330L1014,330M1004,262L1020,268M1040,214L1052,226M1142,206L1134,220M1178,262L1164,270M1190,330L1178,330',
      2.2,
      INK,
      { opacity: '.55' },
    ) +
    shape(drawn(mouth, r, 16, 1.2), ABYSS_HOLE, 3.6) +
    soft(
      drawn(
        [
          [1044, 420],
          [1054, 334],
          [1094, 294],
          [1134, 334],
          [1146, 420],
        ],
        r,
        16,
        1,
      ),
      '#1D1629',
    ) +
    piece(
      'hule',
      `<ellipse cx="1094" cy="400" rx="70" ry="50" fill="${EMBER}" opacity=".3"/>` +
        `<ellipse cx="1094" cy="408" rx="44" ry="28" fill="${GLOW}" opacity=".5"/>` +
        `<ellipse cx="1094" cy="414" rx="20" ry="11" fill="${CREAM}" opacity=".6"/>`,
    ) +
    soft(
      drawn(
        [
          [1012, 420],
          [1062, 394],
          [1126, 394],
          [1178, 420],
        ],
        r,
        20,
        0.8,
      ),
      '#2A2138',
      { opacity: '.85' },
    ) +
    line('M1062,394L1126,394', 2, EMBER, { opacity: '.5' }) +
    fangs
      .map(([x, y, w, h]) =>
        shape(`M${x - w / 2},${y - 4}L${x + w / 2},${y - 4}L${x + 1},${y + h}Z`, ABYSS_STONE, 2.6),
      )
      .join('') +
    piece('glod-1', ember(150, 300, 2.6) + ember(176, 256, 2) + ember(138, 214, 1.6)) +
    piece('glod-2', ember(490, 302, 2.4) + ember(520, 262, 2) + ember(478, 222, 1.6)) +
    piece('glod-3', ember(760, 296, 2.4) + ember(742, 252, 1.8) + ember(776, 210, 1.4)) +
    piece('flagermus-1', bat(340, 160, 20)) +
    piece('flagermus-2', bat(880, 190, 15))
  );
};

const abyssSign = () => {
  const r = seeded(257);
  return (
    shape(blob(70, 214, 34, 9, 3, r), ABYSS_STONE, 2.6) +
    line('M70,212L70,40', 10) +
    line('M70,212L70,40', 5.6, WOOD) +
    line('M67,200L66,60', 1.6, BARK, { opacity: '.5' }) +
    plate(
      drawn(
        [
          [8, 32],
          [110, 28],
          [134, 66],
          [110, 104],
          [8, 100],
        ],
        r,
        18,
        1,
      ),
      WOOD,
      r,
      3.4,
    ) +
    line('M14,46Q60,42 104,44M14,88Q60,92 104,88', 1.6, BARK, { opacity: '.45' }) +
    dot(16, 40, 2.4, INK) +
    dot(16, 92, 2.4, INK) +
    dot(104, 38, 2.4, INK) +
    dot(104, 94, 2.4, INK) +
    line('M70,24L70,40', 4) +
    ring(70, 20, 6, EMBER, 2.4) +
    dot(70, 20, 14, EMBER, { opacity: '.25' })
  );
};

const geyser = () => {
  const r = seeded(263);
  return (
    piece('1', fondueJet(r, 80, 398, 330, 22)) +
    piece('2', fondueJet(r, 80, 398, 210, 30)) +
    piece('3', fondueJet(r, 80, 398, 64, 38)) +
    shape(
      drawn(
        [
          [8, 420],
          [20, 398],
          [44, 388],
          [116, 388],
          [140, 398],
          [152, 420],
        ],
        r,
        12,
        1,
      ),
      ABYSS_ROCK,
      3.4,
    ) +
    shape(curve(wobble(oval(80, 394, 44, 9, 22), r, 0.8)), FONDUE_HOT, 3) +
    soft(curve(wobble(oval(78, 393, 26, 4.5, 18), r, 0.6)), GLOW) +
    line('M30,410L44,404L40,416M118,404L130,412', 2.2, EMBER)
  );
};

const HAT = {
  pink: '#FF9AC8',
  pinkDark: '#E77FB0',
  toque: '#FFFDF7',
  toqueShade: '#E9DFCF',
  red: '#D63A3A',
  redDark: '#A82A30',
  iron: '#8C93A0',
  ironDark: '#5E6573',
  bone: '#F3E6CF',
  gold: '#E39A2B',
  goldDark: '#B8741A',
  goldLight: '#EFAE45',
  cheese: '#E8952A',
  rind: '#C97A1C',
  hole: '#B86A16',
  ruby: '#D63A3A',
  sapphire: '#3E7CC9',
  emerald: '#2E9E6B',
};

const domeY = x => 76 - 52 * Math.sqrt(Math.max(0, 1 - ((x - 70) / 58) ** 2));

const brim = (half, lift = 0, count = 8) =>
  Array.from({ length: count + 1 }, (_, i) => {
    const x = 70 - half + (2 * half * i) / count;
    return [x, domeY(x) + 3 - lift];
  });

const hatFest = () => {
  const r = seeded(457);
  const base = brim(25, 0, 6);
  const apex = [76, -30];
  const edge = (from, t) => [from[0] + (apex[0] - from[0]) * t, from[1] + (apex[1] - from[1]) * t];
  const stripes = [0.2, 0.52]
    .map(t => {
      const a = edge(base[0], t),
        b = edge(base[base.length - 1], t),
        c = edge(base[base.length - 1], t + 0.15),
        d = edge(base[0], t + 0.15);
      return soft(poly([a, b, c, d]), CREAM);
    })
    .join('');
  const cone = drawn([...base.slice().reverse(), apex], r, 10, 0.8);
  return (
    shape(cone, HAT.pink, 3.4) +
    stripes +
    line(curve([edge(base[0], 0.08), edge(apex, 0), edge(base[0], 0.9)], false), 2.6, '#FFFFFF', {
      opacity: '.55',
    }) +
    `<path d="${cone}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>` +
    shape(blob(77, -35, 9, 8.5, 5, r, 0.8), CREAM, 3) +
    line('M73,-38q3,-3 7,-1', 1.8, INK, { opacity: '.35' })
  );
};

const hatBager = () => {
  const r = seeded(461);
  const band = [...brim(32, 0, 8).reverse(), ...brim(32, 18, 8)];
  const puff = drawn(
    [
      [36, 14],
      [28, -6],
      [34, -26],
      [50, -32],
      [62, -42],
      [80, -42],
      [92, -32],
      [108, -24],
      [112, -4],
      [104, 14],
    ],
    r,
    10,
    1,
  );
  return (
    shape(puff, HAT.toque, 3.4) +
    line('M52,8L48,-24M70,8L70,-34M88,8L92,-24', 2.4, HAT.toqueShade) +
    line('M44,-20Q56,-34 70,-36', 3, '#FFFFFF') +
    shape(curve(band), HAT.toque, 3.4) +
    line(curve(brim(30, 9, 8), false), 2.2, HAT.toqueShade)
  );
};

const hatNisse = () => {
  const r = seeded(463);
  const trimBottom = brim(34, 0, 8),
    trimTop = brim(32, 14, 8);
  const body = drawn(
    [
      [40, 22],
      [50, -6],
      [66, -26],
      [88, -34],
      [108, -26],
      [120, -8],
      [118, 0],
      [104, -14],
      [92, -14],
      [98, 8],
      [100, 22],
    ],
    r,
    10,
    1,
  );
  return (
    shape(body, HAT.red, 3.4) +
    line('M58,-4Q70,-22 90,-26', 2.6, '#FF7B6E', { opacity: '.8' }) +
    line('M92,-12Q98,0 96,12', 2.4, HAT.redDark) +
    shape(curve(wobble([...trimBottom.reverse(), ...trimTop], r, 1.6)), CREAM, 3.4) +
    shape(blob(117, 3, 8.5, 8.5, 6, r, 1), CREAM, 3)
  );
};

const hatViking = () => {
  const r = seeded(467);
  const horn = side => {
    const s = x => 70 + side * (x - 70);
    return (
      shape(
        `M${num(s(38))},${num(18)}Q${num(s(20))},${num(12)} ${num(s(16))},${num(-8)}Q${num(s(14))},${num(-22)} ${num(s(20))},${num(-36)}Q${num(s(24))},${num(-18)} ${num(s(30))},${num(-6)}Q${num(s(36))},${num(2)} ${num(s(44))},${num(4)}Z`,
        HAT.bone,
        3,
      ) +
      line(
        `M${num(s(19))},${num(-14)}L${num(s(28))},${num(-12)}M${num(s(18))},${num(-24)}L${num(s(25))},${num(-23)}`,
        2,
        INK,
        { opacity: '.45' },
      )
    );
  };
  const capBase = brim(36, 0, 10);
  const cap = drawn(
    [...capBase, [104, 10], [96, -10], [82, -20], [70, -22], [58, -20], [44, -10], [36, 10]],
    r,
    10,
    0.8,
  );
  const band = [...brim(37, 0, 8).reverse(), ...brim(36, 12, 8)];
  return (
    horn(-1) +
    horn(1) +
    shape(cap, HAT.iron, 3.4) +
    line('M70,-21L70,14', 6, HAT.ironDark) +
    line('M48,-6Q58,-18 70,-19', 2.6, '#C3C8D2', { opacity: '.85' }) +
    shape(curve(band), HAT.ironDark, 3.2) +
    [42, 56, 70, 84, 98].map(x => ring(x, domeY(x) - 3, 2.4, '#C3C8D2', 1.6)).join('') +
    ring(70, -10, 2.2, '#C3C8D2', 1.6) +
    ring(70, 2, 2.2, '#C3C8D2', 1.6)
  );
};

const hatOst = () => {
  const r = seeded(479);
  const base = brim(36, 0, 8);
  const front = drawn([...base, [108, -30]], r, 12, 0.8);
  const top = drawn(
    [
      [34, base[0][1] - 1],
      [108, -30],
      [98, -40],
      [26, 20],
    ],
    r,
    12,
    0.8,
  );
  return (
    shape(top, HAT.rind, 3.4) +
    shape(front, HAT.cheese, 3.4) +
    `<ellipse cx="84" cy="2" rx="7" ry="5.5" fill="${HAT.hole}" stroke="${INK}" stroke-width="2"/>` +
    `<ellipse cx="62" cy="18" rx="5" ry="4" fill="${HAT.hole}" stroke="${INK}" stroke-width="1.8"/>` +
    `<ellipse cx="98" cy="-16" rx="4" ry="3.4" fill="${HAT.hole}" stroke="${INK}" stroke-width="1.8"/>` +
    `<ellipse cx="94" cy="20" rx="4.4" ry="3.6" fill="${HAT.hole}" stroke="${INK}" stroke-width="1.8"/>` +
    line('M44,22L100,-26', 2.6, HAT.goldLight, { opacity: '.8' })
  );
};

const hatKrone = () => {
  const r = seeded(487);
  const bottom = brim(37, 0, 10),
    top = brim(36, 24, 10);
  const tips = [
    [34, -14],
    [52, -24],
    [70, -34],
    [88, -24],
    [106, -14],
  ];
  const valleys = [43, 61, 79, 97].map(x => [x, domeY(x) - 18]);
  const crownPoints = [
    top[0],
    tips[0],
    valleys[0],
    tips[1],
    valleys[1],
    tips[2],
    valleys[2],
    tips[3],
    valleys[3],
    tips[4],
    top[top.length - 1],
  ];
  return (
    shape(poly([...bottom.slice().reverse(), ...crownPoints]), HAT.gold, 3.4) +
    line(curve(top, false), 3, HAT.goldDark) +
    line('M44,4L52,-18M64,0L70,-26', 2.4, HAT.goldLight, { opacity: '.9' }) +
    tips.map(([x, y], i) => ring(x, y - 3, i === 2 ? 5.5 : 4.4, HAT.goldLight, 2.4)).join('') +
    ring(70, 14, 6, HAT.ruby, 2.4) +
    ring(48, domeY(48) - 9, 4.4, HAT.sapphire, 2.2) +
    ring(92, domeY(92) - 9, 4.4, HAT.sapphire, 2.2) +
    ring(34, domeY(34) - 8, 3, HAT.emerald, 2) +
    ring(106, domeY(106) - 8, 3, HAT.emerald, 2) +
    dot(68, 12, 1.8, '#FFFFFF', { opacity: '.8' })
  );
};

const HATS = [
  { id: 'fest', draw: hatFest },
  { id: 'bager', draw: hatBager },
  { id: 'nisse', draw: hatNisse },
  { id: 'viking', draw: hatViking },
  { id: 'ost', draw: hatOst },
  { id: 'krone', draw: hatKrone },
];

const SEA = {
  oil: '#FFCB3D',
  oilDark: '#E7A524',
  oilLight: '#FFF0B0',
  brass: '#D99A3A',
  brassDark: '#A66A1E',
  brassLight: '#F6D088',
  navy: '#2F3F73',
  navyDark: '#22305A',
  cloth: '#F4E9D2',
  clothDark: '#DCCBA8',
  feather: '#FFFDF7',
  featherDark: '#DFE3EA',
  wing: '#B4BDCC',
  wingDark: '#97A1B6',
  tip: '#3A3340',
};

const hatSydvest = () => {
  const r = seeded(491);
  const strap = 'M17,54Q8,92 34,118Q52,132 70,132Q90,132 108,117Q132,90 122,54';
  const brimLine = drawn(
    [
      [6, 46],
      [22, 30],
      [44, 22],
      [70, 19],
      [98, 22],
      [122, 34],
      [139, 54],
      [134, 62],
      [116, 53],
      [94, 43],
      [70, 40],
      [44, 42],
      [22, 50],
      [9, 56],
    ],
    r,
    12,
    1,
  );
  const crown = drawn(
    [
      [38, 28],
      [41, 4],
      [52, -14],
      [70, -20],
      [88, -14],
      [99, 4],
      [103, 29],
      [70, 21],
    ],
    r,
    11,
    1,
  );
  return (
    line(strap, 6.4) +
    line(strap, 2.8, SEA.oilDark) +
    shape('M62,126H79L78,138H63Z', SEA.brassLight, 2.4) +
    line('M70,129V135', 2) +
    shape(crown, SEA.oil, 3.4) +
    soft('M88,-11Q97,2 100,26L86,22Q92,4 88,-11Z', SEA.oilDark) +
    line('M70,-18V20M56,-13Q50,2 50,22M84,-13Q90,2 91,22', 2.2, INK, { opacity: '.4' }) +
    line('M46,8Q49,-4 58,-10', 3.6, SEA.oilLight) +
    ring(70, -20, 3.6, SEA.oilDark, 2.4) +
    shape(brimLine, SEA.oil, 3.4) +
    soft('M124,38Q134,48 136,56L132,59Q116,48 98,42L100,40Q114,41 126,49Z', SEA.oilDark) +
    line('M18,41Q42,27 70,26Q96,26 118,38', 1.8, INK, {
      opacity: '.4',
      'stroke-dasharray': '5 4',
    }) +
    line('M15,46Q24,38 34,34', 3, SEA.oilLight)
  );
};

const hatDykker = () => {
  const r = seeded(499);
  const shell = curve(wobble(oval(70, 72, 64, 60, 30), r, 1));
  const opening = 'M70,42A36,34 0 1 0 70,110A36,34 0 1 0 70,42Z';
  const bolt = (x, y, size = 2.7) => ring(x, y, size, SEA.brassLight, 1.8);
  const around = Array.from({ length: 8 }, (_, i) => {
    const t = (Math.PI * 2 * i) / 8 + Math.PI / 8;
    return bolt(70 + 41 * Math.cos(t), 76 + 39.5 * Math.sin(t));
  }).join('');
  const outer = 'M70,31A47,45 0 1 0 70,121A47,45 0 1 0 70,31Z';
  return (
    `<path d="${shell}${opening}" fill="${SEA.brass}" fill-rule="evenodd"/>` +
    `<path d="M126,46Q138,78 118,108Q100,130 70,131Q50,131 34,121Q70,128 96,112Q124,92 126,46Z" fill="${SEA.brassDark}"/>` +
    `<path d="${outer}${opening}" fill="${SEA.brassLight}" fill-rule="evenodd"/>` +
    `<path d="${outer}" fill="none" stroke="${INK}" stroke-width="3"/>` +
    `<path d="${opening}" fill="none" stroke="${INK}" stroke-width="3.2"/>` +
    `<path d="${shell}" fill="none" stroke="${INK}" stroke-width="3.6"/>` +
    around +
    line('M16,56Q22,32 42,21', 4.4, SEA.brassLight) +
    line('M42,56Q46,51 53,48', 3.4, '#FFFFFF', { opacity: '.85' }) +
    shape(
      drawn(
        [
          [22, 116],
          [118, 116],
          [128, 138],
          [12, 138],
        ],
        r,
        14,
        0.8,
      ),
      SEA.brass,
      3.4,
    ) +
    soft('M100,118H117L125,136H104Z', SEA.brassDark) +
    [28, 49, 70, 91, 112].map(x => bolt(x, 128, 3)).join('') +
    shape('M58,16L60,2H80L82,16Q70,11 58,16Z', SEA.brass, 3) +
    shape(box(53, -7, 87, 4, r, 9, 0.6), SEA.brassLight, 2.8) +
    line('M61,-5V2M70,-5.500V2M79,-5V2', 1.8, INK, { opacity: '.5' }) +
    shape('M126,58Q138,56 139,70Q139,84 127,84Z', SEA.brass, 2.8) +
    line('M132,63V79', 2, INK, { opacity: '.5' })
  );
};

const hatKaptajn = () => {
  const r = seeded(503);
  const band = [...brim(42, 0, 8).reverse(), ...brim(41, 17, 8)];
  const puffy = drawn(
    [
      [33, 27],
      [18, 8],
      [15, -6],
      [27, -18],
      [48, -25],
      [74, -28],
      [102, -24],
      [120, -14],
      [128, -1],
      [122, 11],
      [108, 27],
      [90, 14],
      [70, 12],
      [48, 14],
    ],
    r,
    12,
    1,
  );
  return (
    shape(puffy, SEA.cloth, 3.4) +
    soft('M104,-21Q122,-13 126,-1Q124,8 108,24Q100,17 96,15Q110,4 104,-21Z', SEA.clothDark) +
    line('M36,-19Q30,-8 34,8M96,-20Q104,-8 100,7', 2.2, SEA.clothDark) +
    line('M22,-8Q30,-16 46,-20', 3.4, '#FFFFFF') +
    shape(
      drawn(
        [
          [78, -18],
          [94, -15],
          [91, -2],
          [76, -5],
        ],
        r,
        7,
        0.6,
      ),
      '#C9D3E6',
      2.2,
    ) +
    line(
      'M80,-21l-1,5M87,-20l-1,5M96,-12l-5,-1M95,-6l-5,-1M89,1l1,-5M82,0l1,-5M73,-14l5,1M73,-8l5,1',
      1.6,
    ) +
    shape(curve(band), SEA.navy, 3.4) +
    line(curve(brim(38, 5, 8), false), 2, HAT.goldLight, { opacity: '.75' }) +
    shape(
      drawn(
        [
          [30, 38],
          [48, 27],
          [70, 23],
          [92, 27],
          [111, 38],
          [104, 48],
          [88, 44],
          [70, 42],
          [52, 44],
          [36, 48],
        ],
        r,
        9,
        0.8,
      ),
      INK,
      2.6,
    ) +
    line('M41,40Q54,32 70,31', 2.6, '#7C6F8C') +
    line('M97,44l5,-6', 2, '#7C6F8C') +
    shape(curve(oval(70, 9, 13, 12, 14)), HAT.gold, 2.8) +
    line('M61,6Q64,0 70,-0.500', 2, HAT.goldLight) +
    line('M70,3V15M65,6H75M63,11Q65,16 70,16Q75,16 77,11', 2.4)
  );
};

const hatMaage = () => {
  const r = seeded(509);
  return (
    shape('M36,8Q18,8 4,16Q16,26 40,24Z', SEA.tip, 2.8) +
    dot(16, 16, 2, SEA.feather) +
    dot(25, 14, 1.8, SEA.feather) +
    shape(
      drawn(
        [
          [30, 20],
          [30, 4],
          [46, -6],
          [66, -10],
          [82, -14],
          [104, -8],
          [112, 8],
          [104, 24],
          [86, 27],
          [52, 28],
        ],
        r,
        12,
        0.8,
      ),
      SEA.feather,
      3.2,
    ) +
    soft('M40,24Q74,30 100,20Q110,12 109,2Q94,18 40,24Z', SEA.featherDark) +
    shape('M74,-2Q50,-10 32,2Q20,10 12,18Q34,24 56,20Q74,14 74,-2Z', SEA.wing, 2.8) +
    soft('M22,14Q46,18 71,2Q70,13 55,18.500Q34,22 15,17.500Z', SEA.wingDark) +
    line('M34,8Q48,12 62,5', 2, INK, { opacity: '.4' }) +
    line('M44,0Q54,-4 64,-2', 2.6, '#D3DAE4') +
    shape(
      drawn(
        [
          [76, -4],
          [71, -22],
          [76, -40],
          [92, -47],
          [108, -40],
          [112, -24],
          [108, -6],
          [92, 0],
        ],
        r,
        10,
        0.6,
      ),
      SEA.feather,
      3.2,
    ) +
    soft('M77,-5Q92,-3 107,-8Q111,-18 110,-26Q104,-12 77,-5Z', SEA.featherDark) +
    line('M84,-45l-5,-5M90,-47l-1,-7', 2.6) +
    shape(
      'M104,-26Q118,-26 127,-14Q131,-6 124,-1Q121,-7 112,-9Q106,-10 102,-14Z',
      HAT.goldLight,
      2.6,
    ) +
    line('M105,-19Q116,-17 123,-8', 1.8) +
    soft('M118,-9Q124,-7 124,-3Q121,-7 116,-8Z', '#E0501D') +
    ring(97, -26, 5.8, '#FFF0A8', 2.2) +
    dot(99.4, -23.4, 2.7, INK) +
    soft('M90,-27Q91,-34 97,-33.500Q104,-33 104.500,-25Z', SEA.feather) +
    line('M89,-31L105,-24.500', 3) +
    line('M52,27l-3,5M60,28v5M80,28l-2,5M88,27l2,5', 4.6) +
    line('M52,27l-3,5M60,28v5M80,28l-2,5M88,27l2,5', 2, '#FFA9A0')
  );
};

const SEA_HATS = [
  { id: 'sydvest', draw: hatSydvest },
  { id: 'dykker', draw: hatDykker },
  { id: 'kaptajn', draw: hatKaptajn },
  { id: 'maage', draw: hatMaage },
];

const INTRO = {
  green: '#3DB36B',
  red: '#E5484D',
  ticker: '#22302A',
  silver: '#C9CED6',
  silverDark: '#9AA1AC',
  gold: '#E8A93A',
  goldDark: '#9A6A1A',
  tray: '#5E6573',
  vinyl: '#2A2233',
  groove: '#4A3D5C',
};

const GLYPHS = {
  0: 'M5,0Q10,0 10,8Q10,16 5,16Q0,16 0,8Q0,0 5,0Z',
  1: 'M2,4L6,0L6,16',
  2: 'M0,4Q0,0 5,0Q10,0 10,4Q10,8 0,16L10,16',
  3: 'M0,2Q5,-1 9,2Q10,7 4,7Q10,8 10,12Q8,17 0,14',
  4: 'M7,16L7,0L0,11L10,11',
  5: 'M9,0L2,0L1,7Q6,5 9,9Q10,15 5,16Q2,16 0,14',
  6: 'M8,1Q2,1 1,9Q1,16 5,16Q9,16 9,11Q9,7 5,7Q2,7 1,10',
  7: 'M0,0L10,0L4,16',
  8: 'M5,7Q1,6 1,3.5Q1,0 5,0Q9,0 9,3.5Q9,6 5,7Q0,8 0,12Q0,16 5,16Q10,16 10,12Q10,8 5,7Z',
  9: 'M9,6Q8,9 5,9Q1,9 1,5Q1,0 5,0Q9,0 9,6Q9,15 2,16',
  '+': 'M5,3L5,13M0,8L10,8',
  '-': 'M1,8L9,8',
  ',': 'M3,14L1,19',
  '%': 'M1,16L9,0M0,3a2,2 0 1 0 4,0a2,2 0 1 0 -4,0M6,13a2,2 0 1 0 4,0a2,2 0 1 0 -4,0',
};

const glyphAdvance = ch => (ch === ',' ? 6 : ch === '1' ? 10 : 14);
const numeralsWidth = (text, size) =>
  ([...text].reduce((w, ch) => w + glyphAdvance(ch), 0) - 4) * (size / 16);
const numerals = (text, x, y, size, color, width) => {
  const s = size / 16;
  let out = '',
    cx = x;
  for (const ch of text) {
    out += `<g transform="translate(${num(cx)} ${num(y)}) scale(${num(s)})">${line(GLYPHS[ch], num(width / s), color)}</g>`;
    cx += glyphAdvance(ch) * s;
  }
  return out;
};
const inked = (d, width, color) => line(d, width + 3.4, INK) + line(d, width, color);

const introArrow = (up, color, seed) => {
  const r = seeded(seed),
    points = [
      [50, 8],
      [90, 50],
      [67, 50],
      [67, 90],
      [33, 90],
      [33, 50],
      [10, 50],
    ];
  return (
    plate(drawn(up ? points : points.map(([x, y]) => [x, 100 - y]), r, 14, 1.2), color, r) +
    line(up ? 'M42,58L42,82' : 'M42,18L42,42', 3.4, CREAM, { opacity: '.7' })
  );
};

const tickerChip = () => {
  const r = seeded(613);
  return (
    plate(box(6, 8, 114, 54, r, 20, 1), INTRO.ticker, r) +
    shape(
      poly([
        [14, 38],
        [30, 38],
        [22, 24],
      ]),
      INTRO.green,
      2,
    ) +
    numerals('+2,4%', 38, 23, 16, INTRO.green, 3)
  );
};

const tickerTape = () => {
  const r = seeded(617),
    wave = x => 4 * Math.sin(x / 40),
    xs = Array.from({ length: 25 }, (_, i) => 4 + i * 19.6),
    top = xs.map(x => [x, 12 + wave(x)]),
    bottom = xs.map(x => [x, 50 + wave(x)]).reverse(),
    entries = [
      [16, true, '12,40'],
      [134, false, '8,15'],
      [252, true, '3,02'],
      [370, false, '0,85'],
    ];
  return (
    shape(curve(wobble([...top, ...bottom], r, 0.8)), PAPER, 3) +
    xs
      .slice(1, -1)
      .map(
        x =>
          dot(x, 18 + wave(x), 1.6, INK, { opacity: '.25' }) +
          dot(x, 44 + wave(x), 1.6, INK, { opacity: '.25' }),
      )
      .join('') +
    entries
      .map(([x, up, value]) => {
        const y = 31 + wave(x + 10);
        return (
          shape(
            poly(
              up
                ? [
                    [x, y + 6],
                    [x + 14, y + 6],
                    [x + 7, y - 7],
                  ]
                : [
                    [x, y - 6],
                    [x + 14, y - 6],
                    [x + 7, y + 7],
                  ],
            ),
            up ? INTRO.green : INTRO.red,
            2,
          ) + numerals(value, x + 22, y - 8, 16, INK, 3)
        );
      })
      .join('')
  );
};

const boersenMotif = () => {
  const r = seeded(619),
    xs = Array.from({ length: 12 }, (_, i) => 14 + i * 19.3),
    edge = x => 184 + 10 * Math.sin((x - 14) / 34),
    tape = [...xs.map(x => [x, edge(x)]), ...xs.map(x => [x, edge(x) + 32]).reverse()];
  return (
    plate(box(70, 16, 170, 32, r, 18, 1), WOOD, r) +
    line('M120,32L120,46', 6) +
    plate(
      drawn(
        [
          [120, 42],
          [146, 48],
          [158, 76],
          [162, 120],
          [176, 144],
          [64, 144],
          [78, 120],
          [82, 76],
          [94, 48],
        ],
        r,
        14,
        1.2,
      ),
      CHEESE,
      r,
      4,
    ) +
    line('M100,64Q92,96 90,126', 6, CREAM, { opacity: '.75' }) +
    ring(120, 166, 12, '#E09A28', 4) +
    shape(
      drawn(
        [
          [54, 140],
          [186, 140],
          [188, 156],
          [52, 156],
        ],
        r,
        16,
        1,
      ),
      '#E09A28',
      4,
    ) +
    shape(curve(wobble(tape, r, 0.8)), PAPER, 4) +
    shape(
      poly([
        [70, 210],
        [90, 210],
        [80, 193],
      ]),
      INTRO.green,
      2.6,
    ) +
    numerals('+2,4%', 100, 189, 22, INTRO.green, 4)
  );
};

const galaksenStreak = () =>
  soft(
    poly([
      [12, 4],
      [15, 190],
      [12, 230],
      [9, 190],
    ]),
    CREAM,
    { opacity: '.35' },
  ) +
  soft(
    poly([
      [12, 90],
      [14, 200],
      [12, 230],
      [10, 200],
    ]),
    CREAM,
    { opacity: '.6' },
  ) +
  sparkle(12, 220, 10, CREAM, 2);

const galaksenRing = () =>
  `<g transform="rotate(-12 70 40)">${inked(curve(oval(70, 40, 60, 22, 28)), 4, CREAM)}</g>` +
  ring(124, 36, 7, PINK, 2.6);

const galaksenMotif = () => {
  const r = seeded(631),
    band = (from, to) =>
      curve(
        Array.from({ length: 17 }, (_, i) => {
          const t = from + ((to - from) * i) / 16;
          return [120 + 108 * Math.cos(t), 128 + 30 * Math.sin(t)];
        }),
        false,
      );
  return (
    `<g transform="rotate(-16 120 128)">${inked(band(Math.PI, 2 * Math.PI), 12, PAPER)}</g>` +
    plate(curve(wobble(oval(120, 120, 66, 66, 30), r, 1.6)), PINK, r, 4) +
    soft(curve(wobble(oval(104, 92, 14, 9, 16), r, 0.8)), '#F07FB2') +
    soft(curve(wobble(oval(146, 148, 10, 7, 16), r, 0.8)), '#F07FB2') +
    soft(curve(wobble(oval(88, 150, 7, 5, 14), r, 0.6)), '#F07FB2') +
    line('M76,104Q84,72 112,62', 6, CREAM, { opacity: '.7' }) +
    `<g transform="rotate(-16 120 128)">${inked(band(0, Math.PI), 12, PAPER)}</g>` +
    sparkle(38, 46, 15, CHEESE, 2.8) +
    sparkle(204, 40, 10, CREAM, 2.4) +
    sparkle(206, 206, 12, CHEESE, 2.6) +
    sparkle(30, 196, 8, CREAM, 2.2)
  );
};

const indeksPoints = [
  [10, 180],
  [80, 150],
  [130, 165],
  [200, 110],
  [250, 125],
  [320, 70],
  [370, 85],
  [470, 20],
];

const indeksLine = () =>
  inked(`M${indeksPoints.map(pt).join('L')}`, 7, ORANGE) +
  indeksPoints
    .slice(1, -1)
    .map(([x, y]) => ring(x, y, 6, CREAM, 2.6))
    .join('');

const indeksTag = () => {
  const r = seeded(653);
  return (
    plate(box(6, 8, 102, 46, r, 18, 1), PAPER, r) +
    ring(16, 27, 3.4, CREAM, 2) +
    numerals('+3,1', 60 - numeralsWidth('+3,1', 20) / 2, 17, 20, INTRO.green, 3.4)
  );
};

const indeksMotif = () => {
  const r = seeded(659),
    points = [
      [44, 186],
      [84, 152],
      [112, 166],
      [150, 114],
      [176, 126],
      [200, 76],
    ];
  return (
    line('M36,24L36,206L218,206', 5) +
    [70, 108, 146, 184].map(x => line(`M${x},206L${x},214`, 3.4)).join('') +
    inked(`M${points.map(pt).join('L')}`, 10, ORANGE) +
    points
      .slice(1, -1)
      .map(([x, y]) => ring(x, y, 7, CREAM, 3))
      .join('') +
    bun(r, 198, 80, 64, 'grin')
  );
};

const receipt = () => {
  const r = seeded(661),
    zig = (y, dir) => Array.from({ length: 8 }, (_, i) => [8 + i * 8, y + (i % 2 ? dir * 5 : 0)]),
    outline = [...zig(8, 1), [64, 8], [64, 104], ...zig(104, -1).reverse()];
  return (
    shape(curve(wobble(outline, r, 0.6)), CREAM, 2.8) +
    [
      [16, 26, 52],
      [16, 36, 44],
      [16, 46, 56],
      [16, 56, 40],
    ]
      .map(([x1, y, x2]) => line(`M${x1},${y}L${x2},${y}`, 3, INK, { opacity: '.4' }))
      .join('') +
    line('M14,66L58,66', 2, INK, { opacity: '.5', 'stroke-dasharray': '3 4' }) +
    numerals('42,50', 58 - numeralsWidth('42,50', 13), 74, 13, INK, 2.8)
  );
};

const kroneCoin = () => {
  const r = seeded(667);
  return (
    shape(
      curve(wobble(oval(40, 40, 34, 34, 30), r, 1)) + curve(oval(40, 40, 9, 9, 16)),
      INTRO.silver,
      3,
      { 'fill-rule': 'evenodd' },
    ) +
    Array.from({ length: 12 }, (_, i) => {
      const a = (Math.PI * i) / 6;
      return dot(40 + 25 * Math.cos(a), 40 + 25 * Math.sin(a), 2, INTRO.silverDark);
    }).join('') +
    line('M16,30Q22,14 40,10', 4, CREAM, { opacity: '.7' })
  );
};

const tenCoin = () => {
  const r = seeded(673);
  return (
    shape(curve(wobble(oval(40, 40, 34, 34, 30), r, 1)), INTRO.gold, 3) +
    line(curve(oval(40, 40, 26, 26, 24)), 2, INTRO.goldDark, { opacity: '.6' }) +
    numerals('10', 40 - numeralsWidth('10', 24) / 2, 28, 24, INTRO.goldDark, 4) +
    line('M16,30Q22,14 40,10', 4, CREAM, { opacity: '.7' })
  );
};

const regnskabMotif = () => {
  const r = seeded(677),
    pan = x =>
      line(`M${x},74L${x - 22},130M${x},74L${x + 22},130`, 3, INTRO.gold) +
      shape(
        drawn(
          [
            [x - 28, 130],
            [x + 28, 130],
            [x + 18, 150],
            [x - 18, 150],
          ],
          r,
          12,
          1,
        ),
        INTRO.gold,
        3.4,
      );
  return (
    shape(
      drawn(
        [
          [86, 214],
          [154, 214],
          [142, 196],
          [98, 196],
        ],
        r,
        14,
        1,
      ),
      WOOD,
      3.4,
    ) +
    inked('M120,198L120,64', 7, INTRO.gold) +
    inked('M38,74L202,74', 8, INTRO.gold) +
    line('M48,71L110,71', 3, CREAM, { opacity: '.6' }) +
    ring(120, 56, 10, INTRO.gold, 3.4) +
    pan(44) +
    pan(196) +
    [124, 117, 110]
      .map(
        y =>
          `<ellipse cx="44" cy="${y}" rx="17" ry="5.5" fill="${CHEESE}" stroke="${INK}" stroke-width="2.4"/>`,
      )
      .join('') +
    bun(r, 196, 128, 44, 'smile')
  );
};

const introPennant = (color, seed) => {
  const r = seeded(seed);
  return (
    inked('M12,10L12,90', 3, WOOD) +
    shape(
      drawn(
        [
          [13, 12],
          [56, 28],
          [13, 44],
        ],
        r,
        12,
        1,
      ),
      color,
      3,
    ) +
    line('M18,28L38,28', 3, CREAM, { opacity: '.7' }) +
    ring(12, 8, 4, CHEESE, 2.2)
  );
};

const confetti = () =>
  [
    [18, 20, 10, 6, 20, CHEESE],
    [62, 14, 8, 8, -30, SKY],
    [84, 38, 10, 5, 50, PINK],
    [34, 50, 9, 6, -15, LEAF],
    [70, 70, 10, 6, 35, CREAM],
    [16, 78, 8, 8, 10, SKY],
    [46, 86, 10, 5, -40, CHEESE],
    [88, 86, 7, 7, 25, PINK],
  ]
    .map(
      ([x, y, w, h, a, color]) =>
        `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="1.5" fill="${color}" stroke="${INK}" stroke-width="1.8" transform="rotate(${a} ${x} ${y})"/>`,
    )
    .join('') +
  line('M44,24Q50,18 54,26T64,28', 3, ORANGE) +
  line('M54,52Q60,46 64,54T74,56', 3, LILAC);

const podiumBlock = (x1, y1, x2, y2, n, size, r) =>
  plate(box(x1, y1, x2, y2, r, 18, 1), CREAM, r) +
  line(`M${x1 + 6},${y1 + 10}L${x2 - 6},${y1 + 10}`, 2.4, INK, { opacity: '.2' }) +
  numerals(n, (x1 + x2) / 2 - numeralsWidth(n, size) / 2, y1 + 18, size, INK, size / 6);

const podiumParticle = () => {
  const r = seeded(691);
  return podiumBlock(14, 34, 86, 92, '1', 30, r) + sparkle(50, 18, 11, CHEESE, 2.4);
};

const bydelMotif = () => {
  const r = seeded(701),
    flag = (x, top, color) =>
      inked(`M${x},${top + 52}L${x},${top}`, 3.4, WOOD) +
      shape(
        drawn(
          [
            [x + 1, top + 2],
            [x + 46, top + 18],
            [x + 1, top + 34],
          ],
          r,
          12,
          1,
        ),
        color,
        3.4,
      ) +
      ring(x, top - 3, 4.5, CHEESE, 2.4);
  return (
    flag(40, 74, SKY) +
    flag(168, 96, PINK) +
    flag(104, 36, CHEESE) +
    podiumBlock(22, 128, 92, 212, '2', 30, r) +
    podiumBlock(148, 150, 218, 212, '3', 28, r) +
    podiumBlock(86, 90, 154, 212, '1', 36, r)
  );
};

const flourPuff = () => {
  const r = seeded(709);
  return (
    shape(blob(50, 42, 38, 26, 5, r, 1.6), CREAM, 2.6) +
    soft(blob(40, 36, 16, 8, 3, r, 0.8), '#FFFFFF', { opacity: '.7' }) +
    [
      [10, 18, 3],
      [90, 20, 2.6],
      [16, 72, 2.4],
      [86, 70, 3],
      [52, 76, 2],
    ]
      .map(([x, y, rad]) => ring(x, y, rad, CREAM, 1.6))
      .join('')
  );
};

const rollingPin = () => {
  const r = seeded(719);
  return (
    shape(box(6, 20, 36, 32, r, 10, 0.6), WOOD, 2.8) +
    shape(box(134, 20, 164, 32, r, 10, 0.6), WOOD, 2.8) +
    plate(
      drawn(
        [
          [38, 10],
          [132, 10],
          [138, 26],
          [132, 42],
          [38, 42],
          [32, 26],
        ],
        r,
        16,
        1,
      ),
      '#E2B07A',
      r,
      3,
    ) +
    line('M48,18L120,18', 3, CREAM, { opacity: '.6' }) +
    line('M60,32Q80,30 100,33', 2, WOOD, { opacity: '.5' })
  );
};

const bagMotif = () => {
  const r = seeded(727);
  return (
    [
      'M90,58Q78,46 90,36Q102,26 90,14',
      'M120,52Q108,40 120,30Q132,20 120,8',
      'M150,58Q138,46 150,36Q162,26 150,14',
    ]
      .map(d => inked(d, 6, CREAM))
      .join('') +
    plate(
      drawn(
        [
          [22, 170],
          [218, 170],
          [206, 198],
          [34, 198],
        ],
        r,
        16,
        1,
      ),
      INTRO.tray,
      r,
      4,
    ) +
    line('M38,180L202,180', 2.6, CREAM, { opacity: '.35' }) +
    bun(r, 120, 174, 150, 'smile')
  );
};

const badgeDome = (cx, base, rx, ry, r) =>
  curve(
    wobble(
      [
        ...Array.from({ length: 13 }, (_, i) => {
          const t = Math.PI + (Math.PI * i) / 12;
          return [cx + rx * Math.cos(t), base + ry * Math.sin(t)];
        }),
        [cx + rx * 0.8, base + 4],
        [cx - rx * 0.8, base + 4],
      ],
      r,
      0.8,
    ),
  );

const ovalShape = (cx, cy, rx, ry, r, amount = 0.8) =>
  curve(wobble(oval(cx, cy, rx, ry, 24), r, amount));
const seedDot = (x, y, a, color) =>
  `<ellipse cx="${x}" cy="${y}" rx="2.4" ry="1.3" transform="rotate(${a} ${x} ${y})" fill="${color}"/>`;

const SIGN_ART = {
  rundstykket: r =>
    shape(ovalShape(50, 54, 28, 18, r), '#E3A35C', 2.8) +
    line('M28,50Q50,40 72,50', 3, '#A8682F') +
    [
      [38, 60],
      [46, 64],
      [56, 61],
      [64, 57],
      [42, 47],
      [58, 45],
    ]
      .map(([x, y]) => dot(x, y, 1.3, INK))
      .join(''),
  kaiserbollen: r =>
    shape(ovalShape(50, 52, 26, 24, r), '#D9944F', 2.8) +
    Array.from({ length: 5 }, (_, k) => {
      const a = (2 * Math.PI * k) / 5 - Math.PI / 2,
        b = a + 0.6;
      return line(
        `M50,52Q${num(50 + 14 * Math.cos(b))},${num(52 + 14 * Math.sin(b))} ${num(50 + 21 * Math.cos(a))},${num(52 + 21 * Math.sin(a))}`,
        2.6,
        '#8F5426',
      );
    }).join(''),
  briochen: r =>
    shape(ovalShape(50, 60, 26, 17, r), '#E6A25C', 2.8) +
    shape(ovalShape(50, 38, 12, 11, r), '#E6A25C', 2.8) +
    line('M36,54Q42,48 50,48', 2.6, CREAM, { opacity: '.6' }),
  smoerbollen: r =>
    shape(badgeDome(50, 66, 28, 30, r), '#E08A3C', 2.8) +
    shape(box(40, 34, 60, 46, r, 10, 0.6), '#FFE27A', 2.4),
  havartien: r =>
    shape(
      drawn(
        [
          [20, 68],
          [80, 68],
          [80, 34],
        ],
        r,
        12,
        0.8,
      ),
      '#FFE08A',
      2.8,
    ) +
    dot(62, 58, 4, '#E8B94A') +
    dot(72, 48, 3, '#E8B94A') +
    dot(48, 62, 2.6, '#E8B94A'),
  vesterhavsosten: r =>
    shape(
      drawn(
        [
          [20, 66],
          [80, 66],
          [80, 32],
        ],
        r,
        12,
        0.8,
      ),
      '#F2B440',
      2.8,
    ) +
    shape(box(20, 66, 80, 73, r, 12, 0.6), '#C97A1C', 2.4) +
    [
      [60, 56],
      [70, 46],
      [50, 60],
      [74, 58],
    ]
      .map(([x, y]) => sparkle(x, y, 3, CREAM, 1))
      .join(''),
  kardemommebollen: r =>
    inked('M50,52Q50,42 60,44Q70,48 66,60Q60,72 46,70Q30,66 32,50Q36,32 56,32', 8, '#C98A4A') +
    [
      [44, 40],
      [62, 54],
      [40, 62],
      [56, 66],
    ]
      .map(([x, y]) => dot(x, y, 1.6, CREAM))
      .join(''),
  hveden: r =>
    line('M50,82L50,22', 3, '#B47A3E') +
    [30, 42, 54, 66]
      .map(
        y =>
          shape(ovalShape(43, y, 6, 3.4, r, 0.3), CHEESE, 1.6, {
            transform: `rotate(35 43 ${y})`,
          }) +
          shape(ovalShape(57, y, 6, 3.4, r, 0.3), CHEESE, 1.6, {
            transform: `rotate(-35 57 ${y})`,
          }),
      )
      .join('') +
    shape(ovalShape(50, 20, 3.4, 6, r, 0.3), CHEESE, 1.6),
  skolebollen: r =>
    shape(badgeDome(50, 68, 28, 32, r), '#E6A25C', 2.8) +
    shape(badgeDome(50, 54, 25, 18, r), '#6B3E26', 2.4) +
    ring(50, 44, 6, '#FFE08A', 2) +
    [
      [34, 48],
      [40, 40],
      [62, 40],
      [66, 50],
      [56, 52],
      [44, 52],
    ]
      .map(([x, y]) => dot(x, y, 1.5, CREAM))
      .join(''),
  fiberbollen: r =>
    shape(badgeDome(50, 66, 28, 30, r), '#A9744A', 2.8) +
    [
      [36, 52, 20, CREAM],
      [46, 44, -30, '#4A3022'],
      [56, 52, 40, CREAM],
      [64, 46, -10, '#4A3022'],
      [42, 58, 70, '#4A3022'],
      [52, 38, 10, CREAM],
      [60, 60, -40, CREAM],
      [30, 60, 30, '#4A3022'],
    ]
      .map(([x, y, a, c]) => seedDot(x, y, a, c))
      .join(''),
  tebirkesen: r =>
    shape(box(24, 38, 76, 66, r, 12, 1), '#E8B070', 2.8) +
    line('M28,52L72,52', 2, '#B47A3E', { opacity: '.6' }) +
    [32, 40, 48, 56, 64].map(x => dot(x, 44, 1.3, INK) + dot(x + 4, 59, 1.3, INK)).join(''),
  cheddarbollen: r =>
    shape(badgeDome(50, 68, 28, 32, r), '#E08A3C', 2.8) +
    shape(
      curve(
        wobble(
          [
            [24, 50],
            [36, 42],
            [50, 39],
            [64, 42],
            [76, 50],
            [72, 58],
            [66, 52],
            [60, 62],
            [54, 54],
            [46, 60],
            [40, 53],
            [30, 58],
          ],
          r,
          0.6,
        ),
      ),
      '#E8952A',
      2.4,
    ),
};

const SIGN_GROUNDS = ['#FFB43F', '#F9D7B5', '#FFE9A8', '#F4B9A0', '#E8D3A8', '#FFC9A3'];
const signBadge = (id, i) => {
  const r = seeded(733 + i * 6);
  return (
    ring(50, 50, 43, SIGN_GROUNDS[i % SIGN_GROUNDS.length], 3.4) +
    line(curve(oval(50, 50, 37, 37, 24)), 2, CREAM, { opacity: '.7' }) +
    SIGN_ART[id](r)
  );
};

const arcBetween = (c, rad, from, to, through, steps) => {
  const angle = p => Math.atan2(p[1] - c[1], p[0] - c[0]),
    turn = v => ((v % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI),
    a = angle(from),
    span = turn(angle(to) - a),
    total = turn(through - a) < span ? span : span - 2 * Math.PI;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = a + (total * i) / steps;
    return [c[0] + rad * Math.cos(t), c[1] + rad * Math.sin(t)];
  });
};

const crescent = (c1, big, c2, small) => {
  const d = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]),
    ux = (c2[0] - c1[0]) / d,
    uy = (c2[1] - c1[1]) / d,
    a = (big * big - small * small + d * d) / (2 * d),
    h = Math.sqrt(big * big - a * a),
    mx = c1[0] + a * ux,
    my = c1[1] + a * uy,
    p = [mx - h * uy, my + h * ux],
    q = [mx + h * uy, my - h * ux],
    away = Math.atan2(-uy, -ux);
  return [
    ...arcBetween(c1, big, p, q, away, 28),
    ...arcBetween(c2, small, q, p, away, 22).slice(1, -1),
  ];
};

const horoskopMotif = () => {
  const r = seeded(811),
    moonShape = curve(wobble(crescent([112, 124], 84, [152, 110], 74), r, 1.2));
  return (
    plate(moonShape, CHEESE, r, 4) +
    line('M46,96Q40,130 54,164', 6, CREAM, { opacity: '.7' }) +
    line('M56,128Q64,136 72,128', 4) +
    dot(58, 146, 6, PINK, { opacity: '.8' }) +
    sparkle(178, 70, 17, CREAM, 2.8) +
    sparkle(196, 150, 11, CHEESE, 2.6) +
    sparkle(146, 196, 8, CREAM, 2.2) +
    sparkle(206, 30, 7, CHEESE, 2)
  );
};

const musicNote = () => {
  const r = seeded(821);
  return (
    line('M34,64L34,12', 9, CREAM) +
    soft('M34,12Q52,18 52,36Q48,28 34,26Z', CREAM, {
      stroke: CREAM,
      'stroke-width': 7,
      'stroke-linejoin': 'round',
    }) +
    line('M34,64L34,12', 4) +
    shape('M34,12Q52,18 52,36Q48,28 34,26Z', PINK, 2.6) +
    shape(ovalShape(23, 66, 13, 9.5, r, 0.6), PINK, 3, { transform: 'rotate(-20 23 66)' })
  );
};

const musicPair = () => {
  const r = seeded(827);
  return (
    line('M30,66L30,18M72,58L72,10', 9, CREAM) +
    soft(
      poly([
        [29, 14],
        [73, 6],
        [73, 18],
        [29, 26],
      ]),
      CREAM,
      { stroke: CREAM, 'stroke-width': 7, 'stroke-linejoin': 'round' },
    ) +
    line('M30,66L30,18M72,58L72,10', 4) +
    shape(
      poly([
        [29, 14],
        [73, 6],
        [73, 18],
        [29, 26],
      ]),
      INK,
      2,
    ) +
    shape(ovalShape(19, 68, 12, 9, r, 0.6), SKY, 3, { transform: 'rotate(-20 19 68)' }) +
    shape(ovalShape(61, 60, 12, 9, r, 0.6), SKY, 3, { transform: 'rotate(-20 61 60)' })
  );
};

const record = () =>
  ring(42, 42, 36, INTRO.vinyl, 3) +
  line(curve(oval(42, 42, 39, 39, 28)), 2.4, CREAM) +
  line(curve(oval(42, 42, 29, 29, 24)), 1.6, INTRO.groove) +
  line(curve(oval(42, 42, 22, 22, 20)), 1.6, INTRO.groove) +
  ring(42, 42, 12, CHEESE, 2.4) +
  dot(42, 42, 2.4, INK) +
  line('M16,30Q22,16 36,11', 3, CREAM, { opacity: '.45' });

const SUITS = {
  hjerter: [
    'M0,12C-16,0 -14,-12 -6,-12C-2,-12 0,-9 0,-7C0,-9 2,-12 6,-12C14,-12 16,0 0,12Z',
    INTRO.red,
  ],
  spar: [
    'M0,-12C-16,0 -14,10 -6,10C-2,10 0,7 0,5C0,7 2,10 6,10C14,10 16,0 0,-12ZM0,4L-5,14L5,14Z',
    INK,
  ],
};

const cardSuit = (kind, x, y, s, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${shape(SUITS[kind][0], SUITS[kind][1], num(2.4 / s))}</g>`;

const introCard = (kind, seed) => {
  const r = seeded(seed);
  return (
    plate(box(6, 6, 64, 92, r, 16, 1), CREAM, r) +
    cardSuit(kind, 35, 50, 1.5) +
    cardSuit(kind, 16, 18, 0.5) +
    cardSuit(kind, 54, 80, 0.5, 180)
  );
};

const chip = color =>
  ring(40, 40, 34, color, 3.2) +
  Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI * k) / 3;
    return line(
      `M${num(40 + 24 * Math.cos(a))},${num(40 + 24 * Math.sin(a))}L${num(40 + 32 * Math.cos(a))},${num(40 + 32 * Math.sin(a))}`,
      7,
      CREAM,
    );
  }).join('') +
  ring(40, 40, 18, color, 2.4) +
  line(curve(oval(40, 40, 13, 13, 18)), 1.8, CREAM, { 'stroke-dasharray': '4 4' }) +
  sparkle(40, 40, 7, CREAM, 1.6);

const envelope = () => {
  const r = seeded(853);
  return (
    plate(box(6, 8, 90, 62, r, 18, 1), PAPER, r) +
    line('M9,12L48,40L87,12', 2.6) +
    line('M9,60L36,32M87,60L60,32', 2, INK, { opacity: '.3' }) +
    ring(48, 40, 7, CHEESE, 2.2) +
    shape(box(70, 16, 84, 28, r, 8, 0.4), SKY, 1.8)
  );
};

const INTROS = [
  ['boersen-pil-op', 100, 100, () => introArrow(true, INTRO.green, 601)],
  ['boersen-pil-ned', 100, 100, () => introArrow(false, INTRO.red, 607)],
  ['boersen-tal', 124, 64, tickerChip],
  ['boersen-tape', 480, 64, tickerTape],
  ['boersen-motiv', 240, 240, boersenMotif],
  ['galaksen-streg', 24, 240, galaksenStreak],
  ['galaksen-ring', 140, 80, galaksenRing],
  ['galaksen-stjerne', 60, 60, () => sparkle(30, 30, 24, CHEESE, 2.6)],
  ['galaksen-motiv', 240, 240, galaksenMotif],
  ['indeks-linje', 480, 200, indeksLine],
  ['indeks-bolle', 100, 90, () => bun(seeded(647), 50, 84, 84, 'grin')],
  ['indeks-tal', 110, 56, indeksTag],
  ['indeks-motiv', 240, 240, indeksMotif],
  ['regnskab-kvittering', 72, 112, receipt],
  ['regnskab-moent', 80, 80, kroneCoin],
  ['regnskab-tikrone', 80, 80, tenCoin],
  ['regnskab-motiv', 240, 240, regnskabMotif],
  ['bydel-vimpel-a', 64, 96, () => introPennant(SKY, 683)],
  ['bydel-vimpel-b', 64, 96, () => introPennant(PINK, 685)],
  ['bydel-vimpel-c', 64, 96, () => introPennant(LEAF, 687)],
  ['bydel-konfetti', 100, 100, confetti],
  ['bydel-podie', 100, 100, podiumParticle],
  ['bydel-motiv', 240, 240, bydelMotif],
  ['bag-mel', 100, 84, flourPuff],
  ['bag-bolle', 100, 90, () => bun(seeded(713), 50, 84, 84, 'smile')],
  ['bag-kagerulle', 170, 52, rollingPin],
  ['bag-motiv', 240, 240, bagMotif],
  ...Object.keys(SIGN_ART).map((id, i) => [
    `horoskop-tegn-${id}`,
    100,
    100,
    () => signBadge(id, i),
  ]),
  ['horoskop-stjerne', 40, 40, () => sparkle(20, 20, 15, CHEESE, 2.2)],
  ['horoskop-motiv', 240, 240, horoskopMotif],
  ['teket-node', 60, 84, musicNote],
  ['teket-noder', 90, 84, musicPair],
  ['teket-plade', 84, 84, record],
  ['kasino-kort-hjerter', 72, 100, () => introCard('hjerter', 839)],
  ['kasino-kort-spar', 72, 100, () => introCard('spar', 841)],
  ['kasino-jeton-roed', 80, 80, () => chip(INTRO.red)],
  ['kasino-jeton-blaa', 80, 80, () => chip(SKY)],
  ['kiosk-brev', 100, 72, envelope],
];

const OPEN = new Set(['park', 'h-borg', 'h-kiosk', 'hus-horoskop', 'skygge', 'h-skyggeborg']);
const symbol = (id, w, h, content) =>
  `<symbol id="${id}"${OPEN.has(id) ? ' overflow="visible"' : ''} viewBox="0 0 ${w} ${h}">${content}</symbol>`;

const kit = () => ({
  INK,
  CREAM,
  PAPER,
  CHEESE,
  ORANGE,
  ORANGE_DARK,
  SKY,
  PINK,
  SALMON,
  NAVY,
  DEEP,
  BARK,
  WOOD,
  TILE,
  SLATE,
  PLUM,
  LILAC,
  LEAF,
  CRUST,
  num,
  seeded,
  curve,
  densify,
  wobble,
  oval,
  star,
  drawn,
  box,
  poly,
  shape,
  soft,
  line,
  dot,
  ring,
  sparkle,
  plate,
  snowCap,
  bulbs,
  puff,
  piece,
  bun,
  smallBun,
  wall,
  cornice,
  windowFrame,
  door,
  board,
  sign,
  lights,
  awning,
  ticker,
  shelves,
  chart,
  tags,
  planet,
  crystal,
  scoreboard,
  facadeStars,
  vane,
  scales,
  mirrorBall,
  tekWindow,
  vinylDisc,
  beam,
});

const drawHost = (id, w, h, draw, open = false) => {
  if (open) OPEN.add(`hus-${id}`);
  pieceHost = { id, w, h, open };
  const content = draw();
  pieceHost = null;
  return content;
};

const parts = houses.map(house => {
  const H = 400 + house.roof + house.head;
  return {
    id: house.id,
    H,
    svg: symbol(
      `hus-${house.id}`,
      320,
      H,
      drawHost(
        house.id,
        320,
        H,
        () => house.draw(seeded(house.seed), house.roof + house.head),
        Boolean(house.side),
      ),
    ),
  };
});

const extraParts = extraHouses.map(house => {
  const H = 400 + house.roof + house.head;
  if (house.side) OPEN.add(house.id2);
  return {
    id: house.id,
    H,
    svg: symbol(
      house.id2,
      320,
      H,
      drawHost(
        house.id,
        320,
        H,
        () => house.draw(seeded(house.seed), house.roof + house.head),
        Boolean(house.side),
      ),
    ),
  };
});

const castleArt = drawHost('borg', 960, 760, castle);
const kioskArt = drawHost('kiosk', 240, 420, kiosk);

const UNUSED = new Set(['gaet', 'smag', 'spoerg']);
const sprite = `<svg xmlns="http://www.w3.org/2000/svg">${[
  ...parts.filter(p => !UNUSED.has(p.id)).map(p => p.svg),
  symbol('lygte', 60, 260, lamp()),
  symbol('cykel', 160, 100, bike()),
  symbol('baenk', 160, 90, bench()),
  symbol('pullert', 30, 70, bollard()),
  symbol('postkasse', 60, 120, mailbox()),
  symbol('gran', 120, 180, spruce()),
  symbol('sky-1', 200, 90, cloud(5)),
  symbol('sky-2', 200, 90, cloud(9)),
  symbol('sol', 120, 120, sun()),
  symbol('maane', 100, 100, moon()),
  symbol('skyline', 1600, 320, skyline()),
  symbol('bollenaut', 140, 150, bollenaut()),
  symbol('ben', 34, 50, leg()),
  symbol('doerblad', 64, 200, leaf()),
  symbol('h-borg', 960, 760, castleArt),
  ...extraParts.map(p => p.svg),
  symbol('h-kiosk', 240, 420, kioskArt),
  symbol('wimpel', 24, 32, pennantFlag()),
  symbol('festhat', 30, 44, partyHat()),
  symbol('fyrvaerk-a', 160, 160, burstA()),
  symbol('fyrvaerk-b', 160, 160, burstB()),
  symbol('tonde', 120, 150, catBarrel()),
  symbol('fastelavnsbolle', 40, 34, lentenBun()),
  symbol('fastelavnsris', 70, 150, lentenTwigs()),
  symbol('paaskelilje', 50, 90, daffodil(false)),
  symbol('paaskelilje-lukket', 50, 90, daffodil(true)),
  symbol('paaskeaeg', 28, 36, easterEgg()),
  symbol('baal', 170, 150, bonfire()),
  symbol('baal-ild', 170, 150, bonfireFlames()),
  symbol('gnist', 10, 10, spark()),
  symbol('taeller', 120, 160, taellerFigure()),
  symbol('herold', 120, 160, heroldFigure()),
  symbol('bom', 240, 160, barrierParts().post + '<g class="arm">' + barrierParts().arm + '</g>'),
  symbol('bom-post', 240, 160, barrierParts().post),
  symbol('bom-arm', 240, 160, barrierParts().arm),
  symbol('ostskive', 48, 48, cheeseSlice()),
  symbol('holger', 120, 160, holgerFigure()),
  symbol('lulu', 120, 160, luluFigure()),
  symbol('vogter', 120, 160, vogterFigure()),
  symbol('due', 40, 32, pigeon()),
  symbol('park', 600, 420, drawHost('park', 600, 420, parkScene)),
  symbol('borg-have', 320, 300, castleGrounds()),
  symbol('skygge', 900, 420, drawHost('skygge', 900, 420, netherScene)),
  symbol('h-skyggeborg', 960, 760, drawHost('skyggeborg', 960, 760, darkCastle)),
  symbol('afgrund', 1200, 420, drawHost('afgrund', 1200, 420, abyssScene)),
  symbol('flugt-skilt', 140, 220, abyssSign()),
  symbol('gejser', 160, 420, drawHost('gejser', 160, 420, geyser)),
  ...pieces.map(p => {
    const id = `tp-${p.host.id}-${p.name}`;
    if (p.host.open) OPEN.add(id);
    return p.box && p.box.up
      ? `<symbol id="${id}"${OPEN.has(id) ? ' overflow="visible"' : ''} viewBox="0 ${-p.box.up} ${p.host.w} ${p.host.h + p.box.up}">${p.content}</symbol>`
      : symbol(
          id,
          p.box && p.box.w ? p.box.w : p.host.w,
          p.box && p.box.h ? p.box.h : p.host.h,
          p.content,
        );
  }),
  ...[...HATS, ...SEA_HATS].map(
    hat => `<symbol id="hat-${hat.id}" viewBox="0 -70 140 220">${hat.draw()}</symbol>`,
  ),
  ...INTROS.map(([id, w, h, draw]) => symbol(`intro-${id}`, w, h, draw())),
].join('')}</svg>\n`;

if (require.main === module) {
  fs.writeFileSync(OUT, sprite);
  console.log(path.basename(OUT), sprite.length, 'bytes');
  for (const p of [...parts, ...extraParts]) console.log(p.id, p.H, (p.H / 320).toFixed(4));
  console.log(pieces.map(p => `tp-${p.host.id}-${p.name}`).join(' '));
  for (const house of [...houses, ...extraHouses])
    if (house.side) console.log(house.id, 'side', house.side);
  for (const p of pieces)
    if (p.box && (p.box.o || p.box.at))
      console.log(
        `${p.host.id}-${p.name}`,
        p.box.o ? 'o' : 'at',
        (p.box.o || p.box.at).map(num).join(','),
        p.box.up ? 'op' : p.box.w ? `strip ${p.box.w}x${p.box.h}` : '',
      );
}

module.exports = {
  INK,
  CREAM,
  PAPER,
  CHEESE,
  ORANGE,
  ORANGE_DARK,
  BARK,
  WOOD,
  PLUM,
  LILAC,
  CRUST,
  RED,
  EMBER,
  DUSK_DEEP,
  DUSK_ROCK,
  DUSK_WALL,
  ABYSS_ROCK,
  ABYSS_DEEP,
  ABYSS_FAR,
  ABYSS_HOLE,
  ABYSS_STONE,
  ABYSS_EDGE,
  FONDUE_HOT,
  GLOW,
  num,
  seeded,
  pt,
  curve,
  densify,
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
  sparkle,
  plate,
  blob,
  poly,
  bun,
  glowLine,
  ember,
  deadTree,
  stalagmite,
  fondueJet,
  bat,
  cheeseSlice,
  HAT,
  HATS,
  SEA,
  SEA_HATS,
};
