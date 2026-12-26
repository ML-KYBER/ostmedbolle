import { lampBody } from './officer.js';
import {
  CHEESE,
  CREAM,
  GLOW,
  INK,
  LAMP,
  SLATE,
  dot,
  letters,
  line,
  num,
  ring,
  shape,
  soft,
} from './paint.js';

export const sign = () => letters('Bollepoliti', 110, 85, 73, 22, CREAM);

export const wheel = () =>
  ring(20, 20, 17.6, SLATE, 3) +
  ring(20, 20, 10, CREAM, 2.6) +
  line('M20,12L20,28M13,16L27,24M27,16L13,24', 2.2, INK) +
  dot(20, 20, 3.2, CHEESE);

export const lamp = () => shape('M5,16L35,16L35,22L5,22Z', SLATE, 2.6) + lampBody(20, 10);

const rings = (cx, cy, list, color) =>
  list
    .map(
      ([rx, ry, o]) =>
        `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${color}" opacity="${o}"/>`,
    )
    .join('');

export const blink = () =>
  rings(
    60,
    45,
    [
      [58, 43, 0.12],
      [46, 34, 0.14],
      [34, 25, 0.18],
      [22, 16, 0.24],
      [11, 8, 0.4],
    ],
    LAMP,
  );

export const headlight = () =>
  Array.from({ length: 12 }, (_, i) => [200 - i * 14, 43 - i * 2.9, 0.055])
    .map(([x, h, o]) =>
      soft(
        `M0,41L${x - 14},${num(45 - h)}Q${x},${num(45 - h * 0.6)} ${x},45Q${x},${num(45 + h * 0.6)} ${x - 14},${num(45 + h)}L0,49Z`,
        GLOW,
        { opacity: o },
      ),
    )
    .join('');
