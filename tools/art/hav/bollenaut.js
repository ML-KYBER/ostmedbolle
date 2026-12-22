'use strict';
const H = require('./haand.js');
const { C, INK, ORANGE, seeded, drawn, box, shape, soft, line, dot, curve, facelessBun } = H;

const VIEW = '0 0 140 150',
  PACK = '#9AA8C8',
  PACK_LIGHT = '#B8C3DC',
  PACK_DARK = '#7583A6';

const back = () => {
  const r = seeded(67);
  box(98, 72, 128, 118, r, 8, 1.2);
  return (
    line('M70,30L70,10', 3.2) +
    dot(70, 8, 4.5, ORANGE, { stroke: INK, 'stroke-width': '2.4' }) +
    facelessBun(r, 70, 112, 92) +
    line('M52,72Q44,62 46,55M88,72Q96,62 94,55', 7.4) +
    line('M52,72Q44,62 46,55M88,72Q96,62 94,55', 3.4, PACK_DARK) +
    shape(
      drawn(
        [
          [60, 72],
          [62, 64],
          [78, 64],
          [80, 72],
        ],
        r,
        8,
        0.6,
      ),
      'none',
      3.2,
    ) +
    shape(box(39, 86, 50, 110, r, 9, 0.8), PACK_DARK, 2.8) +
    shape(box(90, 86, 101, 110, r, 9, 0.8), PACK_DARK, 2.8) +
    shape(box(46, 69, 94, 115, r, 10, 1.2), PACK, 3.2) +
    soft('M84,72H91Q92.500,74 92.500,78V108Q92,113 88,113.500H84Z', PACK_DARK, { opacity: '.6' }) +
    line('M51,76Q52,73 56,73H66', 2.6, PACK_LIGHT) +
    line('M48,84H92', 2.2, INK, { opacity: '.45' }) +
    shape(box(66, 80, 74, 90, r, 6, 0.4), C.cheese, 2) +
    shape(box(54, 95, 86, 110, r, 9, 0.8), PACK_LIGHT, 2.4) +
    line('M59,100H70M59,105H66', 2, INK, { opacity: '.4' }) +
    `<g class="lys">${dot(79, 102.5, 6.4, '#FF632C', { opacity: '.28' })}</g>` +
    dot(79, 102.5, 3.2, '#FF3B2E', { stroke: INK, 'stroke-width': '1.8' }) +
    dot(78, 101.5, 1, '#FFFFFF') +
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
    ) +
    line('M112,98Q106,108 98,113', 2.8, '#FFFFFF', { opacity: '.6' })
  );
};

const leg = (r, x, side) =>
  line(`M${x},108V138`, 6) +
  shape(
    drawn(
      [
        [x - 9, 134],
        [x + 9, 134],
        [x + 11 + (side > 0 ? 2 : 0), 149],
        [x - 11 - (side < 0 ? 2 : 0), 149],
      ],
      r,
      6,
      0.8,
    ),
    ORANGE,
    3,
  ) +
  line(`M${x - 5},144.500H${x + 5}`, 2, INK, { opacity: '.35' });

const legs = () => {
  const r = seeded(73);
  return `<g class="ben-v">${leg(r, 58, -1)}</g><g class="ben-h">${leg(r, 82, 1)}</g>`;
};

module.exports = [
  ['bag', VIEW, back, true],
  ['bag-ben', VIEW, legs, true],
];
