'use strict';

module.exports = kit => {
  const { INK, num, curve, wobble } = kit;

  const bowed = (x1, x2, y, bow, step = 22) => {
    const count = Math.max(2, Math.round((x2 - x1) / step));
    return Array.from({ length: count + 1 }, (_, i) => {
      const k = i / count;
      return [x1 + (x2 - x1) * k, y - bow * 4 * k * (1 - k)];
    });
  };

  const bowBand = (x1, x2, y1, y2, bow, random, amount = 1) =>
    curve(wobble([...bowed(x1, x2, y1, bow), ...bowed(x1, x2, y2, bow).reverse()], random, amount));

  const bowLine = (x1, x2, y, bow) =>
    `M${num(x1)},${num(y)}Q${num((x1 + x2) / 2)},${num(y - 2 * bow)} ${num(x2)},${num(y)}`;

  const bowCourses = (x1, x2, rows, random, keep = 0.5, length = 10, gap = 16) => {
    const mid = (x1 + x2) / 2,
      half = (x2 - x1) / 2;
    return rows
      .map(([y, bow], i) => {
        const at = x => y - bow * (1 - ((x - mid) / half) ** 2);
        let d = '';
        for (let x = x1 + (i % 2 ? 11 : 3); x + length <= x2; x += gap)
          if (random() < keep)
            d += `M${num(x)},${num(at(x))}L${num(x + length)},${num(at(x + length))}`;
        return d;
      })
      .join('');
  };

  const flat = (d, width, colour = INK) =>
    `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}"/>`;

  const tube = (a, b, width, colour, edge = 3.3) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
      ux = ((b[0] - a[0]) / length) * edge,
      uy = ((b[1] - a[1]) / length) * edge;
    return (
      flat(
        `M${num(a[0] - ux)},${num(a[1] - uy)}L${num(b[0] + ux)},${num(b[1] + uy)}`,
        width + edge * 2,
      ) + flat(`M${num(a[0])},${num(a[1])}L${num(b[0])},${num(b[1])}`, width, colour)
    );
  };

  const hoop = (cx, cy, rx, ry, colour, turn = 0, width = 3.4) =>
    [
      [width + 4, INK],
      [width, colour],
    ]
      .map(
        ([w, c]) =>
          `<ellipse cx="${num(cx)}" cy="${num(cy)}" rx="${num(rx)}" ry="${num(ry)}" fill="none" stroke="${c}" stroke-width="${w}"${turn ? ` transform="rotate(${turn} ${num(cx)} ${num(cy)})"` : ''}/>`,
      )
      .join('');

  const pane = (cx, cy, rx, ry, colour, width = 2.8) =>
    `<ellipse cx="${num(cx)}" cy="${num(cy)}" rx="${num(rx)}" ry="${num(ry)}" fill="${colour}" stroke="${INK}" stroke-width="${width}"/>`;

  return { bowBand, bowLine, bowCourses, tube, hoop, pane };
};
