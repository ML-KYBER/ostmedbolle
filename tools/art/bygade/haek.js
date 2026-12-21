'use strict';
const shared = require('./dele.js');

module.exports = kit => {
  const { INK, CREAM, WOOD, seeded, box, drawn, shape, soft, line, blob } = kit;
  const { LEAF_DEEP, LEAF_MID, SHADE, rect, tint, marks, snow } = shared(kit);
  const HEDGE = `var(--ting-haek, ${LEAF_DEEP})`;
  const LIGHT = `var(--ting-krone, ${LEAF_MID})`;
  const PICKET = `var(--ting-papir, ${CREAM})`;

  const draw = () => {
    const r = seeded(857);
    const top = [
      [2, 106],
      [2, 36],
      [14, 25],
      [32, 31],
      [50, 22],
      [70, 29],
      [92, 21],
      [112, 28],
      [132, 22],
      [146, 28],
      [154, 38],
      [154, 106],
    ];
    return (
      shape(drawn(top, r, 12, 1.6), HEDGE, 3.4) +
      soft(blob(34, 44, 16, 9, 4, r, 1), LIGHT, { opacity: '.6' }) +
      soft(blob(124, 42, 15, 8, 4, r, 1), LIGHT, { opacity: '.6' }) +
      marks(
        'M20,70q5,-5 10,0M44,88q5,-5 10,0M116,74q5,-5 10,0M136,92q5,-5 10,0M52,56q5,-5 10,0',
        INK,
        0.3,
      ) +
      snow(
        'M6,36L14,25L32,31L50,22L70,29L92,21L112,28L132,22L146,28L152,36Q130,30 112,35Q92,28 70,36Q50,29 32,38Q16,32 6,36Z',
      ) +
      soft(rect(66, 46, 92, 106), SHADE) +
      shape(box(62, 40, 68, 106, r, 20, 0.5), WOOD, 2.6) +
      shape(box(90, 40, 96, 106, r, 20, 0.5), WOOD, 2.6) +
      [70.5, 76.5, 82.5]
        .map(x => shape(`M${x},104V54L${x + 2.5},49L${x + 5},54V104Z`, PICKET, 2))
        .join('') +
      line('M68,64H90M68,94H90', 2.4)
    );
  };

  return [['haek', '0 0 156 108', draw, false]];
};
