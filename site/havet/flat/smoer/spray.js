import { INK } from '../draw.js';

export const trail = (ride, force) => ({
  kind: Math.random() < 0.3 ? 'puff' : 'dot',
  x: ride.x - 60 + Math.random() * 30,
  y: ride.y - 4,
  vx: ride.vx * 0.45 - Math.random() * 160 * force,
  vy: ride.vy * 0.45 - (80 + Math.random() * 230) * force,
  g: 760,
  size: 3 + Math.random() * 6 * force,
  life: 0.45 + Math.random() * 0.4,
  alpha: 0.7,
  color: Math.random() < 0.5 ? '#fff0a8' : '#ffe27f',
});

export const curtain = (ctx, view, k) => {
  const wide = 46;
  const base = k * (view.h + 160) - 150;
  ctx.beginPath();
  ctx.moveTo(-10, -20);
  ctx.lineTo(-10, base);
  for (let x = -10, i = 0; x < view.w + wide; x += wide, i++) {
    const long = 40 + ((i * 53) % 90);
    ctx.bezierCurveTo(x + 4, base + long, x + wide * 0.6, base + long, x + wide * 0.62, base);
    ctx.quadraticCurveTo(x + wide * 0.8, base - 16, x + wide, base);
  }
  ctx.lineTo(view.w + 60, -20);
  ctx.closePath();
  ctx.fillStyle = '#ffe27f';
  ctx.fill();
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = INK;
  ctx.stroke();
};
