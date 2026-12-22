export const INK = '#2b1d14';
export const TAU = Math.PI * 2;
export const HAND = "'Caveat Brush', 'DM Sans', cursive";

export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => t * t * (3 - 2 * t);
export const near = (current, target, rate, dt) =>
  target + (current - target) * Math.exp(-rate * dt);
export const chance = seed => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

const paths = new Map();
export const path = text => {
  if (!paths.has(text)) paths.set(text, new Path2D(text));
  return paths.get(text);
};

export const paint = (ctx, shape, fill, line = 3, stroke = INK) => {
  const drawn = typeof shape === 'string' ? path(shape) : shape;
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(drawn);
  }
  if (line) {
    ctx.lineWidth = line;
    ctx.strokeStyle = stroke;
    ctx.stroke(drawn);
  }
};

export const dot = (ctx, x, y, rx, ry, fill, line = 0, stroke = INK) => {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (line) {
    ctx.lineWidth = line;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
};

export const box = (ctx, x, y, w, h, radius, fill, line = 3, stroke = INK) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (line) {
    ctx.lineWidth = line;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
};

export const line = (ctx, points, width = 3, stroke = INK) => {
  ctx.beginPath();
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.stroke();
};

export const at = (ctx, x, y, { turn = 0, sx = 1, sy = sx, alpha = 1 }, draw) => {
  ctx.save();
  ctx.translate(x, y);
  if (turn) ctx.rotate(turn);
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  if (alpha !== 1) ctx.globalAlpha *= alpha;
  draw(ctx);
  ctx.restore();
};

export const word = (ctx, text, x, y, size, fill = INK, outline = 0, align = 'center') => {
  ctx.font = `400 ${size}px ${HAND}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineWidth = outline;
    ctx.strokeStyle = INK;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
};

export const smooth = ctx => {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
};

export const bake = (width, height, scale, draw) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width * scale));
  canvas.height = Math.max(1, Math.ceil(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  smooth(ctx);
  draw(ctx);
  return canvas;
};
