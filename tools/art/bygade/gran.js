'use strict';
const shared = require('./dele.js');

module.exports = kit => {
  const { INK, WOOD, CHEESE, ORANGE, seeded, box, drawn, shape, dot, sparkle } = kit;
  const { LEAF, TILE, SHADE, SKY, PINK, rect, tint, marks, shadow, snow } = shared(kit);
  const NEEDLE = `var(--ting-gran, ${LEAF})`;
  const TUB = `var(--ting-krukke, ${TILE})`;
  const TIERS = [
    [112, 20],
    [86, 17.5],
    [60, 14.5],
    [36, 11],
  ];

  const tree = () => {
    const r = seeded(829);
    return (
      shadow('M13,146H35L32.6,170H15.4ZM4,138L24,22L44,138Z', 4, 4) +
      shape(box(21, 128, 27, 146, r, 10, 0.5), WOOD, 2.6) +
      TIERS.map(
        ([y, half]) =>
          shape(
            drawn(
              [
                [24 - half, y + 26],
                [24, y - 14],
                [24 + half, y + 26],
              ],
              r,
              9,
              1.2,
            ),
            NEEDLE,
            3,
          ) +
          marks(`M${24 + half * 0.2},${y + 6}l${half * 0.36},13`, SHADE, 0.3) +
          snow(
            `M${24 - half * 0.42},${y + 6}L24,${y - 13}L${24 + half * 0.42},${y + 6}Q${24 + half * 0.2},${y + 1} 24,${y + 5}Q${24 - half * 0.2},${y + 1} ${24 - half * 0.42},${y + 6}Z`,
          ),
      ).join('') +
      shape('M12,146H36L33.4,170H14.6Z', TUB, 2.8) +
      tint(rect(28, 151, 33.6, 168.6), SHADE, 0.2) +
      shape(box(10, 141, 38, 150, r, 12, 0.5), TUB, 2.8)
    );
  };

  const trimmings = () =>
    sparkle(24, 17, 9, CHEESE, 2.2) +
    [
      [16, 126, ORANGE],
      [31, 118, PINK],
      [22, 98, SKY],
      [30, 90, CHEESE],
      [19, 72, ORANGE],
      [28, 58, PINK],
    ]
      .map(([x, y, colour]) => dot(x, y, 3.6, colour, { stroke: INK, 'stroke-width': '1.6' }))
      .join('');

  return [
    ['gran-krukke', '0 0 50 176', tree, false],
    ['gran-pynt', '0 0 50 176', trimmings, false],
  ];
};
