'use strict';
const shared = require('./dele.js');

module.exports = kit => {
  const { INK, ORANGE, seeded, shape, line, dot, blob } = kit;
  const { TILE, LEAF_DEEP, PINK, SHADE, tint, snow } = shared(kit);
  const GREEN = `var(--ting-haek, ${LEAF_DEEP})`;
  const POT = `var(--ting-krukke, ${TILE})`;

  const draw = () => {
    const r = seeded(877);
    return (
      line('M0,7H18M0,16Q8,15 11,7', 2.4) +
      line('M17,7L9.6,29M17,7L24.4,29', 1.6) +
      dot(17, 7, 2.6, INK) +
      shape(blob(17, 29, 11, 7.4, 5, r, 1.2), GREEN, 2.4) +
      snow('M8,27Q12,19.6 17,21.4Q22,19.6 26,27Q22,24.4 17,26Q12,24.4 8,27Z') +
      shape('M8.6,31H25.4Q24.6,43 17,44.4Q9.4,43 8.6,31Z', POT, 2.4) +
      tint('M20.4,32.4H24Q23.2,40.4 19.6,42.8Z', SHADE, 0.2) +
      dot(11, 30, 2.3, ORANGE, { stroke: INK, 'stroke-width': '1.3' }) +
      dot(23, 29.4, 2.3, PINK, { stroke: INK, 'stroke-width': '1.3' }) +
      dot(17, 33, 2.3, ORANGE, { stroke: INK, 'stroke-width': '1.3' })
    );
  };

  return [['ampel', '0 0 32 48', draw, false]];
};
