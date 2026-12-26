import { clamp } from '../core/numbers.js';
import { pickRandom, randomBetween } from '../core/random.js';
import { state } from '../front/state.js';
import {
  BREAD_COLORS,
  BUN_ASPECT,
  INK,
  SPRITE_HEIGHT,
  SPRITE_WIDTH,
  reducedMotion,
} from '../front/config.js';
import { makeCanvas } from '../core/pictures.js';
import { sound } from '../core/sound.js';
import { bunSprites } from './sprites.js';
import { burstCrumbs } from './particles.js';

export const ambientBuns = [];

export function respawnAmbientBun(bun, fromTop) {
  const small = state.width < 600;
  bun.w = randomBetween(small ? 54 : 64, small ? 92 : 116);
  bun.s = pickRandom(bunSprites);
  bun.own = false;
  bun.bites = 0;
  bun.die = 0;
  bun.pop = 0;
  bun.x = randomBetween(-0.05, 1.05) * state.width;
  bun.y = fromTop && !reducedMotion ? -bun.w : randomBetween(0, state.height);
  bun.vy = reducedMotion ? 0 : 14 + bun.w * 0.3;
  bun.r = randomBetween(-0.5, 0.5);
  bun.vr = reducedMotion ? 0 : randomBetween(-0.25, 0.25);
  bun.ph = randomBetween(0, 6.3);
  bun.f = Math.random() < 0.5 ? -1 : 1;
  return bun;
}

export function fillAmbientBuns() {
  const count = Math.round(clamp((state.width * state.height) / 70000, 6, 14));
  while (ambientBuns.length < count) ambientBuns.push(respawnAmbientBun({}, false));
  ambientBuns.length = count;
  ambientBuns.sort((first, second) => first.w - second.w);
}

function toBunSpace(bun, pointX, pointY) {
  const dx = pointX - bun.x;
  const dy = pointY - bun.y;
  const cos = Math.cos(bun.r);
  const sin = Math.sin(bun.r);
  return [(dx * cos + dy * sin) * bun.f, -dx * sin + dy * cos];
}

export function hitsBun(bun, pointX, pointY, scale) {
  const [localX, localY] = toBunSpace(bun, pointX, pointY);
  return (
    (localX / (bun.w * 0.45 * scale)) ** 2 + (localY / (bun.w * BUN_ASPECT * 0.46 * scale)) ** 2 <=
    1
  );
}

const ownSprite = bun => {
  if (bun.own) return;
  const [canvas, pen] = makeCanvas(SPRITE_WIDTH, SPRITE_HEIGHT);
  pen.drawImage(bun.s, 0, 0);
  bun.s = canvas;
  bun.own = true;
};

const biteCircles = angle => {
  const radius = SPRITE_WIDTH * 0.17;
  const centerX = SPRITE_WIDTH / 2 + Math.cos(angle) * (SPRITE_WIDTH * 0.44 + radius * 0.25);
  const centerY = SPRITE_HEIGHT / 2 + Math.sin(angle) * (SPRITE_HEIGHT * 0.44 + radius * 0.25);
  const circles = [[centerX, centerY, radius * 0.8]];
  for (const spread of [-0.95, -0.32, 0.32, 0.95])
    circles.push([
      centerX + Math.cos(angle + Math.PI + spread) * radius * 0.62,
      centerY + Math.sin(angle + Math.PI + spread) * radius * 0.62,
      radius * 0.42,
    ]);
  return circles;
};

const cutBite = (spriteCtx, circles) => {
  spriteCtx.globalCompositeOperation = 'destination-out';
  spriteCtx.beginPath();
  for (const [x, y, radius] of circles) {
    spriteCtx.moveTo(x + radius, y);
    spriteCtx.arc(x, y, radius, 0, Math.PI * 2);
  }
  spriteCtx.fill();
  spriteCtx.globalCompositeOperation = 'source-atop';
  for (const [color, lineWidth] of [
    ['#F6E2B8', SPRITE_WIDTH * 0.05],
    [INK, SPRITE_WIDTH * 0.022],
  ]) {
    spriteCtx.strokeStyle = color;
    spriteCtx.lineWidth = lineWidth;
    for (const [x, y, radius] of circles) {
      spriteCtx.beginPath();
      spriteCtx.arc(x, y, radius, 0, Math.PI * 2);
      spriteCtx.stroke();
    }
  }
  spriteCtx.globalCompositeOperation = 'source-over';
};

export function biteBun(bun, pointX, pointY) {
  ownSprite(bun);
  const [localX, localY] = toBunSpace(bun, pointX, pointY);
  const edgeX = localX / (bun.w * 0.45);
  const edgeY = localY / (bun.w * BUN_ASPECT * 0.46);
  const angle = Math.hypot(edgeX, edgeY) < 0.2 ? randomBetween(0, 6.3) : Math.atan2(edgeY, edgeX);
  cutBite(bun.s.getContext('2d'), biteCircles(angle));
  bun.bites++;
  bun.pop = 1;
  sound.crunch();
  burstCrumbs(pointX, pointY, 9, BREAD_COLORS);
  if (bun.bites >= 3) {
    bun.die = 0.001;
    burstCrumbs(bun.x, bun.y, 22, BREAD_COLORS, 1.2);
  }
}
