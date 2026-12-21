'use strict';
const shared = require('./dele.js');

module.exports = kit => {
  const { INK, CHEESE, seeded, box, shape, line, dot } = kit;
  const { COPPER, STONE_DARK, SHADE, rect, tint, shadow, snow } = shared(kit);
  const METAL = `var(--ting-kobber, ${COPPER})`;
  const BASE = `var(--ting-sten, ${STONE_DARK})`;

  const draw = () => {
    const r = seeded(839);
    const spout = 'M13,72H8Q4.6,72 4.6,76V81';
    const lever = 'M24,41L31.6,48V92';
    return (
      shadow(rect(12, 32, 26, 116) + rect(6, 114, 32, 126), 4, 4) +
      line(spout, 6.4) +
      line(spout, 2.6, METAL) +
      shape(box(12.5, 44, 25.5, 116, r, 18, 0.7), METAL, 3) +
      tint(rect(20.6, 45.4, 24.2, 114.6), SHADE, 0.2) +
      line('M11.5,62H26.5M11.5,100H26.5', 2.6) +
      shape(box(10, 30, 28, 46, r, 10, 0.6), METAL, 3) +
      shape('M9.4,31Q19,13 28.6,31Z', METAL, 3) +
      snow('M12.6,26Q19,13.6 25.4,26Q22,22.6 19,24Q16,22.6 12.6,26Z') +
      dot(19, 15.4, 3.4, CHEESE, { stroke: INK, 'stroke-width': '1.8' }) +
      line(lever, 5.6) +
      line(lever, 2.2, METAL) +
      dot(31.6, 94, 3.8, INK) +
      dot(24, 41, 2.6, INK) +
      shape(box(6, 113, 32, 126, r, 12, 0.7), BASE, 3) +
      tint(rect(24, 114.4, 30.8, 124.6), SHADE, 0.16)
    );
  };

  return [['pumpe', '0 0 40 132', draw, false]];
};
