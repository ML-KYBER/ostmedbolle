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
  OUT = path.join(__dirname, '..', 'coming-soon', 'assets', 'gade.svg');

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
    .map(([x, y], i) =>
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
        line(`M260,${num(y1)}L260,${num(y1 - 26)}M240,${num(y1)}L248,${num(y1 - 20)}M280,${num(y1)}L272,${num(y1 - 20)}`, 2.4)
      : '') +
    shape(box(228, y1, 292, y2, random, 30, 1.4), 'var(--entre, #2A1C14)', 3.4) +
    soft(`M236,${num(y1 + 8)}L284,${num(y1 + 8)}L284,${num(y2)}L236,${num(y2)}Z`, 'var(--entre-lys, #4A3324)', {
      opacity: '.8',
    })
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

const board = (random, top) => plate(box(36, top + 302, 214, top + 388, random, 26, 1.3), CREAM, random);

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
    shape(drawn([[2, top + 4], peak, [318, top + 4]], random, 26, 1.8), `var(--tag, ${color})`, 3.6) +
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
    (hole ? ring(160, top - h + 42, 17, 'var(--glas, #DDEFF8)', 3.2) + line(`M160,${num(top - h + 25)}L160,${num(top - h + 59)}M143,${num(top - h + 42)}L177,${num(top - h + 42)}`, 2.4) : '')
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
      line(`M160,${num(top - 46)}L160,${num(top - 60)}M160,${num(top - 46)}L170,${num(top - 40)}`, 3.2) +
      dot(160, top - 46, 2.6, INK)
    : sparkle(160, top - 50, 12, CHEESE, 2.8));

