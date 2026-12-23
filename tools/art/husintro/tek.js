'use strict';
const H = require('./dele.js');
const {
  INK,
  CREAM,
  ORANGE,
  CHEESE,
  num,
  seeded,
  ring,
  dot,
  line,
  soft,
  shape,
  box,
  turn,
  fromTown,
} = H;

const arc = (radius, from, to) => {
  const at = angle => [
    300 + radius * Math.cos((angle * Math.PI) / 180),
    300 + radius * Math.sin((angle * Math.PI) / 180),
  ];
  const [x1, y1] = at(from);
  const [x2, y2] = at(to);
  return `M${num(x1)},${num(y1)}A${radius},${radius} 0 ${to - from > 180 ? 1 : 0} 1 ${num(x2)},${num(y2)}`;
};

const record = () => {
  const r = seeded(9);
  const grooves = Array.from({ length: 13 }, (_, i) => 118 + i * 13.4)
    .map((radius, i) => {
      const from = r() * 360;
      return (
        line(arc(radius, from, from + 200 + r() * 120), i % 4 === 3 ? 3 : 1.5, '#4A4066', {
          opacity: i % 4 === 3 ? '.95' : '.7',
        }) + line(arc(radius + 5, from + 90, from + 150), 1.4, '#7D6FA8', { opacity: '.55' })
      );
    })
    .join('');
  return (
    ring(300, 300, 294, '#1F1830', 9) +
    dot(300, 300, 276, '#2A2140') +
    grooves +
    line(arc(284, 200, 236), 3, '#7D6FA8') +
    ring(300, 300, 98, ORANGE, 7) +
    soft('M300,202A98,98 0 0 1 300,398Z', CHEESE) +
    line('M300,204V396', 3.4) +
    ring(300, 300, 98, 'none', 7) +
    line(arc(84, 12, 168), 3, CREAM, { opacity: '.8' }) +
    line(arc(84, 192, 348), 3, CREAM, { opacity: '.8' }) +
    H.facelessBun(seeded(41), 300, 342, 112, 'grin')
  );
};
const sector = (from, to, opacity) => {
  const at = (radius, angle) =>
    `${num(300 + radius * Math.cos((angle * Math.PI) / 180))},${num(300 + radius * Math.sin((angle * Math.PI) / 180))}`;
  return soft(
    `M${at(106, from)}L${at(274, from)}A274,274 0 0 1 ${at(274, to)}L${at(106, to)}Z`,
    '#FFFFFF',
    { opacity },
  );
};
const shine = () =>
  sector(-66, -44, '.13') +
  sector(-40, -34, '.09') +
  sector(114, 136, '.13') +
  sector(140, 146, '.09');
const arm = () => {
  const r = seeded(13);
  return (
    line('M236,64Q250,190 150,300L112,352', 25) +
    line('M236,64Q250,190 150,300L112,352', 14, CREAM) +
    line('M241,80Q250,186 158,292', 3, '#D9C7A2') +
    turn(
      35,
      104,
      364,
      shape(box(80, 340, 130, 398, r, 14, 1), CHEESE, 6) +
        line('M92,356H118M92,370H118', 4, '#C97A12') +
        shape('M96,398L105,416L114,398Z', CREAM, 5),
    ) +
    ring(236, 64, 46, '#5B4B8A', 7) +
    ring(236, 64, 27, CHEESE, 6) +
    line('M222,52Q230,44 242,46', 5, '#FFE0A6') +
    dot(236, 64, 6, INK)
  );
};

module.exports = [
  ['plade', '0 0 600 600', record],
  ['glans', '0 0 600 600', shine],
  ['arm', '60 0 240 430', arm],
  fromTown('node', 'intro-teket-node'),
  fromTown('noder', 'intro-teket-noder'),
];
