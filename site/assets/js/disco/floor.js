import { disco } from '../front/state.js';
import { INK, reducedMotion } from '../front/config.js';
import { clamp } from '../core/numbers.js';
import { DISCO_COLORS } from './settings.js';
import { hash } from './noise.js';

const DEPTHS = [1, 1.125, 1.286, 1.5];
const DARK = { day: [74, 41, 92], night: [33, 20, 74] };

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

const drawSheen = (ctx, corners) => {
  const left = corners[0][0];
  const width = corners[1][0] - left;
  const upper = Math.max(0, corners[0][1]);
  const depth = corners[3][1] - upper;
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  ctx.beginPath();
  ctx.moveTo(left + width * 0.14, upper + depth * 0.24);
  ctx.lineTo(left + width * 0.46, upper + depth * 0.24);
  ctx.lineTo(left + width * 0.36, upper + depth * 0.4);
  ctx.lineTo(left + width * 0.1, upper + depth * 0.4);
  ctx.fill();
};

export function createFloor(view, ctx) {
  let height = 0;
  let cell = 60;

  const lineAt = (column, line) => {
    if (line === 0) return -3;
    if (line === 3) return height + 3;
    return ((DEPTHS[line] - 1) / 0.5) * height + (hash(column, line, 2) - 0.5) * 3;
  };

  const point = (column, line) => {
    const middle = view.width / 2;
    const x = middle + (column * cell - view.scroll - middle) * DEPTHS[line];
    return [x + (hash(column, line, 1) - 0.5) * 3, lineAt(column, line)];
  };

  const outside = ([upperLeft, upperRight, lowerRight, lowerLeft]) =>
    (lowerLeft[0] > view.width && upperLeft[0] > view.width) ||
    (lowerRight[0] < 0 && upperRight[0] < 0);

  const drawTile = (corners, color) => {
    ctx.beginPath();
    corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = `rgb(${color})`;
    ctx.fill();
    ctx.stroke();
    drawSheen(ctx, corners);
  };

  return {
    fit(floorHeight) {
      height = floorHeight;
      cell = clamp(view.width / 18, 46, 78);
    },
    draw() {
      const { width, scroll, night, walkerX, pace } = view;
      const beat = reducedMotion ? 4 : Math.floor(disco.beat);
      const part = reducedMotion ? 1 : disco.beat - Math.floor(disco.beat);
      const rise = clamp(part / 0.14, 0, 1);
      const fall = clamp(part / 0.4, 0, 1);
      const pulse = reducedMotion ? 0.6 : (1 - part) ** 2;
      const dark = mix(DARK.day, DARK.night, night);
      const reach = pace.floor * (width * 0.85 + 160);
      const first = Math.floor(scroll / cell) - 1;
      const last = Math.ceil((scroll + width) / cell) + 1;

      const colorOf = (column, row) => {
        const before = tile(column, row, beat - 1);
        const after = tile(column, row, beat);
        const from = before ? mix(dark, before, 0.82) : dark;
        const to = after ? mix(dark, after, 0.82 + 0.18 * pulse) : dark;
        return mix(from, to, after ? rise : fall);
      };

      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = pace.floorOut;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      for (let row = 0; row < 3; row++)
        for (let column = first; column < last; column++) {
          const corners = [
            point(column, row),
            point(column + 1, row),
            point(column + 1, row + 1),
            point(column, row + 1),
          ];
          if (outside(corners)) continue;
          const near = Math.abs((corners[0][0] + corners[2][0]) / 2 - walkerX);
          const shown = clamp((reach - near) / 90, 0, 1);
          if (!shown) continue;
          ctx.globalAlpha = pace.floorOut * shown;
          drawTile(corners, colorOf(column, row));
        }
      ctx.globalAlpha = 1;
    },
  };
}
