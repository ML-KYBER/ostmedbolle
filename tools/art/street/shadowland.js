import { poly } from './castle-kit.js';
import { piece } from './host.js';
import { CREAM, INK, LILAC, PINK, PLUM, WOOD } from './paint.js';
import { curve, dot, drawn, line, num, oval, ring, seeded, shape, soft, wobble } from './shapes.js';
import { blob } from './townsfolk.js';

const DUSK_ROCK = '#3B3049';
export const DUSK_DEEP = '#2B2340';
export const DUSK_WALL = '#4A3D60';
export const DUSK_WALL_LIGHT = '#5A4B73';
export const DUSK_WALL_DARK = '#382E4B';
export const DUSK_ROOF = '#241D36';
export const EMBER = '#FF8A3D';
export const GLOW = 'var(--glod, #FFC25A)';

export const glowLine = (d, width = 2.6) =>
  line(d, width * 3, EMBER, { opacity: '.28' }) + line(d, width, GLOW);

export const ember = (x, y, r) => dot(x, y, r + 2.2, EMBER, { opacity: '.3' }) + dot(x, y, r, GLOW);

export const deadTree = (random, x, base, h, lean) => {
  const top = base - h;
  const body = curve(
    [
      [x - 13, base],
      [x - 9, base - h * 0.35],
      [x - 6 + lean * 0.4, base - h * 0.7],
      [x - 2 + lean, top],
      [x + 4 + lean, top + 4],
      [x + 6 + lean * 0.4, base - h * 0.7],
      [x + 10, base - h * 0.35],
      [x + 15, base],
    ],
    true,
  );
  const branch = (x0, y0, dx, dy, curl) =>
    line(
      `M${num(x0)},${num(y0)}Q${num(x0 + dx * 0.6)},${num(y0 + dy * 0.2)} ${num(x0 + dx)},${num(y0 + dy)}q${curl},-8 ${curl * 1.6},4`,
      5.6,
    ) +
    line(
      `M${num(x0)},${num(y0)}Q${num(x0 + dx * 0.6)},${num(y0 + dy * 0.2)} ${num(x0 + dx)},${num(y0 + dy)}q${curl},-8 ${curl * 1.6},4`,
      2.6,
      DUSK_DEEP,
    );
  return (
    branch(x - 4 + lean * 0.5, base - h * 0.62, -46, -34, -8) +
    branch(x + 4 + lean * 0.7, base - h * 0.78, 44, -30, 8) +
    branch(x + lean, base - h * 0.92, -26, -30, -6) +
    shape(body, DUSK_DEEP, 3.4) +
    line(
      `M${num(x - 3)},${num(base - 10)}Q${num(x - 1)},${num(base - h * 0.4)} ${num(x + lean * 0.5)},${num(base - h * 0.7)}`,
      1.8,
      '#5A4B73',
      { opacity: '.7' },
    )
  );
};

const mushroom = (x, base, s, cap) =>
  dot(x, base - s * 1.1, s * 1.9, cap, { opacity: '.22' }) +
  shape(
    `M${num(x - s * 0.28)},${num(base)}L${num(x - s * 0.22)},${num(base - s * 0.9)}L${num(x + s * 0.22)},${num(base - s * 0.9)}L${num(x + s * 0.3)},${num(base)}Z`,
    CREAM,
    2.2,
  ) +
  shape(
    `M${num(x - s)},${num(base - s * 0.86)}Q${num(x - s * 0.9)},${num(base - s * 1.9)} ${num(x)},${num(base - s * 1.92)}Q${num(x + s * 0.9)},${num(base - s * 1.9)} ${num(x + s)},${num(base - s * 0.86)}Z`,
    cap,
    2.6,
  ) +
  dot(x - s * 0.4, base - s * 1.36, s * 0.16, CREAM) +
  dot(x + s * 0.3, base - s * 1.5, s * 0.13, CREAM) +
  dot(x + s * 0.05, base - s * 1.12, s * 0.11, CREAM);

