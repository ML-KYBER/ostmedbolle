import fs from 'node:fs';
import path from 'node:path';
import { ASSETS, outputTo } from './paths.js';

const INK = '#2B1D14';
const OUT = outputTo(path.join(ASSETS, 'kasino.svg'));

const WALL = 'var(--k-vaeg, #2E7D5B)';
const PATTERN = 'var(--k-moenster, #3B8C67)';
const CEILING = 'var(--k-loft, #1F5A41)';
const WOOD = 'var(--k-trae, #8A5A3A)';
const PANEL = 'var(--k-panel, #6E4529)';
const PANEL_LIGHT = 'var(--k-panel-lys, #7E5233)';
const SKIRTING = 'var(--k-fod, #3A2A20)';
const CARPET = 'var(--k-gulv, #B3261E)';
const CARPET_PATTERN = 'var(--k-gulv-moenster, #E0A238)';
const CURTAIN = 'var(--k-gardin, #D63A3A)';
const CURTAIN_FOLD = 'var(--k-gardin-fold, #A82A30)';
const CURTAIN_LIGHT = 'var(--k-gardin-lys, #EC6A5E)';
const GOLD = 'var(--k-guld, #FFB43F)';
const SHADE = 'var(--k-skaerm, #FFF3D6)';
const BULB = 'var(--k-paere, #FFE680)';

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
  const points = [];
  const n = corners.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [x1, y1] = corners[i];
    const [x2, y2] = corners[(i + 1) % n];
    const parts = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step));
    for (let j = 0; j < parts; j++)
      points.push([x1 + ((x2 - x1) * j) / parts, y1 + ((y2 - y1) * j) / parts]);
  }
  if (!closed) points.push(corners[n - 1]);
  return points;
};

const wobble = (points, random, amount) =>
  points.map(([x, y]) => [x + (random() - 0.5) * amount, y + (random() - 0.5) * amount]);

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

const star = (cx, cy, outer, inner, tips) =>
  Array.from({ length: tips * 2 }, (_, i) => {
    const t = (Math.PI * i) / tips - Math.PI / 2;
    const radius = i % 2 ? inner : outer;
    return [cx + radius * Math.cos(t), cy + radius * Math.sin(t)];
  });

const shape = (d, color, width = 3.4, extra = '') =>
  `<path d="${d}" fill="${color}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"${extra}/>`;

const soft = (d, color, extra = '') => `<path d="${d}" fill="${color}"${extra}/>`;

