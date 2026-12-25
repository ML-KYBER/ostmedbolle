import { BUN_ASPECT, SPRITE_HEIGHT, SPRITE_WIDTH } from '../core/config.js';
import { ctx } from '../core/dom.js';

export const bunSprites = [],
  burntSprites = [],
  goldenSprites = [];

export const loadImage = src =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

export function bakeSprite(img, tint) {
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_WIDTH;
  canvas.height = SPRITE_HEIGHT;
  const spriteCtx = canvas.getContext('2d');
  spriteCtx.drawImage(img, 0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
  if (tint) {
    spriteCtx.globalCompositeOperation = 'source-atop';
    spriteCtx.fillStyle = tint;
    spriteCtx.fillRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
  }
  return canvas;
}

export function drawBun(bun, scale, alpha, offsetY = 0, extraRotation = 0) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(bun.x, bun.y + offsetY);
  ctx.rotate(bun.r + extraRotation);
  ctx.scale(bun.f * scale, scale);
  ctx.drawImage(bun.s, -bun.w / 2, (-bun.w * BUN_ASPECT) / 2, bun.w, bun.w * BUN_ASPECT);
  ctx.restore();
}
