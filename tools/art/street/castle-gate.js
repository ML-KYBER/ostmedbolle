import {
  PARCH,
  PARCH_DARK,
  PARCH_LIGHT,
  RED,
  archWin,
  compass,
  crease,
  patch,
  poly,
  river,
  shade,
  spire,
  streets,
} from './castle-kit.js';
import { CHEESE, CREAM, INK, LEAF, ORANGE, SKY } from './paint.js';
import { box, curve, dot, line, num, ring, shape, soft, star } from './shapes.js';

const castleEmblems = [
  (cx, cy) =>
    line(
      curve(
        [
          [cx - 8, cy - 5],
          [cx - 6, cy - 12],
          [cx, cy - 14],
          [cx + 7, cy - 12],
          [cx + 7, cy - 4],
          [cx, cy + 1],
          [cx, cy + 4],
        ],
        false,
      ),
      3.4,
    ) + dot(cx, cy + 10, 2.4, INK),
  (cx, cy) => shape(poly(star(cx, cy, 12, 12, 5).filter((_, i) => i % 2 === 0)), ORANGE, 2.4),
];

export const castleDoor = (r, cx, i) =>
  shape(box(cx - 44, 620, cx + 44, 760, r, 30, 1.4), PARCH_DARK, 3.6) +
  shape(box(cx - 35, 640, cx + 35, 760, r, 30, 1.2), 'var(--entre, #2A1C14)', 3.4) +
  soft(
    `M${cx - 28},648L${cx + 28},648L${cx + 28},760L${cx - 28},760Z`,
    'var(--entre-lys, #4A3324)',
    { opacity: '.8' },
  ) +
  shape(box(cx - 48, 616, cx + 48, 634, r, 26, 1), PARCH_LIGHT, 3.2) +
  ring(cx, 590, 20, PARCH_LIGHT, 3.2) +
  castleEmblems[i](cx, 590);

export const treasureRoute = () =>
  line(
    curve(
      [
        [944, 545],
        [905, 556],
        [866, 534],
        [820, 552],
        [772, 530],
        [716, 552],
        [698, 546],
      ],
      false,
    ),
    4.4,
    RED,
    { 'stroke-dasharray': '0.1 10' },
  ) +
  line('M688,538L704,554M704,538L688,554', 5, INK) +
  line('M688,538L704,554M704,538L688,554', 2.6, RED) +
  ring(946, 545, 6, CREAM, 2.6);

export const castleGatehouse = (r, castlePin) =>
  shape(box(180, 252, 420, 760, r, 40, 1.6), `var(--mur, ${PARCH})`, 3.6) +
  shade(300, 252, 420, 760, r, 0.07) +
  crease(300, 254, 332) +
  crease(300, 450, 548) +
  patch(r, 200, 640, 18, 60, LEAF, 0.4) +
  patch(r, 400, 640, 18, 60, SKY, 0.45) +
  streets(r, 190, 270, 410, 340, 0.2) +
  streets(r, 190, 480, 410, 548, 0.22) +
  compass(300, 392, 58) +
  `<path d="M225,760L225,625A75,75 0 0 1 375,625L375,760Z" fill="var(--entre, #2A1C14)" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>` +
  shape(
    `M214,760L214,620A86,86 0 0 1 386,620L386,760L375,760L375,625A75,75 0 0 0 225,625L225,760Z`,
    PARCH_DARK,
    3.4,
  ) +
  [-3, -2, -1, 0, 1, 2, 3]
    .map(k =>
      line(
        `M${300 + k * 22},560L${300 + k * 22},${num(626 - Math.abs(k) * 10)}`,
        3,
        'var(--entre-lys, #4A3324)',
      ),
    )
    .join('') +
  line('M236,586L364,586M228,622L372,622', 3, 'var(--entre-lys, #4A3324)') +
  castlePin(300, 538, 11, ORANGE) +
  shape(box(196, 462, 214, 520, r, 12, 0.8), PARCH_DARK, 3) +
  shape(box(386, 462, 404, 520, r, 12, 0.8), PARCH_DARK, 3) +
  shape(box(197, 448, 213, 466, r, 8, 0.8), 'var(--lys, #FFF3D6)', 2.8) +
  shape(box(387, 448, 403, 466, r, 8, 0.8), 'var(--lys, #FFF3D6)', 2.8);

export const castleTowerA = r =>
  shape(box(60, 196, 180, 760, r, 40, 1.8), `var(--mur, ${PARCH_LIGHT})`, 3.6) +
  shade(130, 196, 180, 760, r, 0.1) +
  [0, 1, 2]
    .map(k =>
      line(`M64,${300 + k * 100}Q120,${330 + k * 100} 176,${300 + k * 100}`, 2.4, INK, {
        opacity: '.28',
      }),
    )
    .join('') +
  patch(r, 96, 440, 26, 40, LEAF, 0.4) +
  river('M82,214Q70,300 90,380Q104,440 80,520Q66,620 88,728') +
  archWin(r, 120, 250, 34, 76) +
  archWin(r, 120, 500, 30, 66) +
  shape(box(54, 372, 186, 388, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
  [70, 96, 144, 170]
    .map(x =>
      shape(
        poly([
          [x - 5, 388],
          [x + 5, 388],
          [x, 400],
        ]),
        PARCH_DARK,
        2.4,
      ),
    )
    .join('') +
  shape(box(52, 186, 188, 206, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
  spire(r, 120, 192, 66, 96, ORANGE) +
  line('M120,98L120,44', 5) +
  dot(120, 44, 4.2, CHEESE, { stroke: INK, 'stroke-width': '2.4' });

export const castleTowerB = (r, castlePin) =>
  shape(box(420, 220, 500, 760, r, 40, 1.6), `var(--mur, ${PARCH_LIGHT})`, 3.6) +
  shade(470, 220, 500, 760, r, 0.1) +
  archWin(r, 460, 270, 28, 62) +
  archWin(r, 460, 440, 26, 56) +
  shape(box(412, 212, 508, 230, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
  spire(r, 460, 216, 50, 86, SKY) +
  castlePin(460, 128, 11, ORANGE);
