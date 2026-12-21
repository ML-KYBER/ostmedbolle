'use strict';
const shared = require('./dele.js');

module.exports = kit => {
  const { INK, CREAM, ORANGE, CRUST, num, seeded, drawn, curve, wobble, oval } = kit;
  const { shape, soft, line, dot, ring, bun } = kit;
  const { SKY, SHADE, tint } = shared(kit);
  const FRAME = `var(--liv-stel, ${SKY})`;
  const BOX = `var(--liv-kasse, ${CREAM})`;
  const BAND = `var(--liv-baand, ${ORANGE})`;
  const LOAF = 'var(--liv-bolle, #F0AE55)';
  const CLOTH = '#FFFDF7';
  const RIM = `var(--liv-faelg, ${CREAM})`;

  const loaf = (r, x, y) =>
    shape(curve(wobble(oval(x, y, 10.5, 9.5, 14), r, 0.7)), LOAF, 2.4) +
    line(
      `M${num(x - 6)},${num(y - 3)}Q${num(x - 3)},${num(y - 7)} ${num(x + 2)},${num(y - 7)}`,
      2,
      '#FFE0A6',
    );

  const body = () => {
    const r = seeded(907);
    const frame = 'M40,108L60,70L76,110ZM76,110L96,118H160L178,110M96,118L101,60';
    const crate = drawn(
      [
        [103, 76],
        [165, 76],
        [160, 116],
        [108, 116],
      ],
      r,
      14,
      0.8,
    );
    return (
      shape('M40,50Q26,42 10,49Q22,53 13,62Q29,61 42,57Z', ORANGE, 2.6) +
      line(frame, 7.4) +
      line(frame, 3.4, FRAME) +
      line('M50,70H71', 6.4) +
      line('M101,60L90,55', 5.4) +
      loaf(r, 126, 64) +
      loaf(r, 144, 65) +
      loaf(r, 116, 75) +
      loaf(r, 134, 74) +
      loaf(r, 152, 75) +
      shape(crate, BOX, 3) +
      soft('M105.6,88H162.6L161.6,97H106.8Z', BAND) +
      tint('M150,77.4H163.6L159,114.6H148Z', SHADE, 0.16) +
      line('M105,88H163M106.4,97H162', 1.8, INK, { opacity: '.45' }) +
      line('M76,110L86,102', 5) +
      line('M63,66Q80,74 82,86L86,100', 6) +
      shape('M80,97L96,98Q99,105 96,107L80,106Z', ORANGE, 2.6) +
      shape(
        drawn(
          [
            [40, 30],
            [34, 16],
            [42, 6],
            [58, 3],
            [74, 6],
            [82, 16],
            [76, 30],
          ],
          r,
          9,
          0.8,
        ),
        CLOTH,
        2.8,
      ) +
      bun(r, 58, 68, 60, 'smile') +
      shape('M39,27Q58,23 77,27L77,35Q58,31 39,35Z', CLOTH, 2.6) +
      line('M48,25L46,13M58,24L58,9M68,25L70,13', 1.8, '#E9DFCF') +
      line('M80,52Q90,50 96,56', 5.4) +
      dot(97, 57, 4.2, CRUST, { stroke: INK, 'stroke-width': '2.2' })
    );
  };

  const wheel = () =>
    ring(24, 24, 20, RIM, 4) +
    line('M24,7V41M7,24H41', 1.8, INK, { opacity: '.4' }) +
    ring(24, 24, 13, 'none', 1.6, { opacity: '.3' }) +
    dot(24, 11, 2.6, BAND) +
    dot(24, 24, 4, INK);

  return [
    ['ladcykel', '0 0 190 132', body, true],
    ['ladcykel-hjul', '0 0 48 48', wheel, false],
  ];
};
