'use strict';
const shared = require('./dele.js');

module.exports = kit => {
  const { INK, CREAM, CHEESE, ORANGE, num, seeded, box, drawn, shape, line, dot, sparkle } = kit;
  const { FELT, SHADE, SKY, PINK, rect, tint, marks, shadow, snow } = shared(kit);
  const IRON = `var(--ting-jern, ${FELT})`;
  const PAPER = `var(--ting-papir, ${CREAM})`;

  const draw = () => {
    const r = seeded(811);
    const dome = 'M9,58Q10,36 26,27Q42,36 43,58Z';
    return (
      shadow(rect(9, 58, 43, 226) + dome) +
      shape(box(11, 66, 41, 212, r, 30, 1), PAPER, 3) +
      shape(box(14, 76, 38, 112, r, 16, 0.8), ORANGE, 2.2) +
      dot(26, 91, 7, CHEESE, { stroke: INK, 'stroke-width': '1.8' }) +
      line('M19,105h14', 2, CREAM) +
      shape(
        drawn(
          [
            [13, 121],
            [29, 119],
            [30, 156],
            [14, 158],
          ],
          r,
          16,
          0.6,
        ),
        PINK,
        2.2,
      ) +
      marks('M17,130l8,-1M17,138l8,-1M17,146l6,-1', INK, 0.55, 1.8) +
      shape(
        drawn(
          [
            [24, 150],
            [39, 152],
            [38, 200],
            [23, 198],
          ],
          r,
          16,
          0.6,
        ),
        SKY,
        2.2,
      ) +
      sparkle(31, 170, 6, CREAM, 1.6) +
      marks('M27,186l8,1', INK, 0.55, 1.8) +
      tint(rect(34, 68, 39.8, 210), SHADE, 0.16) +
      shape(box(8, 208, 44, 226, r, 14, 0.8), IRON, 3) +
      tint(rect(34, 210, 42.6, 224.6), SHADE, 0.22) +
      shape(box(8, 56, 44, 68, r, 14, 0.8), IRON, 3) +
      shape(dome, IRON, 3) +
      marks('M18,55Q19,41 26,32M34,55Q33,41 26,32', SHADE, 0.42) +
      snow('M13,44Q14,34 26,26Q38,34 39,44Q33,38 26,40Q19,38 13,44Z') +
      line('M26,27V18', 2.6) +
      dot(26, 14, 4, CHEESE, { stroke: INK, 'stroke-width': '2' })
    );
  };

  return [['soejle', '0 0 52 232', draw, false]];
};
