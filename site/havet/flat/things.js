import { INK, TAU, at, dot, paint } from './draw.js';

export const sky = (ctx, w, h, stops) => {
  const fill = ctx.createLinearGradient(0, 0, 0, h);
  stops.forEach(([where, color]) => fill.addColorStop(where, color));
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);
};

export const cloud = (ctx, x, y, size, fill = '#fff', stroke = INK) =>
  at(ctx, x, y, { sx: size }, () =>
    paint(
      ctx,
      'M-78 22C-96 20-92-2-70-6C-52-8-44-14-34-28C-20-46 18-44 30-26C38-14 48-14 62-10C88-4 92 20 74 24C40 30-40 30-78 22Z',
      fill,
      3 / size,
      stroke,
    ),
  );

export const slice = (ctx, x, y, size = 1, turn = 0) =>
  at(ctx, x, y, { sx: size, turn }, () => {
    paint(ctx, 'M-24 6L20-18C26-10 27 0 25 8L24 16L-24 17Z', '#dd8a25', 3);
    paint(ctx, 'M-24 6L20-18C26-10 27 0 25 7Z', '#ffd27a', 3);
    paint(ctx, 'M-24 6L25 7L24 17L-24 17Z', '#ffb43f', 3);
    dot(ctx, 8, -3, 5, 3.6, '#dd8a25', 2);
    dot(ctx, -5, 12, 3.6, 2.8, '#dd8a25', 2);
    dot(ctx, 13, 12.5, 3, 2.6, '#dd8a25', 2);
  });

export const boat = (ctx, x, y, { turn = 0, size = 1 } = {}, crew) =>
  at(ctx, x, y, { turn, sx: size }, () => {
    paint(ctx, 'M22-52V-252', null, 7);
    paint(ctx, 'M12-60L12-238C-20-190-62-112-108-70C-70-58-26-56 12-60Z', '#ffb43f', 3.4);
    paint(ctx, 'M-108-70C-70-58-26-56 12-60L12-72C-30-68-66-72-96-82Z', '#dd8a25', 0);
    paint(ctx, 'M12-60L12-238C-20-190-62-112-108-70C-70-58-26-56 12-60Z', null, 3.4);
    dot(ctx, -8, -168, 8, 10, '#a8def8', 2.8);
    dot(ctx, -34, -116, 13, 14, '#a8def8', 2.8);
    dot(ctx, -62, -88, 9, 8, '#a8def8', 2.8);
    dot(ctx, -8, -86, 9, 9, '#a8def8', 2.8);
    paint(ctx, 'M22-252L72-238L22-222Z', '#ff632c', 3);
    crew?.();
    paint(
      ctx,
      'M-168-46C-172-58-160-64-152-58C-90-44 90-44 152-60C162-64 172-56 168-46C152 4 108 32 0 32S-150 8-168-46Z',
      '#d98a3d',
      3.4,
    );
    paint(
      ctx,
      'M-150-8C-120 22-70 32 0 32S120 22 150-10C110 12 60 16 0 16S-110 14-150-8Z',
      '#b9692b',
      0,
    );
    paint(
      ctx,
      'M-164-44C-90-26 90-26 164-46C160-30 152-24 144-14C136-2 126-6 124-16C104-12 96-10 92 4C88 16 74 14 72 2C70-10 50-10 40-8C32 8 18 10 12-6C-10-10-30-10-40-6C-44 12-62 14-66-2C-70-14-96-14-108-14C-114 0-130-2-134-14C-150-20-160-30-164-44Z',
      '#ffb43f',
      3.2,
    );
    paint(
      ctx,
      'M-168-46C-172-58-160-64-152-58C-90-44 90-44 152-60C162-64 172-56 168-46C90-30-90-30-168-46Z',
      '#eaa552',
      3.4,
    );
    for (let i = -4; i < 5; i++) dot(ctx, i * 32, -44 - Math.abs(i) * 1.4, 7, 3, '#fff6df', 2);
  });

export const gull = (ctx, x, y, size, time, flip = false) =>
  at(ctx, x, y, { sx: flip ? -size : size, sy: size }, () => {
    const beat = Math.sin(time * 5) * 12;
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.quadraticCurveTo(-14, -16 - beat, -30, -20 - beat * 1.6);
    ctx.quadraticCurveTo(-20, -4 - beat * 0.4, 10, 0);
    ctx.closePath();
    ctx.fillStyle = '#c3cad8';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK;
    ctx.stroke();
    paint(ctx, 'M-34 4L-20-2C0-8 22-10 30-4C36 0 34 6 24 8C6 12-12 10-34 4Z', '#fff', 2.4);
    paint(ctx, 'M32-3L44 1L32 4Z', '#ffb43f', 2.2);
    dot(ctx, 26, -1.5, 1.7, 1.7, INK);
  });

export const waves = (ctx, left, right, y, time, { color, width = 3, gap = 150 }) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (let x = Math.floor(left / gap) * gap; x < right; x += gap) {
    const start = x + Math.sin(time * 0.8 + x) * 14;
    ctx.moveTo(start, y);
    ctx.quadraticCurveTo(start + 11, y - 9, start + 22, y);
    ctx.quadraticCurveTo(start + 33, y - 9, start + 44, y);
  }
  ctx.stroke();
};

export const sign = (
  ctx,
  x,
  y,
  text,
  { turn = 0, size = 26, pole = 60, fill = '#fff9ee' } = {},
) => {
  ctx.font = `400 ${size}px 'Caveat Brush', sans-serif`;
  const w = ctx.measureText(text).width + size * 1.2;
  const h = size * 1.6;
  at(ctx, x, y, { turn }, () => {
    if (pole) paint(ctx, `M0 0V${-pole - 4}`, null, 7);
    if (pole) paint(ctx, `M0 0V${-pole - 4}`, null, 2.6, '#d9a066');
    ctx.beginPath();
    ctx.roundRect(-w / 2, -pole - h, w, h, 7);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 ${size}px 'Caveat Brush', sans-serif`;
    ctx.fillText(text, 0, -pole - h / 2 + 1);
  });
};

export const sun = (ctx, x, y, size, time, { grin, night }) =>
  at(ctx, x, y, { sx: size }, () => {
    ctx.save();
    ctx.rotate(time * 0.14);
    ctx.lineWidth = 5;
    ctx.strokeStyle = night ? '#ff632c' : INK;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const turn = (i / 10) * TAU;
      const far = 64 + (i % 2) * 8 + grin * 8;
      ctx.moveTo(Math.cos(turn) * 50, Math.sin(turn) * 50);
      ctx.lineTo(Math.cos(turn) * far, Math.sin(turn) * far);
    }
    ctx.stroke();
    ctx.restore();
    dot(ctx, 0, 0, 39, 39, night ? '#ff8a4a' : '#ffb43f', 3.4);
    const look = Math.sin(time * 0.6) * 2;
    dot(ctx, -13, -7, 3.8, 5.2, INK);
    dot(ctx, 13, -7, 3.8, 5.2, INK);
    dot(ctx, -12 + look * 0.4, -9, 1.3, 1.6, '#fff');
    dot(ctx, 14 + look * 0.4, -9, 1.3, 1.6, '#fff');
    paint(ctx, 'M-21-16L-8-14M21-16L8-14', null, 3);
    const wide = 12 + grin * 8;
    const deep = 5 + grin * 13;
    ctx.beginPath();
    ctx.moveTo(-wide, 5);
    ctx.quadraticCurveTo(0, 5 + deep * 2, wide, 5);
    ctx.quadraticCurveTo(0, 9, -wide, 5);
    ctx.fillStyle = '#fff9ee';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
  });
