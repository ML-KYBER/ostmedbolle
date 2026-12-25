import { officer } from './officer.js';
import {
  BLUE,
  CHEESE,
  CRUST,
  DOME,
  GLASS,
  INK,
  SLATE,
  STEEL,
  halfOval,
  line,
  loose,
  ring,
  seedAt,
  seeded,
  shape,
} from './paint.js';

export const helicopter = () => {
  const r = seeded(929);
  const left = (x, w, tash) =>
    `<g transform="matrix(-1 0 0 1 ${2 * x} 0)">${officer(r, x, 108, w, tash)}</g>`;
  const stick = d => line(d, 8.4) + line(d, 4.4, CRUST);
  return (
    shape(
      loose(
        [
          [232, 54],
          [240, 34],
          [250, 27],
          [257, 32],
          [254, 56],
        ],
        r,
        0.8,
      ),
      CHEESE,
      3,
    ) +
    shape(
      loose(
        [
          [164, 74],
          [186, 70],
          [214, 59],
          [242, 45],
          [251, 47],
          [251, 57],
          [226, 71],
          [200, 87],
          [180, 102],
          [164, 104],
        ],
        r,
      ),
      DOME,
      3.2,
    ) +
    line('M186,75Q193,80 193,88M203,67Q210,72 211,78M220,59Q227,63 228,68', 2.4, '#B47A3E') +
    stick('M78,126L70,142M148,126L156,142') +
    stick('M36,133Q40,143 54,143L186,143') +
    shape('M100,128L124,128L120,139L104,139Z', SLATE, 2.6) +
    `<ellipse cx="112" cy="82" rx="75" ry="51" fill="${GLASS}" opacity=".5"/>` +
    left(142, 60, false) +
    left(84, 62, true) +
    `<ellipse cx="112" cy="82" rx="75" ry="51" fill="#FFFFFF" fill-opacity=".14" stroke="${INK}" stroke-width="3.4"/>` +
    line('M45,80Q47,62 60,50', 4.4, '#FFFFFF', { opacity: '.85' }) +
    shape(
      loose(
        [
          [33, 94],
          [112, 96],
          [191, 94],
          [192, 110],
          [180, 124],
          [160, 131],
          [112, 132],
          [64, 131],
          [44, 124],
          [32, 110],
        ],
        r,
      ),
      CRUST,
      3.4,
    ) +
    shape(
      loose(
        [
          [36, 109],
          [112, 112],
          [188, 109],
          [183, 121],
          [112, 124],
          [41, 121],
        ],
        r,
        0.8,
      ),
      BLUE,
      2.8,
    ) +
    shape(
      loose(
        [
          [28, 89],
          [70, 91],
          [112, 92],
          [154, 91],
          [196, 89],
          [195, 98],
          [176, 99],
          [170, 109],
          [161, 108],
          [156, 100],
          [112, 101],
          [82, 101],
          [76, 112],
          [67, 111],
          [62, 100],
          [36, 99],
        ],
        r,
      ),
      CHEESE,
      3,
    ) +
    line('M112,28L112,14', 5) +
    shape(loose(halfOval(112, 46, 58, 24, 3), r), DOME, 3.4) +
    line('M66,39Q76,30 92,27', 3.8, '#FFE0A6') +
    seedAt(104, 31, 10) +
    seedAt(126, 35, -20) +
    seedAt(144, 40, 25) +
    seedAt(86, 38, -25) +
    ring(112, 14, 5, STEEL, 2.8) +
    ring(246, 52, 5, STEEL, 2.6)
  );
};
