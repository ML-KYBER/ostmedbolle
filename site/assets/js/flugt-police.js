import { ASSET_VERSION } from './config.js';
import { camera, screenX, screenY } from './flugt-camera.js';

const SPRITE = `assets/heist.svg?v=${ASSET_VERSION}`;
const TALL = 1.42;
const BODY = [140, 190];
const FEET = 186;
const LAMP = [40, 24];
const SPOTS = [1.12, 1.72];
const SIZES = [1, 0.94];
const DELAYS = [0, 0.11];
const ENTER = 3.2;
const CATCH = [1, 1.62];
const PULSE = 1;
const TRAIL = 240;

const pictures = { body: null, lamp: null, glow: null, unit: 0 };
let source = null;
let baking = 0;
let failedAt = -Infinity;
const RETRY_MS = 1000;

export const police = { on: false, still: false, seen: 0 };

const officers = SPOTS.map((spot, n) => ({ d: spot + ENTER, x: 0, y: 0, phase: n * 1.7 }));
const trail = [];

const symbol = (text, id, [w, h], width) => {
  const found = new RegExp(`<symbol id="${id}" viewBox="[^"]*">([\\s\\S]*?)</symbol>`).exec(text);
  if (!found) throw new Error(id);
  const height = Math.round((width * h) / w);
  return {
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${w} ${h}">${found[1]}</svg>`,
    )}`,
    width,
    height,
  };
};

const raster = ({ url, width, height }) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(image, 0, 0, width, height);
      resolve(canvas);
    };
    image.onerror = reject;
    image.src = url;
  });

const glowOf = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const light = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  light.addColorStop(0, 'rgba(140, 200, 255, 0.95)');
  light.addColorStop(0.35, 'rgba(77, 168, 255, 0.45)');
  light.addColorStop(1, 'rgba(77, 168, 255, 0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 64, 64);
  return canvas;
};

const bake = () => {
  const ratio = Math.min(2, devicePixelRatio || 1);
  const unit = Math.max(16, Math.round(camera.u * ratio));
  if (unit === pictures.unit || unit === baking || performance.now() - failedAt < RETRY_MS) return;
  baking = unit;
  const wide = Math.round(((TALL * unit) / BODY[1]) * BODY[0]);
  (source ||= fetch(SPRITE).then(answer => (answer.ok ? answer.text() : Promise.reject())))
    .then(text =>
      Promise.all([
        raster(symbol(text, 'betjent', BODY, wide)),
        raster(symbol(text, 'politi-lampe', LAMP, Math.round(wide * 0.3))),
      ]),
    )
    .then(([body, lamp]) => {
      if (baking !== unit) return;
      Object.assign(pictures, { body, lamp, unit, glow: pictures.glow || glowOf() });
      baking = 0;
    })
    .catch(() => {
      source = null;
      baking = 0;
      failedAt = performance.now();
    });
};

export function setPolice(on, still = false) {
  police.on = on;
  police.still = still;
  police.seen = 0;
  trail.length = 0;
  officers.forEach((officer, n) => {
    officer.d = SPOTS[n] + (still ? 0 : ENTER);
    officer.phase = n * 1.7;
  });
  if (on) bake();
}

const heightAt = x => {
  for (let i = trail.length - 1; i > 0; i--) {
    const [ax, ay] = trail[i - 1];
    const [bx, by] = trail[i];
    if (ax <= x && x <= bx) return bx > ax ? ay + ((by - ay) * (x - ax)) / (bx - ax) : by;
  }
  return trail.length && x < trail[0][0] ? trail[0][1] : 0;
};

export function drawPolice(ctx, game, runner, dt, halted, crashX) {
  if (!police.on || !game) return;
  if (pictures.unit !== Math.max(16, Math.round(camera.u * Math.min(2, devicePixelRatio || 1))))
    bake();
  const last = trail[trail.length - 1];
  if (!game.over && !halted && (!last || runner.x > last[0])) {
    trail.push([runner.x, Math.max(0, runner.y)]);
    if (trail.length > TRAIL) trail.shift();
  }
  if (!pictures.body) return;
  const u = camera.u;
  const still = police.still;
  police.seen = 0;
  const end = game.over ? crashX : null;
  for (let n = officers.length - 1; n >= 0; n--) {
    const officer = officers[n];
    let moving = !halted;
    if (end !== null) {
      const goal = end - CATCH[n];
      const next = still ? goal : Math.min(goal, officer.x + dt * 4.5);
      moving = !still && next < goal - 0.01;
      officer.x = Math.max(officer.x, next);
    } else {
      if (!halted) officer.d = Math.max(SPOTS[n], officer.d - dt * ENTER * 1.4);
      officer.x = runner.x - officer.d;
    }
    officer.y = heightAt(officer.x - DELAYS[n] * (game.speed || 7));
    if (moving && !still) officer.phase += dt * (game.speed || 7) * 1.6;
    const step = moving && !still && officer.y < 0.02 ? Math.abs(Math.sin(officer.phase)) : 0;
    const size = SIZES[n];
    const wide = (TALL * size * BODY[0]) / BODY[1];
    const sx = screenX(officer.x);
    const sy = screenY(officer.y + step * 0.09);
    ctx.save();
    ctx.translate(sx, sy);
    if (moving && !still) ctx.rotate(0.1 + Math.sin(officer.phase) * 0.03);
    ctx.drawImage(
      pictures.body,
      (-wide / 2) * u,
      ((-TALL * size * FEET) / BODY[1]) * u,
      wide * u,
      TALL * size * u,
    );
    const lampWide = wide * 0.3;
    ctx.drawImage(
      pictures.lamp,
      (-lampWide / 2 + wide * 0.02) * u,
      ((-TALL * size * (FEET - 34)) / BODY[1] - lampWide * 0.55) * u,
      lampWide * u,
      lampWide * 0.6 * u,
    );
    ctx.restore();
    if (sx + wide * u * 0.3 > 0 && sx - wide * u * 0.3 < camera.width) police.seen++;
    officer.sx = sx;
    officer.sy = sy - TALL * size * ((FEET - 30) / BODY[1]) * u;
  }
}

export function drawPoliceLight(ctx, clock, dx, dy) {
  if (!police.on || !pictures.glow) return;
  const u = camera.u;
  const pulse = police.still ? 0.7 : 0.55 + 0.4 * Math.sin((clock / 1000) * Math.PI * 2 * PULSE);
  ctx.globalCompositeOperation = 'lighter';
  for (const officer of officers) {
    if (officer.sx === undefined) continue;
    const size = 1.5 * u * (0.85 + pulse * 0.3);
    ctx.globalAlpha = pulse;
    ctx.drawImage(
      pictures.glow,
      officer.sx + dx - size / 2,
      officer.sy + dy - size / 2,
      size,
      size,
    );
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
