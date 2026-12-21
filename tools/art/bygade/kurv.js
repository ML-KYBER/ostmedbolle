'use strict';
const shared = require('./dele.js');

module.exports = kit => {
  const { seeded, drawn, shape, line } = kit;
  const { FELT, SHADE, marks, tint, snow } = shared(kit);
  const IRON = `var(--ting-jern, ${FELT})`;

  const draw = () => {
    const r = seeded(863);
    return (
      line('M2,13H8M2,31H9', 2.6) +
      shape(
        drawn(
          [
            [6, 8],
            [22, 8],
            [20.6, 42],
            [7.4, 42],
          ],
          r,
          12,
          0.6,
        ),
        IRON,
        2.8,
      ) +
      tint('M16.4,10H20.6L19.6,40.6H15.6Z', SHADE, 0.22) +
      marks('M10.4,15L11,36M14,15L14.2,36', SHADE, 0.42) +
      snow('M5,8Q14,1 23,8Q18,6 14,8Q10,6 5,8Z') +
      line('M4.6,8H23.4', 3)
    );
  };

  return [['kurv', '0 0 26 46', draw, false]];
};
