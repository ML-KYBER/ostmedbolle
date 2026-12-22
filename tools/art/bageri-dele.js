'use strict';

module.exports = (G, C) => {
  const { INK, num, curve, wobble, oval, shape, soft, line } = G;
  const X0 = -520,
    X1 = 1220,
    Y0 = -80,
    Y1 = 1010;

  const rect = (x, y, w, h, fill, extra = '') =>
    `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="${fill}"${extra}/>`;
  const group = (content, extra) => `<g ${extra}>${content}</g>`;
  const ellipse = (random, cx, cy, rx, ry, amount = 1.2, count = 22) =>
    curve(wobble(oval(cx, cy, rx, ry, count), random, amount));
  const hard = (d, offset = 4) =>
    `<g transform="translate(${offset} ${offset})">${soft(d, INK)}</g>`;

  const loaf = (random, x, y, w, h, colour = C.loaf) => {
    const top = Array.from({ length: 9 }, (_, i) => {
      const t = Math.PI + (Math.PI * i) / 8;
      return [x + (w / 2) * Math.cos(t), y - h * 0.3 + h * 0.7 * Math.sin(t)];
    });
    const body = curve(
      wobble([...top, [x + w / 2 - 2, y], [x, y + 1], [x - w / 2 + 2, y]], random, 1),
    );
    let slashes = '';
    for (let i = -1; i <= 1; i++)
      slashes += `M${num(x + i * w * 0.22 - 5)},${num(y - h * 0.72)}l10,${num(h * 0.3)}`;
    return shape(body, colour, 2.8) + line(slashes, 2.6, C.loafLight);
  };

  return { rect, group, ellipse, hard, loaf, X0, X1, Y0, Y1 };
};
