import { pickRandom, randomBetween } from '../core/random.js';

export const crumbs = [];
export const popups = [];

export function burstCrumbs(x, y, count, colors, speed = 1) {
  for (let i = 0; i < count; i++) {
    const angle = randomBetween(-Math.PI * 0.95, -Math.PI * 0.05);
    const velocity = randomBetween(80, 260) * speed;
    crumbs.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      r: randomBetween(0, 6.3),
      vr: randomBetween(-8, 8),
      s: randomBetween(2, 5),
      c: pickRandom(colors),
      l: randomBetween(0.6, 1.1),
      t: 0,
    });
  }
}

export function addPopup(x, y, text, color = '#E0501D') {
  popups.push({ x, y, txt: text, col: color, t: 0 });
}