const line = (d, width, color = INK, extra = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

const ring = (x, y, r, color, width = 3) =>
  `<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${color}" stroke="${INK}" stroke-width="${width}"/>`;

const plate = (d, color, width = 3.4, offset = 4) =>
  `<g transform="translate(${offset} ${offset})">${soft(d, INK)}</g>${shape(d, color, width)}`;

function wallpaper(random) {
  let marks = '';
  const step = 120;
  for (let row = 0; row * step * 0.75 < 780; row++)
    for (let col = -1; col * step < 1920 + step; col++) {
      const x = col * step + (row % 2 ? step / 2 : 0);
      const y = 96 + row * step * 0.75;
      marks += soft(curve(wobble(star(x, y, 15, 5, 4), random, 1.5)), PATTERN);
      marks += `<circle cx="${num(x + step / 2)}" cy="${num(y)}" r="3.4" fill="${PATTERN}"/>`;
    }
  let stripes = '';
  for (let x = 60; x < 1920; x += 240)
    stripes += line(
      drawn(
        [
          [x, 70],
          [x, 770],
        ],
        random,
        40,
        2,
        false,
      ),
      3,
      PATTERN,
      ' opacity=".7"',
    );
  return stripes + marks;
}

function ceiling(random) {
  let bulbs = '';
  for (let start = -120; start < 1920; start += 240) {
    const sag = (t, x0) => [x0 + t * 240, 74 + Math.sin(Math.PI * t) * 34];
    const points = Array.from({ length: 9 }, (_, i) => sag(i / 8, start));
    bulbs += line(curve(points, false), 3);
    for (const t of [0.25, 0.5, 0.75]) {
      const [x, y] = sag(t, start);
      bulbs += line(`M${num(x)},${num(y)}L${num(x)},${num(y + 9)}`, 3);
      bulbs += ring(x, y + 17, 9, BULB, 2.6);
    }
  }
  return (
    soft(box(-20, -20, 1940, 66, random, 60, 2), CEILING) +
    line(
      drawn(
        [
          [-20, 66],
          [1940, 66],
        ],
        random,
        50,
        2,
        false,
      ),
      3.6,
    ) +
    bulbs
  );
}

function wainscot(random) {
  let panels = '';
  for (let x = 0; x < 1920; x += 240)
    panels += shape(box(x + 26, 822, x + 214, 958, random, 30, 1.6), PANEL_LIGHT, 3);
  return (
    soft(box(-20, 786, 1940, 1000, random, 60, 1), PANEL) +
    panels +
    plate(box(-20, 764, 1940, 790, random, 50, 1.4), WOOD, 3.4, 5) +
    shape(box(-20, 990, 1940, 1012, random, 60, 1.2), SKIRTING, 3.4)
  );
}

function carpet(random) {
  let marks = '';
  for (let row = 0; row < 3; row++)
    for (let x = row % 2 ? 0 : 60; x < 1980; x += 120)
      marks += soft(curve(wobble(star(x, 1036 + row * 26, 9, 3, 4), random, 1)), CARPET_PATTERN);
  return soft(box(-20, 1012, 1940, 1100, random, 60, 1), CARPET) + marks;
}

function room() {
  const random = seeded(4242);
  return (
    `<rect x="-20" y="-20" width="1960" height="1120" fill="${WALL}"/>` +
    wallpaper(random) +
    ceiling(random) +
    wainscot(random) +
    carpet(random)
  );
}

function lamp() {
  const random = seeded(77);
  const shadeCorners = [
    [40, 26],
    [80, 26],
    [106, 112],
    [14, 112],
  ];
  return (
    plate(box(46, 176, 74, 226, random, 12, 0.8), GOLD, 3, 3) +
    line('M60,182C60,160 60,150 60,128', 7) +
    line('M60,182C60,160 60,150 60,128', 3.4, GOLD) +
    ring(60, 124, 12, BULB, 3) +
    plate(drawn(shadeCorners, random, 14, 1.2), SHADE, 3.4, 4) +
    line(
      drawn(
        [
          [18, 102],
          [102, 102],
        ],
        random,
        14,
        1,
        false,
      ),
      3,
      GOLD,
    ) +
    line(
      drawn(
        [
          [38, 36],
          [82, 36],
        ],
        random,
        14,
        1,
        false,
      ),
      2.6,
      GOLD,
    )
  );
}

function curtain() {
  const random = seeded(909);
  const keep = ' vector-effect="non-scaling-stroke"';
  let folds = '';
  for (let i = 0; i < 7; i++) {
    const x = 20 + i * 56;
    const wave = (random() - 0.5) * 8;
    folds += soft(
      curve(
        [
          [x, -10],
          [x + 24, -10],
          [x + 22 + wave, 500],
          [x + 26, 1010],
          [x - 2, 1010],
          [x + 2 - wave, 500],
        ],
        true,
      ),
      CURTAIN_FOLD,
    );
    folds += line(`M${x + 40},0C${x + 44},300 ${x + 36},700 ${x + 42},960`, 3, CURTAIN_LIGHT, keep);
  }
  let fringe = '';
  for (let x = 6; x < 400; x += 12)
    fringe += line(`M${x},976L${x},${992 + (x % 24 ? 0 : 4)}`, 2, GOLD, keep);
  return (
    `<rect x="0" y="-10" width="400" height="1020" fill="${CURTAIN}"/>` +
    folds +
    `<rect x="382" y="-10" width="18" height="1020" fill="${INK}" opacity=".18"/>` +
    fringe +
    `<rect x="-4" y="954" width="408" height="22" fill="${GOLD}" stroke="${INK}" stroke-width="3"${keep}/>` +
    line('M398,-10L398,976', 3, INK, keep)
  );
}

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg">' +
  `<symbol id="rum" viewBox="0 0 1920 1080">${room()}</symbol>` +
  `<symbol id="lampe" viewBox="0 0 120 240">${lamp()}</symbol>` +
  `<symbol id="gardin" viewBox="0 0 400 1000" preserveAspectRatio="none">${curtain()}</symbol>` +
  '</svg>\n';

fs.writeFileSync(OUT, svg);
console.log(`${path.relative(process.cwd(), OUT)}: ${svg.length} bytes`);
