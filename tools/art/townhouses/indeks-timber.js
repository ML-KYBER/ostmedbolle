export default env => {
  const {
    tonedBox,
    base,
    r,
    WOOD,
    INK,
    dot,
    line,
    num,
    pulley,
    top,
    LIFT,
    shape,
    box,
    HORN,
    drawn,
    roofFill,
    snowCap,
    ring,
    CHEESE,
  } = env;

  const timber = d => line(d, 7.6) + line(d, 3.8, WOOD);

  const frame =
    timber(
      [
        [72, 6, 72, 39],
        [108, 6, 108, 60],
        [132, 6, 132, 80],
        [188, 6, 188, 80],
        [212, 6, 212, 60],
        [248, 6, 248, 39],
        [77, 9, 103, 41],
        [243, 9, 217, 41],
      ]
        .map(([x1, y1, x2, y2]) => `M${x1},${num(base - y1)}L${x2},${num(base - y2)}`)
        .join(''),
    ) + tonedBox(10, base - 6, 310, base + 7, r, 30, WOOD, INK, 0.12, 3);

  const hoist =
    dot(205, base - 31, 20, 'var(--lanterne-skaer, transparent)', { opacity: '.5' }) +
    line(`M160,${num(pulley + 7)}V${num(top - 56 - LIFT + 4)}`, 2.4) +
    line(`M184,${num(base - 51)}H205V${num(base - 43)}`, 3) +
    shape(box(197, base - 43, 213, base - 20, r, 8, 0.6), `var(--lanterne, ${HORN})`, 2.6) +
    line(`M194,${num(base - 43)}h22M199,${num(base - 19)}h12`, 3.2) +
    shape(box(152, base - 55, 168, base - 40, r, 8, 0.6), WOOD, 2.8) +
    shape(
      drawn(
        [
          [133, base - 51],
          [160, base - 71],
          [187, base - 51],
        ],
        r,
        10,
        0.8,
      ),
      roofFill,
      3,
    ) +
    snowCap(
      [
        [136, base - 58],
        [160, base - 76],
        [184, base - 58],
        [180, base - 52],
        [160, base - 66],
        [140, base - 52],
      ],
      r,
    ) +
    ring(160, pulley, 7.5, CHEESE, 2.6) +
    dot(160, pulley, 2.6, INK);

  return { frame, hoist };
};
