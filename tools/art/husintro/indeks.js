'use strict';
const H = require('./dele.js');
const { C, INK, CHEESE, CREAM, seeded, box, drawn, shape, soft, line, rect, ring, dot, faint } = H;

const note = (color, picture) => () => {
  const r = seeded(color.length + color.charCodeAt(2));
  return (
    line('M70,-60V58', 4.4) +
    shape(box(8, 46, 132, 214, r, 24, 2), color, 5) +
    H.tint(rect(14, 186, 126, 208), INK, 0.1) +
    ring(70, 62, 6, CREAM, 3.4) +
    `<g transform="translate(16 62) scale(1.08)">${picture()}</g>` +
    line('M34,176H106M34,192H84', 5, INK, { opacity: '.55' })
  );
};
const plainBun = (seed, tilt) => () =>
  H.turn(
    tilt,
    50,
    50,
    H.facelessBun(seeded(seed), 50, 86, 92, ['smile', 'grin', 'look', ''][seed % 4]),
  );
const badge = () =>
  dot(107, 107, 100, `var(--pris-kant, ${INK})`) +
  dot(100, 100, 98.2, `var(--pris-fyld, ${CHEESE})`, {
    stroke: `var(--pris-kant, ${INK})`,
    'stroke-width': 3.6,
  }) +
  line('M30,78Q42,40 78,26', 7, '#FFFFFF', { opacity: '.6' }) +
  H.word('? kr.', 100, 102, 146, 84);
const cord = () =>
  line('M30,0V76', 4.4) +
  shape(
    drawn(
      [
        [14, 74],
        [46, 74],
        [52, 98],
        [40, 112],
        [20, 112],
        [8, 98],
      ],
      seeded(5),
      8,
      1,
    ),
    C.orange,
    4,
  ) +
  faint('M20,84H40', 3, 0.6, '#FFFFFF');

module.exports = [
  ['seddel-bolle', '0 0 140 220', note('#FF9AC8', () => H.bun('grin'))],
  ['seddel-ost', '0 0 140 220', note('#7CC8F2', H.cheese)],
  ['seddel-kaffe', '0 0 140 220', note(CHEESE, () => H.cup())],
  ['seddel-smoer', '0 0 140 220', note('#8FCF9A', H.butter)],
  ['bolle-a', '0 0 100 100', plainBun(40, -3)],
  ['bolle-b', '0 0 100 100', plainBun(41, 2)],
  ['bolle-c', '0 0 100 100', plainBun(42, 4)],
  ['bolle-d', '0 0 100 100', plainBun(43, -5)],
  ['skilt', '0 0 200 200', badge],
  ['snor', '0 0 60 116', cord],
  ['stjerne', '0 0 100 100', () => H.star()],
];
