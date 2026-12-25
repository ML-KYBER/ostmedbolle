import {
  PARCH,
  PARCH_DARK,
  PARCH_LIGHT,
  archWin,
  crease,
  patch,
  shade,
  spire,
  streets,
} from './castle-kit.js';
import { CHEESE, INK, LEAF, ORANGE, ORANGE_DARK, PLUM, SKY } from './paint.js';
import { box, line, ring, shape } from './shapes.js';

export const castleKeep = (r, castlePin) =>
  shape(box(664, 230, 784, 520, r, 36, 1.4), `var(--mur, ${PARCH_LIGHT})`, 3.6) +
  shade(724, 230, 784, 520, r) +
  crease(724, 232, 518) +
  streets(r, 670, 250, 778, 510, 0.14) +
  patch(r, 688, 450, 18, 28, LEAF, 0.4) +
  patch(r, 762, 470, 14, 22, SKY, 0.5) +
  archWin(r, 696, 270, 34, 68) +
  archWin(r, 752, 270, 34, 68) +
  ring(724, 410, 24, 'var(--glas, #DDEFF8)', 3.4) +
  line('M724,386L724,434M700,410L748,410', 2.2) +
  shape(box(658, 222, 790, 240, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
  spire(r, 724, 224, 78, 112, ORANGE_DARK) +
  line('M724,112L724,96', 4) +
  castlePin(724, 98, 14, ORANGE);

export const castleRightTower = (r, castlePin) =>
  shape(box(888, 330, 952, 520, r, 36, 1.2), `var(--mur, ${PARCH})`, 3.6) +
  shade(922, 330, 952, 520, r, 0.1) +
  archWin(r, 920, 372, 24, 50) +
  shape(box(882, 322, 958, 338, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
  spire(r, 920, 326, 50, 84, PLUM) +
  castlePin(920, 244, 10, CHEESE);

export const castleHall = r =>
  shape(box(500, 500, 960, 760, r, 40, 1.8), `var(--mur, ${PARCH})`, 3.6) +
  shade(655, 500, 805, 760, r) +
  shade(805, 500, 960, 760, r, 0.12) +
  crease(655, 502, 758) +
  crease(805, 502, 758) +
  streets(r, 510, 508, 950, 750, 0.15) +
  patch(r, 540, 705, 28, 24, LEAF, 0.4) +
  line('M505,580L560,596L640,570L760,600L890,580L955,598', 2.4, INK, {
    opacity: '.25',
    'stroke-dasharray': '10 5 2 5',
  }) +
  line('M510,520L950,520', 2, INK, { opacity: '.0' });

export const castleTurret = (r, castlePin, cx, color, pinColor) =>
  shape(box(cx - 30, 390, cx + 30, 760, r, 40, 1.2), `var(--mur, ${PARCH_LIGHT})`, 3.6) +
  shade(cx + 6, 390, cx + 30, 760, r, 0.1) +
  archWin(r, cx, 440, 26, 60) +
  archWin(r, cx, 540, 22, 48) +
  shape(box(cx - 36, 382, cx + 36, 398, r, 30, 1), `var(--tag, ${PARCH_DARK})`, 3.4) +
  spire(r, cx, 388, 42, 78, color) +
  castlePin(cx, 312, 10, pinColor);
