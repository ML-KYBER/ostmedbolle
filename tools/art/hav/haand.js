'use strict';
const path = require('path');
const { execFileSync } = require('child_process');
const G = require('../gade.js');

const { INK, num, seeded, curve, wobble, oval, drawn, box, shape, soft, line, dot, bun } = G;

const C = {
  cheese: '#FFB43F',
  cheeseLight: '#FFD27A',
  cheeseShade: '#DD8A25',
  cheeseDeep: '#C97A12',
  orange: '#FF632C',
  orangeDark: '#E0501D',
  red: '#D14E32',
  redDark: '#B23F27',
  redLight: '#DE6B4C',
  cream: '#FFF9EE',
  paper: '#F9F3E8',
  trim: '#FFF6E2',
  trimShade: '#E9DCC0',
  plum: '#4A3D60',
  plumDark: '#3B2A3F',
  plumLight: '#64547F',
  leaf: '#8FCF9A',
  leafMid: '#5FA873',
  leafDark: '#3F9B6B',
  sand: '#F3DFAE',
  sandDark: '#E6CD96',
  stone: '#A9B2C4',
  stoneDark: '#97A1B6',
  stoneLight: '#C3CAD8',
  wood: '#D9A066',
  woodLight: '#E6B57F',
  woodMid: '#A86A3C',
  woodDark: '#8A5A3A',
  woodWet: '#6B442C',
  butter: '#FFE27F',
  butterLight: '#FFF0A8',
  butterShade: '#F0C84A',
  crust: '#D98A3D',
  crustLight: '#EAA552',
  crustShade: '#B9692B',
  crumb: '#F3D79E',
  seed: '#FFF6DF',
  rye: '#7A4E33',
  ryeDark: '#5C3825',
  ryeLight: '#94634A',
  rope: '#E0C08A',
  glass: '#CFEAFA',
  sky: '#74C3EF',
  sea: '#4AA4DC',
  seaDeep: '#2F86C4',
  navy: '#2F3F73',
  navyDark: '#24315C',
  iron: '#5E6573',
  ironDark: '#3F4552',
  white: '#FFFDF7',
};

const rect = (x1, y1, x2, y2) => `M${num(x1)},${num(y1)}H${num(x2)}V${num(y2)}H${num(x1)}Z`;
const move = (x, y, content, more = '') =>
  `<g transform="translate(${num(x)} ${num(y)})${more ? ` ${more}` : ''}">${content}</g>`;
const turn = (angle, x, y, content) => `<g transform="rotate(${angle} ${x} ${y})">${content}</g>`;
const faint = (d, width, opacity = 0.3, color = INK) =>
  line(d, width, color, { opacity: String(opacity) });
const tint = (d, color, opacity) => soft(d, color, { opacity: String(opacity) });

