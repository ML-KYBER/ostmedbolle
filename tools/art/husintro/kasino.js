'use strict';
const H = require('./dele.js');
const { CHEESE, seeded, drawn, shape, line, dot, ring, tint, bun, cheese, butter, cup, star } = H;

const heart = () =>
  shape(
    drawn(
      [
        [50, 86],
        [18, 54],
        [14, 34],
        [26, 18],
        [42, 20],
        [50, 32],
        [58, 20],
        [74, 18],
        [86, 34],
        [82, 54],
      ],
      seeded(5),
      14,
      1,
    ),
    '#E0403C',
    5,
  ) + line('M28,32Q26,40 30,48', 5, '#FFB0A2');
const lamp = () =>
  ring(20, 20, 14, '#FFF3C4', 4) +
  dot(16, 16, 4, '#FFFFFF') +
  tint('M8,24Q20,40 32,24Z', CHEESE, 0.5);
const burst = () =>
  Array.from({ length: 12 }, (_, i) => {
    const angle = (i * Math.PI) / 6;
    const at = radius =>
      `${H.num(100 + radius * Math.cos(angle))},${H.num(100 + radius * Math.sin(angle))}`;
    const from = i % 2 ? 74 : 68;
    const to = i % 2 ? 86 : 96;
    return line(`M${at(from)}L${at(to)}`, 9.6) + line(`M${at(from)}L${at(to)}`, 4.6, CHEESE);
  }).join('');

module.exports = [
  ['bolle', '-4 -4 108 108', () => bun('grin')],
  ['ost', '0 0 100 100', cheese],
  ['smoer', '0 0 100 100', butter],
  ['kaffe', '0 0 100 100', () => cup('#8A5A3A')],
  ['stjerne', '0 0 100 100', () => star()],
  ['hjerte', '0 0 100 100', heart],
  ['paere', '0 0 40 40', lamp],
  ['udbrud', '0 0 200 200', burst],
];
