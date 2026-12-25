import { poly } from './castle-kit.js';
import { piece } from './host.js';
import { CHEESE, INK, ORANGE, WOOD } from './paint.js';
import { line, num, ring, shape } from './shapes.js';

export const vane = y => {
  const zig = `M132,${num(y - 32)}L146,${num(y - 44)}L158,${num(y - 36)}L182,${num(y - 56)}`;
  return (
    piece(
      'stang',
      line(`M160,${num(y + 2)}L160,${num(y - 40)}`, 4) + ring(160, y - 6, 4.6, CHEESE, 2.4),
      { up: 80 },
    ) +
    piece(
      'fane',
      line(zig, 8.4) +
        line(zig, 4.4, ORANGE) +
        shape(
          poly([
            [189.7, y - 62.4],
            [186.5, y - 50.6],
            [177.5, y - 61.4],
          ]),
          ORANGE,
          2.6,
        ) +
        ring(160, y - 40, 4.4, CHEESE, 2.4),
      { up: 80 },
    )
  );
};

const pan = (x, y, load) =>
  line(
    `M${x},${num(y - 44)}L${x - 11},${num(y - 22)}M${x},${num(y - 44)}L${x + 11},${num(y - 22)}`,
    1.8,
  ) +
  load +
  shape(`M${x - 15},${num(y - 22)}Q${x},${num(y - 8)} ${x + 15},${num(y - 22)}Z`, CHEESE, 2.6);

export const scales = y =>
  piece(
    'stang',
    shape(
      poly([
        [150, y + 3],
        [170, y + 3],
        [165, y - 5],
        [155, y - 5],
      ]),
      WOOD,
      2.6,
    ) + line(`M160,${num(y - 4)}L160,${num(y - 44)}`, 4),
    { up: 80 },
  ) +
  piece(
    'skaal-v',
    pan(
      128,
      y,
      `<ellipse cx="128" cy="${num(y - 25)}" rx="7" ry="2.6" fill="${CHEESE}" stroke="${INK}" stroke-width="1.6"/>` +
        `<ellipse cx="128" cy="${num(y - 28.6)}" rx="7" ry="2.6" fill="${CHEESE}" stroke="${INK}" stroke-width="1.6"/>`,
    ),
    { up: 80 },
  ) +
  piece(
    'skaal-h',
    pan(
      192,
      y,
      shape(
        poly([
          [183, y - 22],
          [201, y - 22],
          [201, y - 32],
        ]),
        CHEESE,
        2,
      ),
    ),
    { up: 80 },
  ) +
  piece(
    'bjaelke',
    line(`M128,${num(y - 44)}L192,${num(y - 44)}`, 6.4) +
      line(`M128,${num(y - 44)}L192,${num(y - 44)}`, 2.6, CHEESE) +
      ring(160, y - 44, 4.6, CHEESE, 2.4),
    { up: 80 },
  );
