import { BUN_ASPECT, SPRITE_HEIGHT, SPRITE_WIDTH } from '../front/config.js';
import { ctx } from '../front/dom.js';
import { makeCanvas } from '../core/pictures.js';

export const bunSprites = [];
export const burntSprites = [];
export const goldenSprites = [];

export function bakeSprite(img, tint) {
  const [canvas, spriteCtx] = makeCanvas(SPRITE_WIDTH, SPRITE_HEIGHT);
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
