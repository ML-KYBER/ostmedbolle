import { drawCard } from './card-draw.js';
import { encodeJpeg } from './card-output.js';

const SETTLE_MS = 400;

export function cardPainter(canvas, { facts, view, placement }) {
  let frame = 0;
  let settle = 0;
  let encoded = null;
  const painter = { alive: true, photo: null, redraw, blob, stop };

  function paint() {
    frame = 0;
    if (!painter.alive || !view.art) return;
    const { photo } = painter;
    drawCard(canvas, { format: view.format, photo, placement, facts, assets: view.art });
    canvas.dataset.format = view.format;
    canvas.dataset.photo = photo ? 'ja' : 'nej';
    canvas.dataset.x = placement.x.toFixed(3);
    canvas.dataset.y = placement.y.toFixed(3);
    canvas.dataset.zoom = placement.zoom.toFixed(2);
    encoded = null;
    clearTimeout(settle);
    settle = setTimeout(() => blob().catch(() => null), SETTLE_MS);
  }

  function redraw() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function blob() {
    if (frame) {
      cancelAnimationFrame(frame);
      paint();
    }
    encoded ??= encodeJpeg(canvas);
    return encoded;
  }

  function stop() {
    painter.alive = false;
    cancelAnimationFrame(frame);
    clearTimeout(settle);
    if (painter.photo) painter.photo.width = 0;
  }

  return painter;
}
