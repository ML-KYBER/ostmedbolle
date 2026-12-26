import { INK, bake, chance, dot, paint } from '../draw.js';
import { cloud, sky, sun } from '../things.js';
import { LIP } from './hills.js';

const DAY = {
  sky: [
    [0, '#a9d8f7'],
    [0.55, '#dcf0fb'],
    [1, '#fff3cf'],
  ],
  far: ['#d5dcc4', '#c2cdbf'],
  near: ['#f1dd9c', '#e2c987'],
  cloud: '#fff',
};
const NIGHT = {
  sky: [
    [0, '#0d1536'],
    [0.5, '#2a3c78'],
    [0.8, '#70507c'],
    [1, '#d9825c'],
  ],
  far: ['#2f3a6b', '#28315d'],
  near: ['#5d5277', '#4f4569'],
  cloud: '#5a6a9c',
};
const TILE = 1700;
const TALL = 620;

const ridge = (ctx, base, high, waves, fill, line) => {
  ctx.beginPath();
  ctx.moveTo(-10, TALL + 10);
  for (let x = -10; x <= TILE + 10; x += 10) {
    const a = (x / TILE) * Math.PI * 2;
    ctx.lineTo(
      x,
      base - high * (Math.sin(a * waves) * 0.6 + Math.sin(a * (waves + 3) + 1.3) * 0.4),
    );
  }
  ctx.lineTo(TILE + 10, TALL + 10);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = line;
    ctx.stroke();
  }
};

const farTile = (ctx, colors) => {
  paint(ctx, 'M470 210L492 64H548L590 330H450Z', colors[1], 0);
  paint(ctx, 'M484 66H556L520 36ZM515 40V8H525V40Z', colors[1], 0);
  paint(ctx, 'M1180 330V92Q1220 58 1260 92V330Z', colors[1], 0);
  paint(ctx, 'M1220 96L1290 30L1300 40L1230 106ZM1220 96L1150 30L1140 40L1210 106Z', colors[1], 0);
  paint(
    ctx,
    'M1220 96L1290 162L1300 152L1230 86ZM1220 96L1150 162L1140 152L1210 86Z',
    colors[1],
    0,
  );
  ridge(ctx, 210, 70, 2, colors[0]);
  ridge(ctx, 290, 46, 3, colors[1]);
};

const nearTile = (ctx, colors, night) => {
  ridge(ctx, 250, 78, 2, colors[0]);
  for (let i = 0; i < 9; i++) {
    const x = 90 + i * 186;
    const y = 330 + chance(i) * 70;
    paint(ctx, `M${x} ${y}q30-14 60 0t60 0`, null, 5, colors[1]);
  }
  paint(
    ctx,
    'M740 300V150Q740 128 762 128H812Q834 128 834 150V300H740Z',
    night ? '#6e5f86' : '#eccf8e',
    0,
  );
  dot(ctx, 787, 128, 34, 9, night ? '#7d6d95' : '#f6e2ae');
};

export const createBack = (view, night) => {
  const colors = night ? NIGHT : DAY;
  const scale = Math.min(1.5, view.dpr * Math.max(0.6, Math.min(1.2, view.h / 760)));
  const backdrop = bake(view.w, view.h, 1, ctx => {
    sky(ctx, view.w, view.h, colors.sky);
    if (night)
      for (let i = 0; i < 70; i++)
        dot(
          ctx,
          chance(i) * view.w,
          chance(i + 90) * view.h * 0.5,
          0.8 + chance(i + 40),
          0.8 + chance(i + 40),
          '#fff9ee',
        );
  });
  const far = bake(TILE, TALL, scale, ctx => farTile(ctx, colors.far));
  const near = bake(TILE, TALL, scale, ctx => nearTile(ctx, colors.near, night));
  const unit = Math.max(0.6, Math.min(1.2, view.h / 760));

  const tile = (ctx, image, shift, y) => {
    const wide = TILE * unit;
    let x = -(((shift % wide) + wide) % wide);
    for (; x < view.w; x += wide) ctx.drawImage(image, x, y, wide + 1, TALL * unit);
  };

  return (ctx, camera, ride, time) => {
    const drift = camera.y - (Math.min(ride.x, LIP) / LIP) * 2400;
    const warm = 1 - ride.left;
    const size = (Math.min(view.w, view.h) / 520) * (0.8 + warm * 0.55);
    ctx.drawImage(backdrop, 0, 0, view.w, view.h);
    if (night)
      sun(ctx, view.w * 0.74, view.h * (0.56 - warm * 0.26), size, time, {
        grin: ride.melting,
        night: true,
      });
    else
      sun(ctx, view.w * 0.77, view.h * (0.17 + warm * 0.04), size, time, {
        grin: ride.melting,
        night: false,
      });
    for (let i = 0; i < 4; i++) {
      const span = view.w + 320;
      const x = ((((i * 0.31 + 0.1) * span - camera.x * 0.05 - time * 6) % span) + span) % span;
      cloud(
        ctx,
        x - 160,
        view.h * (0.12 + 0.09 * ((i * 2) % 3)),
        0.5 + 0.18 * (i % 3),
        colors.cloud,
        night ? '#141d44' : INK,
      );
    }
    tile(ctx, far, camera.x * 0.1 * unit, view.h * 0.4 - drift * 0.05);
    tile(ctx, near, camera.x * 0.24 * unit, view.h * 0.5 - drift * 0.12);
  };
};