const shard = (x, base, w, h, color, tilt) =>
  shape(
    poly([
      [x - w / 2, base],
      [x - w / 2 + tilt * 0.3, base - h * 0.7],
      [x + tilt, base - h],
      [x + w / 2 + tilt * 0.3, base - h * 0.7],
      [x + w / 2, base],
    ]),
    color,
    2.6,
  ) +
  line(
    `M${num(x + tilt * 0.2)},${num(base - 6)}L${num(x + tilt * 0.8)},${num(base - h * 0.86)}`,
    2,
    CREAM,
    { opacity: '.55' },
  );

export const bat = (x, y, s) =>
  shape(
    `M${num(x)},${num(y)}q${num(-s * 0.5)},${num(-s * 0.7)} ${num(-s * 1.3)},${num(-s * 0.5)}q${num(s * 0.2)},${num(s * 0.35)} ${num(-s * 0.1)},${num(s * 0.6)}q${num(s * 0.45)},${num(-s * 0.2)} ${num(s * 0.6)},${num(s * 0.1)}q${num(s * 0.3)},${num(-s * 0.35)} ${num(s * 0.8)},${num(-s * 0.2)}q${num(s * 0.5)},${num(-s * 0.15)} ${num(s * 0.8)},${num(s * 0.2)}q${num(s * 0.15)},${num(-s * 0.3)} ${num(s * 0.6)},${num(-s * 0.1)}q${num(-s * 0.3)},${num(-s * 0.25)} ${num(-s * 0.1)},${num(-s * 0.6)}q${num(-s * 0.8)},${num(-s * 0.2)} ${num(-s * 1.3)},${num(s * 0.5)}Z`,
    DUSK_DEEP,
    2,
  ) +
  dot(x - s * 0.18, y - s * 0.08, s * 0.08, GLOW) +
  dot(x + s * 0.12, y - s * 0.08, s * 0.08, GLOW);

