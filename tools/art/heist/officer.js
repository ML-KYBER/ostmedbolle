import {
  BARK,
  BLUE,
  BLUE_DARK,
  CHEESE,
  CRUST,
  LAMP,
  bun,
  line,
  loose,
  num,
  shape,
  soft,
} from './paint.js';

export const officer = (r, x, y, w, tash, uniform) => {
  const s = w / 100;
  const at = (a, b) => [x + a * s, y + b * s];
  const ink = Math.max(2.2, 3 * s);
  const p = list => list.map(([a, b]) => at(a, b));
  const L = (a, b) => `${num(x + a * s)},${num(y + b * s)}`;
  let body = bun(r, x, y, w, 'look');
  if (uniform) body = body.replace(`fill="${CRUST}"`, `fill="${BLUE}"`);
  return (
    body +
    line(`M${L(-23, -56)}L${L(-8, -53)}M${L(8, -53)}L${L(23, -56)}`, Math.max(2, 3.4 * s)) +
    (tash
      ? soft(
          loose(
            p([
              [-19, -32],
              [-11, -41],
              [0, -38],
              [11, -41],
              [19, -32],
              [9, -31],
              [0, -34],
              [-9, -31],
            ]),
            r,
            0,
          ),
          BARK,
        )
      : '') +
    shape(
      loose(
        p([
          [-33, -60],
          [-44, -80],
          [-30, -92],
          [0, -97],
          [30, -93],
          [44, -80],
          [34, -60],
          [0, -63],
        ]),
        r,
        s,
      ),
      BLUE,
      ink,
    ) +
    shape(
      loose(
        p([
          [-34, -69],
          [0, -73],
          [35, -69],
          [36, -58],
          [0, -62],
          [-35, -58],
        ]),
        r,
        s * 0.6,
      ),
      BLUE_DARK,
      ink,
    ) +
    shape(
      loose(
        p([
          [0, -64],
          [34, -62],
          [54, -55],
          [46, -51],
          [24, -54],
          [2, -56],
        ]),
        r,
        0,
      ),
      BARK,
      ink * 0.8,
    ) +
    shape(`M${L(-8, -76)}L${L(8, -76)}L${L(6, -89)}Z`, CHEESE, ink * 0.7)
  );
};

export const lampBody = (x, y) =>
  shape(
    `M${x - 13},${y + 7}Q${x - 13},${y - 8} ${x},${y - 8}Q${x + 13},${y - 8} ${x + 13},${y + 7}Z`,
    LAMP,
    2.8,
  ) +
  line(`M${x - 7},${y + 2}Q${x - 6},${y - 3} ${x - 2},${y - 4}`, 2.4, '#FFFFFF', {
    opacity: '.85',
  });