const fine = points => {
  const n = points.length,
    at = ([x, y]) => `${num(x)},${num(y)}`,
    mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M${at(mid(points[n - 1], points[0]))}`;
  for (let i = 0; i < n; i++) d += `Q${at(points[i])} ${at(mid(points[i], points[(i + 1) % n]))}`;
  return `${d}Z`;
};
const egg = (r, cx, cy, rx, ry, amount = 0.8, count = 18) =>
  fine(wobble(oval(cx, cy, rx, ry, count), r, amount));
const lump = (r, points, amount = 1) => fine(wobble(points, r, amount));

const rod = (d, width, color) => line(d, width + 5.6) + line(d, width, color);
const limb = (d, color = G.CRUST) => line(d, 8.4) + line(d, 4.6, color);
const hand = (x, y, color = G.CRUST, r = 5) =>
  dot(x, y, r, color, { stroke: INK, 'stroke-width': '2.2' });
const nail = (x, y, r = 1.7) => dot(x, y, r, INK, { opacity: '.55' });
const oblong = (x, y, rx, ry, angle, color, width = 0) =>
  `<ellipse cx="${num(x)}" cy="${num(y)}" rx="${num(rx)}" ry="${num(ry)}"${angle ? ` transform="rotate(${angle} ${num(x)} ${num(y)})"` : ''} fill="${color}"${width ? ` stroke="${INK}" stroke-width="${width}"` : ''}/>`;
const hole = (x, y, rx, ry = rx * 0.86, color = C.cheeseShade, width = 2.4) =>
  oblong(x, y, rx, ry, 0, color, width) +
  line(
    `M${num(x - rx * 0.55)},${num(y - ry * 0.25)}Q${num(x - rx * 0.3)},${num(y - ry * 0.7)} ${num(x + rx * 0.3)},${num(y - ry * 0.62)}`,
    Math.max(1.4, rx * 0.2),
    C.cheeseDeep,
  );

const planks = (r, x1, y1, x2, y2, step, tone, dark, { top = () => y1, nails = true } = {}) => {
  let fill = '',
    seams = '',
    heads = '';
  const count = Math.round((x2 - x1) / step),
    w = (x2 - x1) / count;
  for (let i = 0; i < count; i++) {
    const a = x1 + i * w,
      b = a + w;
    const striped = i % 3 === 1 || r() < 0.18;
    if (striped && i && i < count - 1)
      fill += soft(
        `M${num(a)},${num(top(a))}L${num(b)},${num(top(b))}V${num(y2)}H${num(a)}Z`,
        dark,
        {
          opacity: '.35',
        },
      );
    if (i) {
      const lean = (r() - 0.5) * 1.6;
      seams += `M${num(a)},${num(top(a) + 2)}L${num(a + lean)},${num((y1 + y2) / 2)}L${num(a)},${num(y2 - 2)}`;
    }
    if (nails)
      heads +=
        nail(a + w / 2, y2 - 9 - r() * 3) + nail(a + w / 2 + 1, Math.max(top(a), top(b)) + 9);
    if (r() < 0.4)
      seams += `M${num(a + w * 0.35)},${num(y1 + (y2 - y1) * (0.3 + r() * 0.4))}q${num(w * 0.14)},9 0,18`;
  }
  return fill + faint(seams, 1.9, 0.3) + heads;
};

const letters = new Map();
const word = (text, cx, cy, maxWidth, maxHeight, color = INK) => {
  const job = { text, cx, cy, max_w: maxWidth, max_h: maxHeight, steps: 2 },
    key = JSON.stringify(job);
  if (!letters.has(key))
    letters.set(
      key,
      JSON.parse(
        execFileSync('python3', [path.join(__dirname, '..', 'skrift.py')], {
          input: JSON.stringify([job]),
          cwd: path.join(__dirname, '..', '..', '..'),
        }),
      )[0],
    );
  return soft(letters.get(key), color);
};

const facelessBun = (r, x, y, width, mood = '') =>
  bun(r, x, y, width, mood).replace(/<ellipse[^>]*fill="#FF8FA3"[^>]*\/>/g, '');
const closedEyes = art =>
  art.replace(
    /<ellipse cx="([-\d.]+)" cy="([-\d.]+)" rx="([\d.]+)" ry="[\d.]+" fill="#2B1D14"\/><circle[^>]*\/>/g,
    (all, cx, cy, rx) =>
      line(
        `M${num(+cx - rx * 1.4)},${num(+cy - 1)}Q${cx},${num(+cy + 4)} ${num(+cx + rx * 1.4)},${num(+cy - 1)}`,
        2.4,
      ),
  );

const shoes = (r, xs, y, color, top = 112) =>
  xs.map(([from, to]) => line(`M${from},${top}L${to},${y - 14}`, 6.2)).join('') +
  xs
    .map(([, x], i) =>
      shape(
        drawn(
          i
            ? [
                [x - 9, y - 16],
                [x + 6, y - 16],
                [x + 14, y - 8],
                [x + 14, y - 2],
                [x - 10, y - 2],
              ]
            : [
                [x + 9, y - 16],
                [x - 6, y - 16],
                [x - 14, y - 8],
                [x - 14, y - 2],
                [x + 10, y - 2],
              ],
          r,
          7,
          0.6,
        ),
        color,
        2.8,
      ),
    )
    .join('');

const symbol = ([id, view, draw, open]) => {
  const content = draw().replace(/ stroke-line(cap|join)="round"/g, '');
  return {
    id,
    view,
    svg: `<symbol id="${id}"${open ? ' overflow="visible"' : ''} viewBox="${view}"><g stroke-linecap="round" stroke-linejoin="round">${content}</g></symbol>`,
  };
};

const sheet = list => {
  const symbols = list.map(symbol),
    svg = `<svg xmlns="http://www.w3.org/2000/svg">${symbols.map(s => s.svg).join('')}</svg>\n`,
    bad = svg.match(
      /NaN|undefined|<text|<script|<use|style=|filter|href|url\(|clip|Gradient|<!--/g,
    ),
    twice = symbols.map(s => s.id).filter((id, i, all) => all.indexOf(id) !== i);
  if (bad) throw new Error(`forbidden in the sheet: ${[...new Set(bad)].join()}`);
  if (twice.length) throw new Error(`the id is used twice: ${twice.join()}`);
  return { symbols, svg };
};

module.exports = {
  ...G,
  C,
  rect,
  move,
  turn,
  faint,
  tint,
  fine,
  egg,
  lump,
  rod,
  limb,
  hand,
  nail,
  oblong,
  hole,
  planks,
  word,
  facelessBun,
  closedEyes,
  shoes,
  sheet,
  seeded,
  curve,
  box,
};
