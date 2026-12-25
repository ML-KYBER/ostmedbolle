import { CHEESE, CRUST, INK } from './paint.js';
import { curve, dot, drawn, line, num, oval, shape, soft, wobble } from './shapes.js';

export const bun = (random, x, y, width, mood) => {
  const s = width / 100,
    at = (px, py) => [x + px * s, y + py * s],
    ink = Math.max(2.2, 3.2 * s),
    bottom = drawn(
      [at(-48, -24), at(48, -24), at(47, -10), at(40, -1), at(-40, -1), at(-47, -10)],
      random,
      9 * s,
      1.4 * s,
    ),
    cheese = curve(
      wobble(
        [
          at(-54, -31),
          at(-18, -33),
          at(18, -31),
          at(54, -32),
          at(52, -25),
          at(40, -23),
          at(36, -15),
          at(29, -14),
          at(25, -23),
          at(5, -24),
          at(1, -11),
          at(-6, -9),
          at(-10, -23),
          at(-30, -24),
          at(-34, -17),
          at(-41, -16),
          at(-44, -24),
        ],
        random,
        s,
      ),
    ),
    dome = curve(
      wobble(
        [
          ...Array.from({ length: 17 }, (_, i) => {
            const t = Math.PI + (Math.PI * i) / 16;
            return at(50 * Math.cos(t), -29 + 44 * Math.sin(t));
          }),
          at(30, -27),
          at(0, -26),
          at(-30, -27),
        ],
        random,
        1.2 * s,
      ),
    ),
    seed = (px, py, angle) => {
      const [cx, cy] = at(px, py);
      return `<ellipse cx="${num(cx)}" cy="${num(cy)}" rx="${num(3.4 * s)}" ry="${num(1.7 * s)}" transform="rotate(${angle} ${num(cx)} ${num(cy)})" fill="#B47A3E"/>`;
    },
    eye = (px, py, lookX = 0, lookY = 0) => {
      const [cx, cy] = at(px, py);
      return `<ellipse cx="${num(cx)}" cy="${num(cy)}" rx="${num(3.8 * s)}" ry="${num(5 * s)}" fill="${INK}"/>${dot(cx + (lookX - 1.2) * s, cy + (lookY - 1.6) * s, 1.4 * s, '#FFFFFF')}`;
    },
    squint = px => line(curve([at(px - 5.5, -44), at(px, -50), at(px + 5.5, -44)], false), 2.8 * s),
    face = {
      grin:
        squint(-15) +
        squint(15) +
        `<path d="M${at(-13, -39).map(num)}Q${at(0, -22).map(num)} ${at(13, -39).map(num)}Z" fill="${INK}"/>` +
        `<path d="M${at(-10.5, -38.2).map(num)}L${at(10.5, -38.2).map(num)}L${at(9, -34.6).map(num)}L${at(-9, -34.6).map(num)}Z" fill="#FFFFFF"/>`,
      look:
        eye(-14, -47, 1.6, -1.4) +
        eye(14, -47, 1.6, -1.4) +
        `<ellipse cx="${num(x)}" cy="${num(y - 36 * s)}" rx="${num(2.8 * s)}" ry="${num(3.4 * s)}" fill="${INK}"/>`,
      smile:
        eye(-14, -46) +
        eye(14, -46) +
        line(curve([at(-7, -38), at(0, -33), at(7, -38)], false), 2.6 * s),
      cool:
        line(`M${at(-46, -53).map(num)}L${at(46, -53).map(num)}`, 2.8 * s) +
        [-1, 1]
          .map(side =>
            soft(
              `M${at(side * 3, -55).map(num)}L${at(side * 29, -55).map(num)}Q${at(side * 30, -38).map(num)} ${at(side * 16, -38).map(num)}Q${at(side * 4, -38).map(num)} ${at(side * 3, -55).map(num)}Z`,
              INK,
            ),
          )
          .join('') +
        line(
          `M${at(-24, -50).map(num)}L${at(-18, -44).map(num)}M${at(8, -50).map(num)}L${at(14, -44).map(num)}`,
          2.2 * s,
          '#FFFFFF',
          { opacity: '.75' },
        ) +
        line(curve([at(-9, -33), at(1, -28), at(11, -35)], false), 2.6 * s),
      ouch:
        line(
          `M${at(-20, -52).map(num)}L${at(-10, -47).map(num)}L${at(-20, -42).map(num)}M${at(20, -52).map(num)}L${at(10, -47).map(num)}L${at(20, -42).map(num)}`,
          3 * s,
        ) +
        `<ellipse cx="${num(x)}" cy="${num(y - 34 * s)}" rx="${num(4.6 * s)}" ry="${num(3.6 * s)}" fill="${INK}"/>`,
    }[mood];
  return [
    shape(bottom, CRUST, ink),
    line(
      `M${at(30, -12).map(num)}l${num(4 * s)},${num(-5 * s)}M${at(17, -9).map(num)}l${num(4 * s)},${num(-5 * s)}`,
      1.6 * s,
      INK,
      { opacity: '.35' },
    ),
    shape(cheese, CHEESE, ink),
    shape(dome, '#F0AE55', ink),
    line(curve([at(-33, -50), at(-22, -62), at(-6, -67)], false), 4.5 * s, '#FFE0A6'),
    seed(8, -64, 15) + seed(26, -58, -25) + seed(-22, -61, 30) + seed(38, -47, -50),
    `<ellipse cx="${num(x - 26 * s)}" cy="${num(y - 39 * s)}" rx="${num(5.5 * s)}" ry="${num(3.2 * s)}" fill="#FF8FA3" opacity=".6"/>`,
    `<ellipse cx="${num(x + 26 * s)}" cy="${num(y - 39 * s)}" rx="${num(5.5 * s)}" ry="${num(3.2 * s)}" fill="#FF8FA3" opacity=".6"/>`,
    face,
  ].join('');
};

export const smallBun = (random, x, y, w) => {
  const s = w / 60;
  return (
    shape(
      drawn(
        [
          [x - 30 * s, y],
          [x + 30 * s, y],
          [x + 28 * s, y - 10 * s],
          [x - 28 * s, y - 10 * s],
        ],
        random,
        8 * s,
        1.2 * s,
      ),
      CRUST,
      2.4,
    ) +
    shape(
      curve(
        wobble(
          [
            [x - 34 * s, y - 12 * s],
            [x + 34 * s, y - 12 * s],
            [x + 30 * s, y - 7 * s],
            [x - 30 * s, y - 7 * s],
          ],
          random,
          s,
        ),
      ),
      CHEESE,
      2.2,
    ) +
    shape(curve(wobble(oval(x, y - 24 * s, 30 * s, 16 * s, 20), random, 1.1 * s)), '#F0AE55', 2.4)
  );
};
