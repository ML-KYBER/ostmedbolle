'use strict';
const shared = require('./dele.js');

module.exports = kit => {
  const { CREAM, ORANGE, CRUST, seeded, drawn, shape, line } = kit;
  const { SHADE, rect, tint, marks, snow } = shared(kit);
  const BOARD = `var(--ting-planke, ${CRUST})`;
  const PAPER = `var(--ting-papir, ${CREAM})`;

  const draw = () => {
    const r = seeded(881);
    const top = [
      [2, 126],
      [2, 16],
      [22, 12],
      [40, 17],
      [62, 11],
      [84, 16],
      [104, 12],
      [126, 17],
      [146, 12],
      [168, 16],
      [168, 126],
    ];
    return (
      shape(drawn(top, r, 16, 1.2), BOARD, 3.2) +
      marks(
        'M22,16V124M40,20V124M62,15V124M84,19V124M104,16V124M126,20V124M146,16V124',
        SHADE,
        0.34,
      ) +
      tint(rect(3.4, 96, 166.6, 104), SHADE, 0.18) +
      tint(rect(3.4, 34, 166.6, 42), SHADE, 0.18) +
      snow(
        'M4,16L22,12L40,17L62,11L84,16L104,12L126,17L146,12L166,16Q146,18 126,22Q104,17 84,21Q62,16 40,22Q22,17 4,21Z',
      ) +
      shape(
        drawn(
          [
            [44, 50],
            [70, 48],
            [72, 86],
            [46, 88],
          ],
          r,
          16,
          0.6,
        ),
        PAPER,
        2.2,
      ) +
      line('M50,58L66,57', 4, ORANGE) +
      marks('M50,68L66,67M50,76L62,75', SHADE, 0.5, 1.8)
    );
  };

  return [['plankevaerk', '0 0 170 128', draw, false]];
};
