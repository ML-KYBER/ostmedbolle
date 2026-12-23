'use strict';
const H = require('./dele.js');
const { INK, CREAM, CHEESE, seeded, line, dot, soft, num } = H;

const bun = mood => () => H.facelessBun(seeded(41), 50, 86, 88, mood);
const eye = (x, y, look) =>
  `<ellipse cx="${x}" cy="${y}" rx="9" ry="12" fill="${INK}"/>` +
  dot(x - 2 + look[0], y - 4 + look[1], 3.6, '#FFFFFF');
const cheeks = () =>
  `<ellipse cx="22" cy="54" rx="10" ry="6" fill="#FFFFFF" opacity=".35"/><ellipse cx="118" cy="54" rx="10" ry="6" fill="#FFFFFF" opacity=".35"/>`;
const happy = () =>
  eye(42, 34, [3, -3]) + eye(98, 34, [3, -3]) + line('M54,56Q70,72 86,56', 5.4) + cheeks();
const squeezed = () =>
  line('M30,24L50,34L30,44M110,24L90,34L110,44', 6) +
  soft('M58,60Q70,50 82,60Q70,68 58,60Z', INK) +
  cheeks();
const falling = () =>
  eye(42, 30, [0, -4]) +
  eye(98, 30, [0, -4]) +
  `<ellipse cx="70" cy="64" rx="13" ry="15" fill="${INK}"/>` +
  soft('M61,70Q70,62 79,70Q75,78 70,78Q65,78 61,70Z', '#D14E32') +
  cheeks();
const hatch = () => {
  const r = seeded(31);
  return Array.from({ length: 12 }, (_, i) => {
    const y = 20 + i * 48 + r() * 16;
    const x = i % 2 ? 8 + r() * 14 : 66 + r() * 16;
    return line(`M${num(x)},${num(y)}h${num(9 + r() * 9)}`, 2, INK, { opacity: '.22' });
  }).join('');
};

module.exports = [
  ['bolle-a', '0 0 100 100', bun('grin')],
  ['bolle-b', '0 0 100 100', bun('smile')],
  ['glad', '0 0 140 86', happy],
  ['knib', '0 0 140 86', squeezed],
  ['fald', '0 0 140 86', falling],
  ['streger', '0 0 100 600', hatch],
  ['stjerne', '0 0 100 100', () => H.star(CHEESE)],
  ['glimt', '0 0 100 100', () => H.star(CREAM)],
];
