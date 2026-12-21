'use strict';
const shared = require('./dele.js');

module.exports = kit => {
  const { INK, WOOD, num, seeded, box, drawn, shape, soft, line, dot, blob } = kit;
  const { STONE, STONE_DARK, SHADE, LEAF_DEEP, rect, arch, tint, marks, snow } = shared(kit);
  const WALL = `var(--ting-mur, ${STONE})`;
  const TRIM = `var(--ting-sten, ${STONE_DARK})`;
  const YARD = 'var(--ting-gaard, #F3E2C6)';
  const GLASS = 'var(--glas, #DDEFF8)';

  const draw = () => {
    const r = seeded(823);
    const opening = arch(73, 78, 40, 152);
    return (
      shape(box(2, 30, 178, 230, r, 40, 1.2), WALL, 3.4) +
      marks(
        'M48,58h16M124,62h18M40,112h14M128,120h16M50,168h14M122,176h18M30,84h12M146,90h14M24,150h12M150,146h12',
        SHADE,
        0.3,
      ) +
      tint(rect(3.4, 208, 176.6, 228.6), SHADE, 0.12) +
      soft(opening, YARD) +
      soft(rect(73, 212, 113, 230), TRIM) +
      shape(box(84, 128, 101, 158, r, 12, 0.6), GLASS, 2.4) +
      line('M92.5,129V157M85,142H100', 1.8) +
      soft(rect(82, 158, 103, 162.5), TRIM) +
      line('M82,158H103', 2) +
      shape(blob(104, 198, 11, 15, 4, r, 1), `var(--ting-haek, ${LEAF_DEEP})`, 2.4) +
      line('M73,212H113', 2.2, INK, { opacity: '.5' }) +
      tint(`M73,230V98A20,20 0 0 1 93,78A20,20 0 0 0 80,98V230Z`, SHADE, 0.3) +
      line('M76.5,116V228M82,110V228M76.5,140H82M76.5,196H82', 2) +
      line(opening, 3.4) +
      marks('M70,100l-8,-3M77,84l-6,-7M108,84l6,-7M116,100l8,-3M68,130h-8M118,130h8', SHADE, 0.4) +
      shape(
        drawn(
          [
            [87, 62],
            [99, 62],
            [97, 80],
            [89, 80],
          ],
          r,
          12,
          0.5,
        ),
        TRIM,
        2.6,
      ) +
      shape(box(0, 20, 180, 34, r, 36, 1), TRIM, 3) +
      snow('M2,22Q40,12 90,16Q140,12 178,22L178,26Q140,22 90,25Q40,22 2,26Z') +
      dot(93, 50, 22, 'var(--port-skaer, transparent)', { opacity: '.34' }) +
      line('M93,62V58', 2.4) +
      shape(
        drawn(
          [
            [86, 42],
            [100, 42],
            [98, 58],
            [88, 58],
          ],
          r,
          10,
          0.5,
        ),
        'var(--lys, #FFF3D6)',
        2.6,
      ) +
      line('M84,42H102', 3) +
      dot(93, 39, 2.4, INK)
    );
  };

  return [['port', '0 0 180 232', draw, false]];
};
