import { camera } from './camera.js';

const MASK_SCALE = 0.25;
const GLOW_SIZE = 64;
const ZONE_DARK = [
  [24, 10, 18],
  [26, 13, 10],
  [16, 11, 30],
  [24, 17, 10],
];
const ZONE_GLOW = ['255,106,58', '255,150,60', '156,123,255', '255,196,90'];

const mask = document.createElement('canvas');
const glow = document.createElement('canvas');
const warm = document.createElement('canvas');

let maskKey = '';

function bakeGlow(canvas, rgb, strength) {
  canvas.width = canvas.height = GLOW_SIZE;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, `rgba(${rgb},${strength})`);
  gradient.addColorStop(0.45, `rgba(${rgb},${strength * 0.35})`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
}

bakeGlow(warm, '255,122,58', 0.55);

const bakeMask = zone => {
  const { width, height, u, ox } = camera;
  const dark = alpha => `rgba(${ZONE_DARK[zone]},${alpha})`;
  mask.width = Math.max(1, Math.ceil(width * MASK_SCALE));
  mask.height = Math.max(1, Math.ceil(height * 2 * MASK_SCALE));
  const ctx = mask.getContext('2d');
  ctx.setTransform(MASK_SCALE, 0, 0, MASK_SCALE, 0, 0);
  const lamp = ctx.createRadialGradient(ox + 3 * u, height, 1.5 * u, ox + 3 * u, height, 10 * u);
  lamp.addColorStop(0, dark(0));
  lamp.addColorStop(0.5, dark(0.06));
  lamp.addColorStop(1, dark(0.34));
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, width, height * 2);
  const ahead = ctx.createLinearGradient(ox + 8.5 * u, 0, ox + 9.8 * u, 0);
  ahead.addColorStop(0, dark(0));
  ahead.addColorStop(1, dark(0.76));
  ctx.fillStyle = ahead;
  ctx.fillRect(ox + 8.5 * u, 0, width, height * 2);
  const behind = ctx.createLinearGradient(ox - 2.2 * u, 0, ox - 4.5 * u, 0);
  behind.addColorStop(0, dark(0));
  behind.addColorStop(1, dark(0.5));
  ctx.fillStyle = behind;
  ctx.fillRect(0, 0, Math.max(0, ox - 2.2 * u), height * 2);
};

export function bakeLight(zone) {
  const { width, height, u, ox } = camera;
  const key = `${zone}|${Math.round(width)}|${Math.round(height)}|${Math.round(ox / 4)}|${u.toFixed(1)}`;
  if (key === maskKey) return;
  maskKey = key;
  bakeMask(zone);
  bakeGlow(glow, ZONE_GLOW[zone], 0.42);
}

export function drawDark(ctx, runnerX, runnerY) {
  const { width, height, u } = camera;
  ctx.drawImage(mask, 0, runnerY - height, width, height * 2);
  ctx.globalCompositeOperation = 'lighter';
  const size = 6.5 * u;
  ctx.drawImage(glow, runnerX - size / 2 + 0.6 * u, runnerY - size / 2, size, size);
  ctx.globalCompositeOperation = 'source-over';
}

export function drawWarmGlow(ctx, x, y, size) {
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(warm, x - size / 2, y - size / 2, size, size);
  ctx.globalCompositeOperation = 'source-over';
}

export const lightPixels = () => mask.width * mask.height + 2 * GLOW_SIZE * GLOW_SIZE;
