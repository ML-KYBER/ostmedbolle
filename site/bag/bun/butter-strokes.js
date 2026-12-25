import { css, mixRgb, shade } from './colours.js';

const SIZE = 256;
const BRUSH = 0.21 * SIZE;
const HALF_BRUSH = 0.21 * (SIZE / 2);
const RIM = 0.026 * SIZE;
const RIM_TONE = [190, 105, 20];
const GLOSS = [255, 250, 226];

const createCanvas = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  return canvas;
};

const toPixels = ([u, w]) => [(0.5 + u / 2) * SIZE, (0.5 + w / 2) * SIZE];

const moveAside = (points, offset) =>
  points.map((point, i) => {
    const [x, y] = toPixels(point);
    const before = toPixels(points[Math.max(0, i - 1)]);
    const after = toPixels(points[Math.min(points.length - 1, i + 1)]);
    const run = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    return [
      x - ((after[1] - before[1]) / run) * offset,
      y + ((after[0] - before[0]) / run) * offset,
    ];
  });

const trace = (pen, points, offset = 0) => {
  const dots = moveAside(points, offset);
  const [firstX, firstY] = dots[0];
  pen.beginPath();
  pen.moveTo(firstX, firstY);
  if (dots.length === 1) pen.lineTo(firstX + 0.01, firstY);
  for (let i = 1; i < dots.length - 1; i++) {
    const [x, y] = dots[i];
    const [nextX, nextY] = dots[i + 1];
    pen.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
  }
  if (dots.length > 1) pen.lineTo(...dots.at(-1));
};

const strokeAll = (pen, paths, colour, width) => {
  for (const points of paths) {
    pen.strokeStyle = css(colour);
    pen.lineWidth = width;
    trace(pen, points);
    pen.stroke();
  }
};

const drawRidges = (pen, points, colour, isSoaked) => {
  pen.lineWidth = 1.6;
  pen.strokeStyle = css(shade(colour, 0.88), 0.6);
  for (const side of [-0.55, 0.45]) {
    trace(pen, points, HALF_BRUSH * side);
    pen.stroke();
  }
  pen.lineWidth = 2.4;
  pen.strokeStyle = css(GLOSS, isSoaked ? 0.7 : 0.55);
  trace(pen, points, -HALF_BRUSH * 0.22);
  pen.stroke();
};

export const createStrokes = () => {
  const canvas = createCanvas();
  const pen = canvas.getContext('2d');
  pen.beginPath();
  pen.arc(SIZE / 2, SIZE / 2, (SIZE / 2) * 0.985, 0, Math.PI * 2);
  pen.clip();
  const kept = createCanvas();
  const keptPen = kept.getContext('2d');

  const restore = () => {
    pen.globalCompositeOperation = 'copy';
    pen.drawImage(kept, 0, 0);
    pen.globalCompositeOperation = 'source-over';
  };

  return {
    canvas,
    restore,
    keep: () => {
      keptPen.clearRect(0, 0, SIZE, SIZE);
      keptPen.drawImage(canvas, 0, 0);
    },
    draw: (paths, colour, isSoaked) => {
      restore();
      pen.lineCap = 'round';
      pen.lineJoin = 'round';
      strokeAll(pen, paths, mixRgb(colour, RIM_TONE, 0.4), BRUSH + RIM);
      strokeAll(pen, paths, colour, BRUSH);
      pen.globalCompositeOperation = 'source-atop';
      for (const points of paths) drawRidges(pen, points, colour, isSoaked);
      pen.globalCompositeOperation = 'source-over';
    },
    wipe: () => pen.clearRect(0, 0, SIZE, SIZE),
  };
};
