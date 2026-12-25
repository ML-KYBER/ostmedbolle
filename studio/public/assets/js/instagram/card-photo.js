import { FORMATS, photoRect } from './card-draw.js';

const LONGEST_SIDE = 3200;
const KEY_STEP = 40;
const ARROWS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const clamp = value => Math.min(1, Math.max(-1, value));

export async function loadPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, LONGEST_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function capture(canvas, id) {
  try {
    canvas.setPointerCapture(id);
  } catch {
    return false;
  }
  return true;
}

export function attachDrag(canvas, view) {
  let drag = null;

  function shift(dx, dy) {
    const rect = photoRect(view.photo(), FORMATS[view.format()], view.placement);
    if (rect.slackX > 0) view.placement.x = clamp(view.placement.x + dx / rect.slackX);
    if (rect.slackY > 0) view.placement.y = clamp(view.placement.y + dy / rect.slackY);
    view.redraw();
  }

  function finish(event) {
    if (drag?.id !== event.pointerId) return;
    if (drag.captured && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    drag = null;
  }

  canvas.addEventListener('pointerdown', event => {
    if (!view.photo() || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0))
      return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    drag.captured = capture(canvas, event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const toCard = canvas.width / canvas.getBoundingClientRect().width;
    const dx = (event.clientX - drag.x) * toCard;
    const dy = (event.clientY - drag.y) * toCard;
    drag.x = event.clientX;
    drag.y = event.clientY;
    shift(dx, dy);
  });
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  canvas.addEventListener('keydown', event => {
    const arrow = ARROWS[event.key];
    if (!arrow || !view.photo()) return;
    event.preventDefault();
    shift(arrow[0] * KEY_STEP, arrow[1] * KEY_STEP);
  });
}
