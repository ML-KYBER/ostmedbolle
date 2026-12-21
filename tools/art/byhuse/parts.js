'use strict';

module.exports = kit => {
  const { CREAM, LEAF, ORANGE_DARK, CHEESE, num, box, curve, wobble, oval, shape, soft, line } =
    kit;

  const GLASS = 'var(--glas, #DDEFF8)';
  const SILL = 'var(--karm, #F3E2C6)';

  const rect = (x1, y1, x2, y2) => `M${num(x1)},${num(y1)}H${num(x2)}V${num(y2)}H${num(x1)}Z`;

  const arch = (x, y, w, h) => {
    const r = w / 2;
    return `M${num(x)},${num(y + h)}V${num(y + r)}A${num(r)},${num(r)} 0 0 1 ${num(x + w)},${num(y + r)}V${num(y + h)}Z`;
  };

  const tint = (d, tone, opacity) => soft(d, tone, { opacity: String(opacity) });

  const marks = (d, tone, opacity, width = 2) => line(d, width, tone, { opacity: String(opacity) });

  const tonedBox = (x1, y1, x2, y2, random, step, fill, tone, opacity, width = 3) =>
    shape(box(x1, y1, x2, y2, random, step, 1), fill, width) +
    tint(rect(x1 + 1.2, y1 + 1.2, x2 - 1.2, y2 - 1.2), tone, opacity);

  const brickCourses = (x1, y1, x2, y2, rows, random, keep = 0.5) => {
    const step = (y2 - y1) / rows;
    let d = '';
    for (let i = 0; i < rows; i++) {
      const y = y1 + step * (i + 0.5);
      for (let x = x1 + (i % 2 ? 9 : 2); x + 9 <= x2; x += 15)
        if (random() < keep) d += `M${num(x)},${num(y)}h9`;
    }
    return d;
  };

  const tileRows = (rows, random, keep = 0.6, skip = null) =>
    rows
      .map(([x1, x2, y], i) => {
        let d = '';
        for (let x = x1 + (i % 2 ? 11 : 2); x + 12 <= x2; x += 22) {
          const hidden = skip && x + 12 > skip[0] && x < skip[1];
          if (!hidden && random() < keep) d += `M${num(x)},${num(y)}q6,6 12,0`;
        }
        return d;
      })
      .join('');

  const curtain = (x, y, w, h, side = 1) => {
    const x0 = side > 0 ? x : x + w;
    return shape(
      `M${num(x0)},${num(y)}L${num(x0 + side * w * 0.62)},${num(y)}Q${num(x0 + side * w * 0.34)},${num(y + h * 0.5)} ${num(x0)},${num(y + h * 0.86)}Z`,
      CREAM,
      2,
    );
  };

  const plant = (random, x, y, size = 1) =>
    [
      [-5, -13, 5, 8],
      [5, -15, 5, 9],
      [0, -20, 5, 9],
    ]
      .map(([dx, dy, rx, ry]) =>
        shape(
          curve(wobble(oval(x + dx * size, y + dy * size, rx * size, ry * size, 10), random, 0.8)),
          LEAF,
          2,
        ),
      )
      .join('') +
    shape(
      `M${num(x - 6 * size)},${num(y - 9 * size)}h${num(12 * size)}l${num(-2 * size)},${num(9 * size)}h${num(-8 * size)}Z`,
      ORANGE_DARK,
      2,
    );

  const lamp = (x, y, size = 1) =>
    line(
      `M${num(x)},${num(y)}V${num(y - 13 * size)}M${num(x - 5 * size)},${num(y)}h${num(10 * size)}`,
      2.4,
    ) +
    shape(
      `M${num(x - 10 * size)},${num(y - 12 * size)}Q${num(x)},${num(y - 26 * size)} ${num(x + 10 * size)},${num(y - 12 * size)}Z`,
      LEAF,
      2,
    ) +
    soft(
      `M${num(x - 6 * size)},${num(y - 11 * size)}h${num(12 * size)}l${num(2 * size)},${num(5 * size)}h${num(-16 * size)}Z`,
      CHEESE,
      { opacity: '.8' },
    );

  const upperWindow = (random, x, y, w, h, { arched = false, life = '', surround = '' } = {}) => {
    const d = arched ? arch(x, y, w, h) : box(x, y, x + w, y + h, random, 14, 0.8);
    const spring = arched ? y + w / 2 : y + h * 0.36;
    return (
      (surround
        ? soft(
            arched ? arch(x - 5, y - 5, w + 10, h + 5) : rect(x - 5, y - 5, x + w + 5, y + h),
            surround,
          )
        : '') +
      shape(d, GLASS, 3) +
      life +
      line(
        `M${num(x + w / 2)},${num(y + 1)}V${num(y + h)}M${num(x)},${num(spring)}H${num(x + w)}`,
        2.2,
      ) +
      line(`M${num(x + 6)},${num(spring + 6)}V${num(spring + 18)}`, 2.2, '#FFFFFF', {
        opacity: '.6',
      }) +
      shape(box(x - 5, y + h, x + w + 5, y + h + 7, random, 16, 0.6), SILL, 2.6)
    );
  };

  return {
    GLASS,
    SILL,
    rect,
    arch,
    tint,
    marks,
    tonedBox,
    brickCourses,
    tileRows,
    curtain,
    plant,
    lamp,
    upperWindow,
  };
};