export const netherScene = () => {
  const r = seeded(211);
  const ground = [
    [0, 420],
    [0, 356],
    [80, 346],
    [170, 352],
    [260, 340],
    [360, 350],
    [470, 338],
    [560, 348],
    [660, 336],
    [760, 350],
    [840, 342],
    [900, 350],
    [900, 420],
  ];
  const peaks = [
    [0, 360],
    [40, 300],
    [86, 268],
    [120, 312],
    [190, 236],
    [236, 290],
    [300, 256],
    [352, 320],
    [560, 320],
    [610, 250],
    [652, 292],
    [720, 220],
    [770, 286],
    [820, 258],
    [860, 300],
    [900, 280],
    [900, 360],
  ];
  return (
    shape(drawn(peaks, r, 24, 1.6), DUSK_DEEP, 3.2) +
    line(
      'M86,268L74,300M190,236L176,276M300,256L290,290M610,250L598,286M720,220L706,262M820,258L812,288',
      2,
      '#4A3D60',
    ) +
    shape(drawn(ground, r, 26, 1.6), DUSK_ROCK, 3.4) +
    soft(blob(150, 392, 70, 14, 4, r), DUSK_DEEP, { opacity: '.45' }) +
    soft(blob(700, 396, 90, 12, 4, r), DUSK_DEEP, { opacity: '.45' }) +
    line(
      'M96,372L118,380L110,394L128,404M612,368L636,376L628,390L650,398M790,372L806,384L798,396',
      2.2,
      INK,
      { opacity: '.55' },
    ) +
    piece(
      'glod',
      glowLine('M96,372L118,380L110,394L128,404') +
        glowLine('M612,368L636,376L628,390L650,398') +
        glowLine('M790,372L806,384L798,396', 2.2),
    ) +
    deadTree(r, 150, 352, 168, 10) +
    deadTree(r, 790, 350, 120, -8) +
    piece(
      'lanterne',
      line('M104,236L104,262', 2, INK) +
        dot(104, 272, 16, EMBER, { opacity: '.25' }) +
        ring(104, 272, 9, GLOW, 2.6) +
        line('M98,266L110,266', 2, INK),
    ) +
    shape(
      drawn(
        [
          [372, 372],
          [400, 360],
          [470, 356],
          [540, 360],
          [566, 372],
          [540, 386],
          [470, 392],
          [400, 386],
        ],
        r,
        18,
        1.2,
      ),
      DUSK_DEEP,
      3.4,
    ) +
    soft(curve(wobble(oval(469, 373, 86, 14, 22), r, 1)), EMBER) +
    soft(curve(wobble(oval(462, 370, 54, 7, 18), r, 1)), GLOW, { opacity: '.9' }) +
    line('M420,374q10,-4 20,0M492,376q10,-4 20,0', 2, CREAM, { opacity: '.7' }) +
    piece(
      'bobler',
      ring(436, 366, 5, GLOW, 2) +
        ring(488, 362, 4, GLOW, 2) +
        ring(512, 370, 3, CREAM, 1.6) +
        ring(458, 360, 2.6, CREAM, 1.4),
    ) +
    shape(
      drawn(
        [
          [330, 352],
          [326, 250],
          [338, 214],
          [366, 196],
          [396, 194],
          [424, 210],
          [436, 244],
          [432, 352],
          [410, 352],
          [412, 262],
          [400, 236],
          [382, 230],
          [362, 236],
          [352, 262],
          [352, 352],
        ],
        r,
        18,
        1.2,
      ),
      DUSK_WALL,
      3.4,
    ) +
    line('M338,300L352,300M418,286L432,286M332,250L346,252', 2, INK, { opacity: '.35' }) +
    piece(
      'runer',
      glowLine('M366,214l6,8l6,-8M392,208l0,12M404,212l8,6l-8,6', 2) +
        glowLine('M339,276l6,6l-6,6M425,262l-6,6l6,6', 2),
    ) +
    shape(
      drawn(
        [
          [176, 352],
          [182, 318],
          [204, 300],
          [236, 300],
          [256, 318],
          [262, 352],
        ],
        r,
        14,
        1,
      ),
      '#6B5A7E',
      3.2,
    ) +
    line('M184,326Q219,312 254,326', 2.4, INK, { opacity: '.4' }) +
    ring(206, 330, 5, DUSK_DEEP, 2) +
    ring(232, 318, 4, DUSK_DEEP, 2) +
    ring(240, 338, 3.4, DUSK_DEEP, 2) +
    mushroom(262, 346, 15, LILAC) +
    mushroom(284, 350, 10, PINK) +
    mushroom(244, 352, 8, LILAC) +
    mushroom(668, 340, 12, PINK) +
    mushroom(690, 344, 8, LILAC) +
    shard(596, 352, 22, 52, PLUM, 4) +
    shard(618, 350, 16, 36, LILAC, -3) +
    shard(578, 354, 12, 26, LILAC, 2) +
    line('M44,350L44,282', 5) +
    line('M44,350L44,282', 2.4, WOOD) +
    shape(
      poly([
        [14, 288],
        [72, 284],
        [86, 298],
        [72, 312],
        [14, 310],
      ]),
      WOOD,
      2.8,
    ) +
    line('M24,298L66,296', 2.4, CREAM, { opacity: '.85' }) +
    line('M58,290L68,296L58,302', 2.4, CREAM, { opacity: '.85' }) +
    piece('glod-1', ember(330, 300, 2.6) + ember(352, 262, 2) + ember(318, 228, 1.6)) +
    piece('glod-2', ember(520, 310, 2.4) + ember(546, 270, 2) + ember(500, 236, 1.6)) +
    piece('glod-3', ember(720, 300, 2.2) + ember(706, 256, 1.8) + ember(736, 214, 1.4)) +
    piece('flagermus-1', bat(380, 150, 22)) +
    piece('flagermus-2', bat(640, 110, 16))
  );
};
