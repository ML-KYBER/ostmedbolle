import * as art from '../street.js';
import {
  EMBER,
  FLAME_CORE,
  FONDUE_HOT,
  INK,
  ORANGE,
  PACK,
  PACK_DARK,
  box,
  curve,
  dot,
  line,
  oval,
  seeded,
  shape,
  soft,
} from './paint.js';

const crack = () =>
  line('M80,28L90,40L84,52M90,40L104,38L112,46M90,40L98,28', 3.4) +
  line('M80,28L90,40L84,52M90,40L104,38L112,46M90,40L98,28', 1.6, '#FFFFFF');

export const jetFlame = big => {
  const tip = big ? 66 : 50;
  const flare = big ? 13 : 10;
  return (
    shape(
      curve(
        [
          [20, 118],
          [36, 118],
          [36 + flare * 0.3, 118 + tip * 0.45],
          [28 + (big ? 2 : -3), 118 + tip],
          [20 - flare * 0.3, 118 + tip * 0.45],
        ],
        true,
      ),
      FONDUE_HOT,
      3,
    ) +
    soft(
      curve(
        [
          [23, 120],
          [33, 120],
          [33, 118 + tip * 0.4],
          [28 + (big ? 1 : -2), 118 + tip * 0.75],
          [23, 118 + tip * 0.4],
        ],
        true,
      ),
      EMBER,
    ) +
    soft(curve(oval(28, 126 + tip * 0.12, 4, tip * 0.18, 12)), FLAME_CORE)
  );
};

const pack = random =>
  `<g transform="matrix(-1 0 0 1 140 0)">${shape(box(98, 72, 128, 118, random, 8, 1.2), PACK, 3.2)}</g>` +
  line('M18,84L36,84M18,96L36,96', 2.2, INK, { opacity: '.4' }) +
  shape('M20,116L36,116L34,124L22,124Z', PACK_DARK, 2.6);

export const helmet = (mood, { cracked = false, bun = art.bun } = {}) => {
  const r = seeded(67);
  const back = pack(r);
  return (
    back +
    line('M70,30L70,10', 3.2) +
    dot(70, 8, 4.5, ORANGE, { stroke: INK, 'stroke-width': '2.4' }) +
    bun(r, 70, 112, 92, mood) +
    `<ellipse cx="70" cy="76" rx="58" ry="52" fill="rgba(255,255,255,.22)" stroke="${INK}" stroke-width="3.6"/>` +
    line(
      curve(
        [
          [26, 64],
          [36, 42],
          [56, 30],
        ],
        false,
      ),
      4,
      '#FFFFFF',
      { opacity: '.85' },
    ) +
    (cracked ? crack() : '')
  );
};
