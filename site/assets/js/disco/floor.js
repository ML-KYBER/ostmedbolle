import { disco } from '../core/state.js';
import { DISCO_COLORS, INK, reducedMotion } from '../core/config.js';
import { clamp } from '../core/utils.js';

const DEPTHS = [1, 1.125, 1.286, 1.5],
  DARK = { day: [74, 41, 92], night: [33, 20, 74] };

const hash = (x, y, z) => {
  const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return value - Math.floor(value);
};

const mod = (value, size) => ((value % size) + size) % size;

const mix = (from, to, share) => from.map((part, i) => Math.round(part + (to[i] - part) * share));

const PATTERNS = [
  (column, row, beat) => mod(column + row + beat, 2) === 0,
  (column, row, beat) => mod(column - row + beat, 4) < 2,
  (column, row, beat) => hash(column, row, beat) < 0.5,
  (column, row, beat) => mod(column + beat * 2, 4) < 2 === (row === 1),
];

const tile = (column, row, beat) =>
  beat >= 0 && PATTERNS[(beat >> 2) % PATTERNS.length](column, row, beat)
    ? DISCO_COLORS[mod(column + row * 2 + (beat >> 2), DISCO_COLORS.length)]
    : null;

export function createFloor(view, ctx) {
  let height = 0,
    cell = 60;

  return {
    fit(floorHeight) {
      height = floorHeight;
      cell = clamp(view.width / 18, 46, 78);
    },
    draw() {
      const { width, scroll, night, walkerX, pace } = view,
        beat = reducedMotion ? 4 : Math.floor(disco.beat),
        part = reducedMotion ? 1 : disco.beat - Math.floor(disco.beat),
        rise = clamp(part / 0.14, 0, 1),
        fall = clamp(part / 0.4, 0, 1),
        pulse = reducedMotion ? 0.6 : (1 - part) ** 2,
        dark = mix(DARK.day, DARK.night, night),
        middle = width / 2,
        reach = pace.floor * (width * 0.85 + 160);
      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = pace.floorOut;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      const point = (column, line) => {
        const depth = DEPTHS[line],
          x = middle + (column * cell - scroll - middle) * depth,
          y = ((depth - 1) / 0.5) * height;
        return [
          x + (hash(column, line, 1) - 0.5) * 3,
          line === 0 ? -3 : line === 3 ? height + 3 : y + (hash(column, line, 2) - 0.5) * 3,
        ];
      };
      const first = Math.floor(scroll / cell) - 1,
        last = Math.ceil((scroll + width) / cell) + 1;
      for (let row = 0; row < 3; row++)
        for (let column = first; column < last; column++) {
          const corners = [
              point(column, row),
              point(column + 1, row),
              point(column + 1, row + 1),
              point(column, row + 1),
            ],
            near = Math.abs((corners[0][0] + corners[2][0]) / 2 - walkerX);
          if (corners[3][0] > width && corners[0][0] > width) continue;
          if (corners[2][0] < 0 && corners[1][0] < 0) continue;
          const shown = clamp((reach - near) / 90, 0, 1);
          if (!shown) continue;
          const before = tile(column, row, beat - 1),
            after = tile(column, row, beat),
            from = before ? mix(dark, before, 0.82) : dark,
            to = after ? mix(dark, after, 0.82 + 0.18 * pulse) : dark,
            color = mix(from, to, after ? rise : fall);
          ctx.globalAlpha = pace.floorOut * shown;
          ctx.beginPath();
          corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.closePath();
          ctx.fillStyle = `rgb(${color})`;
          ctx.fill();
          ctx.stroke();
          const left = corners[0][0],
            right = corners[1][0],
            upper = Math.max(0, corners[0][1]),
            lower = corners[3][1];
          ctx.fillStyle = 'rgba(255,255,255,.28)';
          ctx.beginPath();
          ctx.moveTo(left + (right - left) * 0.14, upper + (lower - upper) * 0.24);
          ctx.lineTo(left + (right - left) * 0.46, upper + (lower - upper) * 0.24);
          ctx.lineTo(left + (right - left) * 0.36, upper + (lower - upper) * 0.4);
          ctx.lineTo(left + (right - left) * 0.1, upper + (lower - upper) * 0.4);
          ctx.fill();
        }
      ctx.globalAlpha = 1;
    },
  };
}
