'use strict';

module.exports = kit => {
  const { INK, CHEESE, ORANGE, num, drawn, shape, soft, line, dot, snowCap } = kit;

  const tube = (a, b, width, colour, edge = 2.4) =>
    line(`M${num(a[0])},${num(a[1])}L${num(b[0])},${num(b[1])}`, width + edge * 2, INK) +
    line(`M${num(a[0])},${num(a[1])}L${num(b[0])},${num(b[1])}`, width, colour);

  const capped = (x1, x2, y, random, depth = 10) =>
    snowCap(
      [
        [x1, y],
        [x2, y],
        [x2 + 1, y + depth],
        [x1 - 1, y + depth],
      ],
      random,
    );

  const battlement = (centres, width, x1, x2, base, band, crest, random) =>
    drawn(
      [
        [x1, base],
        [x1, band],
        ...centres.flatMap(c => [
          [c - width / 2, band],
          [c - width / 2, crest],
          [c + width / 2, crest],
          [c + width / 2, band],
        ]),
        [x2, band],
        [x2, base],
      ],
      random,
      14,
      1.1,
    );

  const swoop = (a, c, b, steps = 10) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const k = i / steps;
      return [
        (1 - k) * (1 - k) * a[0] + 2 * k * (1 - k) * c[0] + k * k * b[0],
        (1 - k) * (1 - k) * a[1] + 2 * k * (1 - k) * c[1] + k * k * b[1],
      ];
    });

  const flameShape = (x, y, w, h) =>
    `M${num(x)},${num(y - h)}Q${num(x + w * 0.62)},${num(y - h * 0.42)} ${num(x + w * 0.42)},${num(y - h * 0.12)}Q${num(x)},${num(y + h * 0.12)} ${num(x - w * 0.42)},${num(y - h * 0.12)}Q${num(x - w * 0.62)},${num(y - h * 0.42)} ${num(x)},${num(y - h)}Z`;

  const torch = (x, y, core) =>
    dot(x, y - 34, 24, 'var(--fakkel-skaer, transparent)', { opacity: '.42' }) +
    line(`M${num(x)},${num(y)}V${num(y - 22)}M${num(x - 6)},${num(y)}h12`, 3.6) +
    shape(flameShape(x, y - 21, 20, 30), `var(--fakkel, ${ORANGE})`, 2.6) +
    core(soft(flameShape(x, y - 23, 9.5, 15), CHEESE)) +
    line(`M${num(x - 8)},${num(y - 21)}h16`, 4.4);

  return { tube, capped, battlement, swoop, flameShape, torch };
};
