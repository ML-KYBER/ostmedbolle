'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const G = require(path.join(ROOT, 'tools/art/gade.js'));
const { CREAM, ORANGE, WOOD } = G;
const { num, seeded, box, drawn, shape, soft, line } = G;
const OUT = process.argv[2] || path.join(ROOT, 'site/assets/sperre.svg');
const SLATE = '#5A4A42',
  LAMP = '#4DA8FF',
  CONE_DARK = '#E0902A';
const tone = (name, day) => `var(--sperre-${name}, ${day})`;
const PLANK = tone('planke', CREAM),
  STRIPE = tone('stribe', ORANGE),
  LEG = tone('ben', WOOD),
  BASE = tone('fod', SLATE),
  CONE = tone('kegle', ORANGE),
  CONE_SHADE = tone('kegle-skygge', CONE_DARK);

const barricade = () => {
  const r = seeded(977);
  const leg = x =>
    line(`M${x},46L${x - 17},146M${x},46L${x + 17},146`, 11) +
    line(`M${x},46L${x - 17},145M${x},46L${x + 17},145`, 6, LEG);
  const plank = (x1, x2, y, h, n) => {
    const d = box(x1, y, x2, y + h, r, 22, 1),
      step = (x2 - x1 - 10) / n;
    return (
      shape(d, PLANK, 3.6) +
      Array.from({ length: Math.ceil(n / 2) }, (_, i) => {
        const x = x1 + 6 + i * 2 * step;
        return soft(
          `M${num(x + 8)},${y + 1}L${num(x + 8 + step)},${y + 1}L${num(x + step - 3)},${y + h - 1}L${num(x - 3)},${y + h - 1}Z`,
          STRIPE,
        );
      }).join('') +
      shape(d, 'none', 3.6)
    );
  };
  const cone = (x, base) =>
    shape(
      drawn(
        [
          [x - 15, base],
          [x - 4, base - 44],
          [x + 4, base - 44],
          [x + 15, base],
        ],
        r,
        10,
        0.6,
      ),
      CONE,
      3,
    ) +
    soft(
      drawn(
        [
          [x - 10, base - 16],
          [x - 7, base - 27],
          [x + 7, base - 27],
          [x + 10, base - 16],
        ],
        r,
        8,
        0.4,
      ),
      PLANK,
    ) +
    shape(box(x - 20, base - 4, x + 20, base + 2, r, 12, 0.5), CONE_SHADE, 2.8);
  const lamp = (x, y) =>
    shape(
      `M${x - 14},${y + 8}L${x + 14},${y + 8}L${x + 14},${y + 16}L${x - 14},${y + 16}Z`,
      BASE,
      2.8,
    ) +
    shape(
      `M${x - 12},${y + 8}Q${x - 12},${y - 9} ${x},${y - 9}Q${x + 12},${y - 9} ${x + 12},${y + 8}Z`,
      LAMP,
      2.8,
    ) +
    line(`M${x - 6},${y + 3}Q${x - 5},${y - 2} ${x - 1},${y - 3}`, 2.4, '#FFFFFF', {
      opacity: '.85',
    });
  return (
    leg(58) +
    leg(170) +
    plank(14, 214, 88, 20, 10) +
    plank(10, 218, 42, 30, 10) +
    lamp(114, 26) +
    cone(20, 147)
  );
};

const list = [['sperre', '0 0 228 152', barricade]];
const svg = `<svg xmlns="http://www.w3.org/2000/svg">${list.map(([id, view, draw]) => `<symbol id="${id}" viewBox="${view}"><g stroke-linecap="round" stroke-linejoin="round">${draw().replace(/ stroke-line(cap|join)="round"/g, '')}</g></symbol>`).join('')}</svg>\n`;
const bad = svg.match(/NaN|undefined|<text|<script|style=|filter|href|url\(|<!--/g);
if (bad) throw new Error(`forbidden in the sprite: ${bad.join()}`);
const taken = new Set(
  [
    ...fs.readFileSync(path.join(ROOT, 'site/assets/gade.svg'), 'utf8').matchAll(/id="([^"]+)"/g),
  ].map(m => m[1]),
);
if (list.some(([id]) => taken.has(id))) throw new Error('the id is taken in gade.svg');
fs.writeFileSync(OUT, svg);
console.log(svg.length, 'bytes', list.length, 'symbols');
