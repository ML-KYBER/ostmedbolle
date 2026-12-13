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

const cornice = (random, top, color) =>
  shape(box(4, top - 8, 316, top + 16, random, 30, 1.2), `var(--tag, ${color})`, 3.4);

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

const gable = (random, top, h, color, { chimney = false, smoke = false, snow = true } = {}) => {
  const peak = [160, top - h + 10];
  return (
    (chimney
      ? shape(box(236, top - h + 44, 266, top - 10, random, 24, 1.2), `var(--tag, ${color})`, 3.2) +
        (smoke
          ? [
              [252, top - h + 28, 9],
              [264, top - h + 8, 12],
              [282, top - h - 16, 15],
            ]
              .map(
                ([x, y, r]) =>
                  `<path d="${curve(wobble(oval(x, y, r * 1.2, r, 16), random, 1.4))}" fill="var(--roeg, ${CREAM})" stroke="var(--roeg-kant, ${INK})" stroke-width="2.6" opacity=".92"/>`,
              )
              .join('')
          : '')
      : '') +
    shape(
      drawn([[2, top + 4], peak, [318, top + 4]], random, 26, 1.8),
      `var(--tag, ${color})`,
      3.6,
    ) +
    (snow
      ? snowCap(
          [
            [14, top - 4],
            [160, top - h - 2],
            [306, top - 4],
            [300, top + 6],
            [160, top - h + 14],
            [20, top + 6],
          ],
          random,
        )
      : '')
  );
};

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
      line(
        `M160,${num(top - 46)}L160,${num(top - 60)}M160,${num(top - 46)}L170,${num(top - 40)}`,
        3.2,
      ) +
      dot(160, top - 46, 2.6, INK)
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
      ([x, c]) =>
        line(`M${x},${num(top - h)}L${x},${num(top - h - 70)}`, 4) +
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
    line(`M164,${num(base - ry + 30)}L246,${num(base - ry - 34)}`, 16) +
    line(`M164,${num(base - ry + 30)}L246,${num(base - ry - 34)}`, 9, CREAM) +
    line(`M234,${num(base - ry - 24)}L252,${num(base - ry - 38)}`, 6) +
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
    sparkle(68, base - 24, 7) +
    sparkle(262, base - 30, 6) +
    sparkle(96, base - ry + 30, 5) +
    dot(226, base - ry + 44, 3, CREAM)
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
    sparkle(160, top - h - 4, 12, CHEESE, 3) +
    `<path d="M104,${num(top - 52)}A20,20 0 1 1 118,${num(top - 24)}A14,14 0 1 0 104,${num(top - 52)}Z" fill="${CREAM}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
    sparkle(214, top - 48, 7) +
    sparkle(186, top - 86, 5) +
    sparkle(244, top - 86, 5)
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

const tree = (random, top) =>
  [
    [125, top + 180, 28],
    [125, top + 210, 36],
    [125, top + 242, 44],
  ]
    .map(([x, y, w]) =>
      shape(
        drawn(
          [
            [x - w, y + 28],
            [x, y - 14],
            [x + w, y + 28],
          ],
          random,
          8,
          1.2,
        ),
        LEAF,
        2.8,
      ),
    )
    .join('') +
  shape(box(117, top + 268, 133, top + 284, random, 6, 0.8), WOOD, 2.4) +
  sparkle(125, top + 166, 8, CHEESE, 2.4) +
  dot(112, top + 216, 4, ORANGE) +
  dot(140, top + 236, 4, PINK) +
  dot(118, top + 252, 4, SKY) +
  dot(136, top + 204, 3.5, CHEESE);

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

const wreath = top =>
  ring(260, top + 246, 15, 'none', 7) +
  `<circle cx="260" cy="${num(top + 246)}" r="15" fill="none" stroke="${LEAF}" stroke-width="4.4"/>` +
  dot(250, top + 236, 3, ORANGE_DARK) +
  dot(272, top + 250, 3, ORANGE_DARK) +
  dot(256, top + 260, 3, CHEESE) +
  shape(
    `M254,${num(top + 230)}L266,${num(top + 230)}L262,${num(top + 238)}L258,${num(top + 238)}Z`,
    PINK,
    2,
  );

const bell = (random, top) =>
  line(
    `M212,${num(top + 206)}L212,${num(top + 230)}M212,${num(top + 206)}L226,${num(top + 206)}`,
    3.6,
  ) +
  shape(
    drawn(
      [
        [205, top + 254],
        [219, top + 254],
        [223, top + 236],
        [219, top + 226],
        [205, top + 226],
        [201, top + 236],
      ],
      random,
      6,
      0.8,
    ),
    CHEESE,
    2.8,
  ) +
  line(`M199,${num(top + 254)}L225,${num(top + 254)}`, 3) +
  dot(212, top + 259, 3, INK);

const pilasters = (random, top) =>
  shape(box(14, top + 16, 30, top + 400, random, 34, 1), 'var(--tag, #E09A28)', 3) +
  shape(box(290, top + 16, 306, top + 400, random, 34, 1), 'var(--tag, #E09A28)', 3);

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

const houses = [
  {
    id: 'boers',
    head: 14,
    seed: 11,
    roof: 86,
    wallColor: CHEESE,
    roofColor: PAPER,
    draw: (r, top) =>
      wall(r, top, CHEESE) +
      pilasters(r, top) +
      pediment(r, top, 86, PAPER) +
      cornice(r, top, '#E09A28') +
      windowFrame(r, top, ticker(top)) +
      bell(r, top) +
      door(r, top, WOOD) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
  {
    id: 'galaksen',
    head: 30,
    seed: 23,
    roof: 140,
    wallColor: NAVY,
    roofColor: DEEP,
    draw: (r, top) =>
      wall(r, top, NAVY) +
      facadeStars(top) +
      dome(r, top, 140, DEEP) +
      cornice(r, top, DEEP) +
      windowFrame(r, top, planet(r, top)) +
      door(r, top, DEEP) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
  {
    id: 'jul',
    head: 10,
    seed: 37,
    roof: 124,
    wallColor: SALMON,
    roofColor: TILE,
    draw: (r, top) =>
      wall(r, top, SALMON) +
      gable(r, top, 124, TILE, { chimney: true }) +
      cornice(r, top, TILE) +
      windowFrame(r, top, tree(r, top)) +
      door(r, top, WOOD) +
      wreath(top) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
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
  {
    id: 'indeks',
    head: 12,
    seed: 53,
    roof: 104,
    wallColor: CREAM,
    roofColor: CREAM,
    draw: (r, top) =>
      wall(r, top, CREAM) +
      stepped(r, top, 104, CREAM) +
      cornice(r, top, '#F3E2C6') +
      windowFrame(r, top, tags(r, top)) +
      awning(r, top, CHEESE, CREAM) +
      door(r, top, WOOD) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
  {
    id: 'regnskab',
    head: 12,
    seed: 61,
    roof: 96,
    wallColor: CHEESE,
    roofColor: CHEESE,
    draw: (r, top) =>
      wall(r, top, CHEESE) +
      stepped(r, top, 96, CHEESE) +
      cornice(r, top, '#E09A28') +
      windowFrame(r, top, chart(top)) +
      door(r, top, TILE) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
  {
    id: 'bydel',
    head: 76,
    seed: 71,
    roof: 72,
    wallColor: BARK,
    roofColor: BARK,
    draw: (r, top) =>
      wall(r, top, BARK) +
      crenel(r, top, 72, BARK) +
      cornice(r, top, '#5A4032') +
      windowFrame(r, top, scoreboard(r, top)) +
      door(r, top, ORANGE_DARK, false) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
  {
    id: 'bag',
    head: 40,
    seed: 83,
    roof: 134,
    wallColor: SALMON,
    roofColor: TILE,
    draw: (r, top) =>
      wall(r, top, SALMON) +
      gable(r, top, 134, TILE, { chimney: true, smoke: true }) +
      cornice(r, top, TILE) +
      windowFrame(r, top, shelves(r, top)) +
      awning(r, top, ORANGE, CREAM) +
      door(r, top, WOOD) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
  {
    id: 'horoskop',
    head: 20,
    seed: 97,
    roof: 156,
    wallColor: SKY,
    roofColor: PLUM,
    draw: (r, top) =>
      wall(r, top, SKY) +
      tent(r, top, 156, PLUM) +
      cornice(r, top, PLUM) +
      windowFrame(r, top, crystal(r, top)) +
      door(r, top, PLUM) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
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
    dot(cx, cy, 2, CREAM)
  );
};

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
    .map(
      ([x, y], i) =>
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
    )
    .join('') +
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
  const r = seeded(131),
    doorsX = [560, 700, 840],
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
      (cx, cy) =>
        shape(
          poly([
            [cx - 12, cy - 9],
            [cx + 12, cy - 9],
            [cx + 12, cy + 5],
            [cx - 2, cy + 5],
            [cx - 8, cy + 12],
            [cx - 7, cy + 5],
            [cx - 12, cy + 5],
          ]),
          CREAM,
          2.4,
        ),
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
  const ridge = (pts, seedK) =>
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
  const mountains =
    ridge(
      [
        [470, 540],
        [520, 450],
        [562, 396],
        [606, 450],
        [650, 520],
      ],
      1,
    ) +
    ridge(
      [
        [760, 540],
        [800, 440],
        [838, 372],
        [880, 440],
        [960, 540],
      ],
      2,
    ) +
    ridge(
      [
        [0, 540],
        [30, 470],
        [58, 420],
        [90, 500],
        [100, 560],
      ],
      3,
    );
  const hill =
    shape(
      drawn(
        [
          [0, 760],
          [0, 640],
          [30, 596],
          [78, 584],
          [100, 640],
          [112, 760],
        ],
        r,
        24,
        2,
      ),
      LEAF,
      3.4,
    ) +
    line('M8,650L36,618L84,612M12,686L52,648L100,650M16,722L64,682L106,690', 2.2, INK, {
      opacity: '.3',
    }) +
    [
      [22, 650],
      [58, 630],
    ]
      .map(
        ([x, y]) =>
          shape(
            poly([
              [x - 9, y + 20],
              [x, y - 2],
              [x + 9, y + 20],
            ]),
            '#4F9A67',
            2.4,
          ) + line(`M${x},${y + 20}L${x},${y + 26}`, 2.6),
      )
      .join('');
  const keep =
    shape(box(640, 230, 760, 520, r, 36, 1.4), `var(--mur, ${PARCH_LIGHT})`, 3.6) +
    shade(700, 230, 760, 520, r) +
    crease(700, 232, 518) +
    streets(r, 646, 250, 754, 510, 0.14) +
    patch(r, 664, 450, 18, 28, LEAF, 0.4) +
    patch(r, 738, 470, 14, 22, SKY, 0.5) +
    archWin(r, 672, 270, 34, 68) +
    archWin(r, 728, 270, 34, 68) +
    ring(700, 410, 24, 'var(--glas, #DDEFF8)', 3.4) +
    line('M700,386L700,434M676,410L724,410', 2.2) +
    shape(box(634, 222, 766, 240, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
    spire(r, 700, 224, 78, 112, ORANGE_DARK) +
    line('M700,112L700,96', 4) +
    pin(700, 98, 14, ORANGE);
  const rightTower =
    shape(box(888, 330, 952, 520, r, 36, 1.2), `var(--mur, ${PARCH})`, 3.6) +
    shade(922, 330, 952, 520, r, 0.1) +
    archWin(r, 920, 372, 24, 50) +
    shape(box(882, 322, 958, 338, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
    spire(r, 920, 326, 50, 84, PLUM) +
    pin(920, 244, 10, CHEESE);
  const hall =
    shape(box(500, 500, 960, 760, r, 40, 1.8), `var(--mur, ${PARCH})`, 3.6) +
    shade(655, 500, 805, 760, r) +
    shade(805, 500, 960, 760, r, 0.12) +
    crease(655, 502, 758) +
    crease(805, 502, 758) +
    streets(r, 510, 508, 950, 750, 0.15) +
    patch(r, 926, 700, 44, 34, SKY, 0.5) +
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
    pin(cx, 312, 10, pinColor);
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
          [664, 532],
          [612, 550],
          [566, 532],
          [530, 552],
        ],
        false,
      ),
      4.4,
      RED,
      { 'stroke-dasharray': '0.1 10' },
    ) +
    line('M522,544L538,560M538,544L522,560', 5, INK) +
    line('M522,544L538,560M538,544L522,560', 2.6, RED) +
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
    pin(300, 538, 11, ORANGE) +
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
    pin(460, 128, 11, ORANGE);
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
    lightsRow([516, 556, 596, 636, 676, 716, 756, 796, 836, 876, 916, 950], 522);
  return (
    back +
    mountains +
    hill +
    keep +
    rightTower +
    hall +
    hallTop +
    turret(630, LEAF, CHEESE) +
    turret(770, SKY, ORANGE) +
    route +
    doorsX.map((cx, i) => doorAt(cx, i)).join('') +
    towerA +
    towerB +
    gatehouse +
    gateTop +
    pennants +
    garland +
    ground +
    bridgeAndMoat(r) +
    drawbridge(r) +
    banner
  );
};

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

const speaker = (random, x1, y1, x2, y2) => {
  const w = x2 - x1,
    cx = (x1 + x2) / 2;
  return (
    shape(box(x1, y1, x2, y2, random, 16, 1.2), '#2B2342', 3.4) +
    ring(cx, y1 + w * 0.42, w * 0.3, '#4A3F6B', 3) +
    dot(cx, y1 + w * 0.42, w * 0.1, INK) +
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
    vinyl(160, top + 2, 72, ORANGE, random) +
    speaker(random, 14, top - 92, 76, top + 4) +
    speaker(random, 244, top - 92, 306, top + 4) +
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
    `<g class="lys">${beam(48, top - 108, 11, 86, 62, PINK)}${beam(48, top - 108, 9, 76, 36, SKY)}${beam(272, top - 108, 11, 86, -62, CHEESE)}${beam(272, top - 108, 9, 76, -36, PINK)}</g>`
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
        `<circle cx="${num(cx(i))}" cy="${num(y2 + 11)}" r="4.4" fill="var(--lys, #FFF3D6)" stroke="${INK}" stroke-width="1.6"/>`,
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
      ([x, y]) =>
        `<circle cx="${x}" cy="${num(y)}" r="4.4" fill="var(--lys, #FFF3D6)" stroke="${INK}" stroke-width="1.6"/>`,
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
  return (
    shape(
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
    ) +
    frame(xs[0], bun(r, xs[0] + ww / 2, wy + wh - 6, 40, 'smile')) +
    frame(xs[1], cheeseWedge(xs[1])) +
    frame(xs[2], bun(r, xs[2] + ww / 2, wy + wh - 6, 40, 'smile'))
  );
};

const redAwning = (random, top) => awning(random, top, RED, CREAM);

const kasinoPilasters = (random, top) =>
  shape(box(14, top + 16, 30, top + 400, random, 34, 1), `var(--tag, ${CHEESE})`, 3) +
  shape(box(290, top + 16, 306, top + 400, random, 34, 1), `var(--tag, ${CHEESE})`, 3);

const tekWalls = (random, top) =>
  wall(random, top, PLUM) +
  soft(box(12, top + 290, 308, top + 400, random, 40, 0.6), INK, { opacity: '.12' });

const extraHouses = [
  {
    id: 'tek',
    id2: 'h-tek',
    head: 40,
    seed: 131,
    roof: 120,
    draw: (r, top) =>
      tekRoof(r, top) +
      tekWalls(r, top) +
      cornice(r, top, '#3A2C5E') +
      line(`M10,${num(top + 4)}L310,${num(top + 4)}`, 4, PINK, { opacity: '.9' }) +
      windowFrame(r, top, tekWindow(r, top)) +
      mirrorBall(260, top + 150, 24) +
      door(r, top, WOOD, false) +
      lights(r, top) +
      board(r, top) +
      neonFrame(r, top),
  },
  {
    id: 'kasino',
    id2: 'h-kasino',
    head: 30,
    seed: 137,
    roof: 130,
    draw: (r, top) =>
      casinoRoof(r, top) +
      wall(r, top, FELT) +
      kasinoPilasters(r, top) +
      cornice(r, top, FELT_DARK) +
      windowFrame(r, top, casinoWindow(r, top)) +
      redAwning(r, top) +
      door(r, top, RED, false) +
      ropeRunner(top) +
      stanchion(222, top) +
      stanchion(298, top) +
      slotWindows(top) +
      casinoBulbs(r, top) +
      lights(r, top) +
      board(r, top) +
      sign(r, top),
  },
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

const paper = (random, x, y, w, h, turn, mark) =>
  `<g transform="rotate(${turn} ${num(x + w / 2)} ${num(y + h / 2)})">` +
  shape(box(x, y, x + w, y + h, random, 12, 0.6), CREAM, 2.4) +
  shape(box(x + 4, y + 4, x + w - 4, y + 4 + h * 0.22, random, 10, 0.4), mark, 1.8) +
  line(
    `M${x + 5},${num(y + h * 0.5)}L${x + w - 5},${num(y + h * 0.5)}M${x + 5},${num(y + h * 0.64)}L${x + w - 10},${num(y + h * 0.64)}M${x + 5},${num(y + h * 0.78)}L${x + w - 5},${num(y + h * 0.78)}`,
    1.6,
    INK,
    { opacity: '.5' },
  ) +
  '</g>';

const kioskRack = random =>
  [
    [30, 222, ORANGE],
    [58, 222, CHEESE],
    [86, 222, SKY],
    [114, 222, PINK],
    [30, 282, SKY],
    [58, 282, PINK],
    [86, 282, ORANGE],
    [114, 282, CHEESE],
  ]
    .map(([x, y, c], i) => paper(random, x, y, 24, 40, (i % 3) - 1, c))
    .join('') + line('M24,266L146,266M24,326L146,326', 4, WOOD);

const kioskHatch = random =>
  shape(box(160, 262, 230, 344, random, 20, 1.2), 'var(--entre, #2A1C14)', 3.4) +
  soft('M166,270L224,270L224,344L166,344Z', 'var(--entre-lys, #4A3324)', { opacity: '.8' }) +
  shape(box(154, 344, 236, 358, random, 20, 0.8), WOOD, 3) +
  line('M176,344L176,336M214,344L214,330', 3, INK, { opacity: '.5' }) +
  smallBun(random, 195, 340, 24) +
  shape(
    poly([
      [154, 252],
      [234, 252],
      [238, 276],
      [150, 276],
    ]),
    RED,
    3,
  ) +
  stripes(154, 252, 234, 276, 4, RED, CREAM) +
  line(
    poly([
      [154, 252],
      [234, 252],
      [238, 276],
      [150, 276],
    ]),
    3.2,
  ) +
  Array.from(
    { length: 4 },
    (_, i) =>
      `<path d="M${num(150 + i * 20)},276A10,8 0 0 0 ${num(170 + i * 20)},276Z" fill="${i % 2 ? CREAM : RED}" stroke="${INK}" stroke-width="2.6"/>`,
  ).join('');

const kiosk = () => {
  const r = seeded(173);
  return (
    spire(r, 120, 128, 116, 92, FELT, true) +
    line('M120,40L120,24', 4) +
    ring(120, 18, 8, CHEESE, 3) +
    sparkle(120, 18, 4, CREAM, 1.4) +
    shape(box(10, 124, 230, 148, r, 30, 1.2), `var(--tag, ${FELT_DARK})`, 3.4) +
    shape(box(14, 148, 226, 420, r, 40, 1.6), `var(--mur, ${SKY})`, 3.6) +
    shade(14, 148, 40, 420, r, 0.1) +
    shape(box(24, 156, 216, 200, r, 30, 1), PAPER, 3.2) +
    shape(box(24, 206, 150, 350, r, 30, 1), 'var(--glas, #DDEFF8)', 3.4) +
    kioskRack(r) +
    line('M34,214L34,240', 3, '#FFFFFF', { opacity: '.6' }) +
    shape(box(18, 350, 156, 362, r, 20, 0.8), `var(--karm, #F3E2C6)`, 3) +
    shape(box(24, 368, 150, 412, r, 30, 1), CREAM, 3) +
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

const symbol = (id, w, h, content) =>
  `<symbol id="${id}" viewBox="0 0 ${w} ${h}">${content}</symbol>`;

const parts = houses.map(house => {
  const H = 400 + house.roof + house.head;
  return {
    id: house.id,
    H,
    svg: symbol(`hus-${house.id}`, 320, H, house.draw(seeded(house.seed), house.roof + house.head)),
  };
});

const extraParts = extraHouses.map(house => {
  const H = 400 + house.roof + house.head;
  return {
    id: house.id,
    H,
    svg: symbol(house.id2, 320, H, house.draw(seeded(house.seed), house.roof + house.head)),
  };
});

const sprite = `<svg xmlns="http://www.w3.org/2000/svg">${[
  ...parts.map(p => p.svg),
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
  symbol('h-borg', 960, 760, castle()),
  ...extraParts.map(p => p.svg),
  symbol('h-kiosk', 240, 420, kiosk()),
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
].join('')}</svg>\n`;

fs.writeFileSync(OUT, sprite);
console.log(path.basename(OUT), sprite.length, 'bytes');
for (const p of [...parts, ...extraParts]) console.log(p.id, p.H, (p.H / 320).toFixed(4));