const crenel = (random, top, h, color) => {
  const pts = [[12, top + 4]];
  for (let i = 0; i < 7; i++) {
    const x = 12 + (i * 296) / 7;
    pts.push([x, top - h + 24], [x + 296 / 14, top - h + 24], [x + 296 / 14, top - h], [x + 296 / 7, top - h]);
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
    shape(curve(wobble([...pts, [272, base], [48, base]], random, 1.6)), `var(--tag, ${color})`, 3.6) +
    soft(`M150,${num(base - ry + 6)}L172,${num(base - ry + 6)}L176,${num(base)}L146,${num(base)}Z`, INK, {
      opacity: '.55',
    }) +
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
  [60, 84, 108, 132, 156].map((x, i) => {
    const hgt = 28 + i * 18,
      y = top + 276 - hgt;
    return shape(`M${x},${num(y)}L${x + 18},${num(y)}L${x + 18},${num(top + 276)}L${x},${num(top + 276)}Z`, i % 2 ? CHEESE : ORANGE, 2.6);
  }).join('') + line(`M50,${num(top + 276)}L190,${num(top + 276)}`, 3);

const ticker = top =>
  line(`M44,${num(top + 212)}L206,${num(top + 212)}M44,${num(top + 250)}L206,${num(top + 250)}`, 1.8, INK, { opacity: '.25' }) +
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
  line(`M44,${num(top + 214)}L206,${num(top + 214)}M44,${num(top + 268)}L206,${num(top + 268)}`, 4, WOOD) +
  [68, 118, 168].map(x => smallBun(random, x, top + 212, 40)).join('') +
  [68, 118, 168].map(x => smallBun(random, x, top + 266, 40)).join('') +
  soft(`M44,${num(top + 230)}L206,${num(top + 230)}L206,${num(top + 262)}L44,${num(top + 262)}Z`, '#FFD36A', {
    opacity: '.35',
  });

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
        line(`M${x - 8},${num(top + len + 22)}L${x + 8},${num(top + len + 22)}M${x - 8},${num(top + len + 30)}L${x + 4},${num(top + len + 30)}`, 2, INK, { opacity: '.5' }),
    )
    .join('') + shape(box(52, top + 254, 198, top + 282, random, 10, 1.2), WOOD, 2.6) + line(`M70,${num(top + 254)}L70,${num(top + 282)}M125,${num(top + 254)}L125,${num(top + 282)}M180,${num(top + 254)}L180,${num(top + 282)}`, 2, INK, { opacity: '.5' });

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
  line(`M80,${num(top + 163)}L100,${num(top + 163)}M150,${num(top + 163)}L170,${num(top + 163)}`, 4, ORANGE) +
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
  line(curve([[110, top + 214], [118, top + 206], [128, top + 205]], false), 3.4, '#FFFFFF') +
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
      .map(([x, y]) => line(`M${num(c[0])},${num(c[1])}L${num(x)},${num(y)}`, 2, INK, { opacity: '.3' }))
      .join('') +
    shape(curve(dots), ORANGE, 3, { 'fill-opacity': '.55' }) +
    [
      [78, top + 268, PINK],
      [125, top + 272, SKY],
      [172, top + 268, CHEESE],
    ]
      .map(
        ([x, y, col]) =>
          shape(`M${x - 13},${num(y)}L${x + 13},${num(y)}L${x + 10},${num(y + 16)}L${x - 10},${num(y + 16)}Z`, col, 2.6) +
          line(`M${x + 13},${num(y + 4)}A6,6 0 0 1 ${x + 13},${num(y + 12)}`, 2.6),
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
    .map(([x, y], i) => (i === 2 ? sparkle(x, y, 9, CHEESE, 2.2) : dot(x, y, 4, i % 2 ? SKY : PINK, { opacity: '.9' })))
    .join('');

const wreath = top =>
  ring(260, top + 246, 15, 'none', 7) +
  `<circle cx="260" cy="${num(top + 246)}" r="15" fill="none" stroke="${LEAF}" stroke-width="4.4"/>` +
  dot(250, top + 236, 3, ORANGE_DARK) +
  dot(272, top + 250, 3, ORANGE_DARK) +
  dot(256, top + 260, 3, CHEESE) +
  shape(`M254,${num(top + 230)}L266,${num(top + 230)}L262,${num(top + 238)}L258,${num(top + 238)}Z`, PINK, 2);

const bell = (random, top) =>
  line(`M212,${num(top + 206)}L212,${num(top + 230)}M212,${num(top + 206)}L226,${num(top + 206)}`, 3.6) +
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
  sparkle(48, top + 60, 5) + sparkle(276, top + 160, 5) + dot(30, top + 230, 2.2, CREAM) + dot(300, top + 60, 2.2, CREAM) + sparkle(24, top + 330, 4);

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
  return shape(box(8, 10, 22, 68, r, 8, 1), '#6B5A4C', 3) + shape(curve(wobble(oval(15, 10, 8, 5, 14), r, 0.6)), '#6B5A4C', 3) + line('M8,28L22,28', 3, CREAM, { opacity: '.8' });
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
  push([0, 240], [40, 240], [60, 200], [80, 240], [120, 240], [120, 210], [150, 180], [180, 210], [180, 240]);
  push([210, 240], [210, 130], [214, 122], [262, 122], [266, 130], [266, 240]);
  push([300, 240], [300, 200], [330, 170], [360, 200], [360, 240], [400, 240], [400, 220], [430, 190], [460, 220], [460, 240]);
  push([520, 240], [520, 160], [540, 160], [545, 150], [560, 160], [580, 160], [580, 240]);
  push([640, 240], [640, 200], [690, 200], [700, 150], [706, 150], [708, 60], [712, 30], [716, 60], [718, 150], [724, 150], [734, 200], [780, 200], [780, 240]);
  push([840, 240], [840, 220], [870, 190], [900, 220], [900, 240], [940, 240], [940, 215], [970, 185], [1000, 215], [1000, 240]);
  push([1040, 240], [1040, 190], [1050, 150], [1080, 120], [1120, 108], [1160, 120], [1190, 150], [1200, 190], [1200, 240]);
  push([1260, 240], [1260, 200], [1300, 200], [1300, 240], [1330, 240], [1330, 120], [1336, 112], [1358, 112], [1364, 120], [1364, 100], [1372, 60], [1380, 100], [1380, 240]);
  push([1430, 240], [1430, 160], [1434, 160], [1434, 240], [1480, 240], [1480, 140], [1600, 110], [1600, 150], [1486, 170], [1486, 240]);
  push([1600, 240], [1600, 320]);
  return (
    `<path d="${curve(wobble(densify(pts, 30), r, 1.4))}" fill="var(--silhuet, #B9C8D6)"/>` +
    line('M708,60L712,70M710,90L714,100M708,120L712,130', 2.2, 'var(--silhuet-kant, #8FA3B6)') +
    soft('M1050,150L1190,150L1190,160L1050,160Z', 'var(--silhuet-kant, #8FA3B6)', { opacity: '.5' }) +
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
    line(curve([[26, 64], [36, 42], [56, 30]], false), 4, '#FFFFFF', { opacity: '.85' })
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

const symbol = (id, w, h, content) => `<symbol id="${id}" viewBox="0 0 ${w} ${h}">${content}</symbol>`;

const parts = houses.map(house => {
  const H = 400 + house.roof + house.head;
  return {
    id: house.id,
    H,
    svg: symbol(`hus-${house.id}`, 320, H, house.draw(seeded(house.seed), house.roof + house.head)),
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
].join('')}</svg>\n`;

fs.writeFileSync(OUT, sprite);
console.log(path.basename(OUT), sprite.length, 'bytes');
for (const p of parts) console.log(p.id, p.H, (p.H / 320).toFixed(4));
