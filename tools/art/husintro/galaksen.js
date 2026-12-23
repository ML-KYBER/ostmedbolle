'use strict';
const H = require('./dele.js');
const { C, INK, CREAM, CHEESE, num, seeded, dot, line, soft, ring, turn, fromTown } = H;

const polar = (cx, cy, radius, angle) => [
  cx + radius * Math.cos(angle),
  cy + radius * Math.sin(angle),
];
const circle = r => `M${300 - r},300a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`;
const donut = (outer, inner, color) =>
  soft(circle(outer) + circle(inner), color, { 'fill-rule': 'evenodd' });

const tube = () => {
  const rivets = Array.from({ length: 16 }, (_, i) => {
    const [x, y] = polar(300, 300, 252, (i * Math.PI) / 8);
    return dot(x, y, 8, INK) + dot(x - 1, y - 1, 5, CHEESE);
  }).join('');
  return (
    donut(296, 176, '#2A3765') +
    donut(284, 224, '#35457D') +
    donut(212, 176, CHEESE) +
    donut(196, 188, '#FFD98A') +
    ring(300, 300, 294, 'none', 8) +
    ring(300, 300, 214, 'none', 6) +
    ring(300, 300, 177, 'none', 8) +
    rivets
  );
};
const streaks = () => {
  const r = seeded(19);
  const colors = [CREAM, CREAM, '#CFEAFA', '#FFD98A', '#FF9AC8'];
  return Array.from({ length: 54 }, (_, i) => {
    const angle = (i / 54) * 2 * Math.PI + (r() - 0.5) * 0.1;
    const from = 70 + r() * 330;
    const [x1, y1] = polar(500, 500, from, angle);
    const [x2, y2] = polar(500, 500, from + 16 + from * 0.24 * r(), angle);
    return line(
      `M${num(x1)},${num(y1)}L${num(x2)},${num(y2)}`,
      num(1.4 + (from / 400) * 2.6),
      colors[i % 5],
    );
  }).join('');
};
const stars = () => {
  const r = seeded(53);
  return (
    Array.from({ length: 110 }, () =>
      dot(r() * 1000, r() * 1000, 0.8 + r() * 1.9, r() < 0.2 ? '#FFD98A' : CREAM, {
        opacity: num(0.4 + r() * 0.6),
      }),
    ).join('') +
    Array.from({ length: 12 }, () =>
      H.sparkle(60 + r() * 880, 60 + r() * 880, 6 + r() * 6, r() < 0.4 ? CHEESE : CREAM, 1.2),
    ).join('')
  );
};
const cheeseWorld = () => {
  const r = seeded(37);
  return (
    ring(120, 120, 84, CHEESE, 6) +
    soft('M120,36A84,84 0 0 1 120,204A110,110 0 0 0 120,36Z', C.cheeseShade, { opacity: '.55' }) +
    line('M62,84Q78,58 106,52', 9, '#FFE0A6') +
    H.hole(92, 104, 15, 12) +
    H.hole(140, 142, 20, 16) +
    H.hole(90, 158, 9, 8) +
    H.hole(150, 84, 10, 8) +
    H.hole(172, 118, 7, 8) +
    ring(120, 120, 84, 'none', 6) +
    H.sparkle(214 + r(), 60, 9, CREAM, 2)
  );
};
const bunWorld = () => {
  const half = front =>
    `<path d="M-124,0A124,38 0 0 ${front ? 0 : 1} 124,0" fill="none" stroke="${INK}" stroke-width="19"/>` +
    `<path d="M-124,0A124,38 0 0 ${front ? 0 : 1} 124,0" fill="none" stroke="${CREAM}" stroke-width="10"/>`;
  const place = art => `<g transform="translate(150 134) rotate(-20)">${art}</g>`;
  return (
    place(half(false)) +
    H.facelessBun(seeded(41), 150, 196, 168, 'look') +
    place(half(true) + dot(-96, 24, 12, INK) + dot(-96, 24, 8, '#FF9AC8'))
  );
};

module.exports = [
  ['ring', '0 0 600 600', tube],
  ['streger', '0 0 1000 1000', streaks],
  ['stjerner', '0 0 1000 1000', stars],
  ['ostekloden', '0 0 240 240', cheeseWorld],
  ['bollekloden', '10 30 280 200', bunWorld],
  fromTown('saturn', 'intro-galaksen-motiv'),
];
