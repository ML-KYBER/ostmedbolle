import { ASSET_VERSION } from '../core/config.js';
import { camera, screenX, screenY } from './camera.js';

const SPRITE = `assets/heist.svg?v=${ASSET_VERSION}`;
const TALL = 1.42;
const BODY = [140, 190];
const FEET = 186;
const LAMP = [40, 24];
const ENTER = 3.2;
const PULSE = 1;
const TRAIL = 240;
const RETRY_MS = 1000;
const OFFICERS = [
  { spot: 1.12, size: 1, delay: 0, reach: 1 },
  { spot: 1.72, size: 0.94, delay: 0.11, reach: 1.62 },
];

const pictures = { body: null, lamp: null, glow: null, unit: 0 };
let source = null;
let baking = 0;
let failedAt = -Infinity;

export const police = { on: false, still: false, seen: 0 };

const officers = OFFICERS.map((officer, n) => ({
  ...officer,
  behind: officer.spot + ENTER,
  x: 0,
  y: 0,
  phase: n * 1.7,
  moving: false,
  lampX: undefined,
  lampY: undefined,
}));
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

const unitNow = () => Math.max(16, Math.round(camera.u * Math.min(2, devicePixelRatio || 1)));

const bake = () => {
  const unit = unitNow();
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
    officer.behind = officer.spot + (still ? 0 : ENTER);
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

const leaveTrail = ({ x, y }) => {
  const last = trail[trail.length - 1];
  if (last && x <= last[0]) return;
  trail.push([x, Math.max(0, y)]);
  if (trail.length > TRAIL) trail.shift();
};

const catchUp = (officer, end, dt) => {
  const goal = end - officer.reach;
  const next = police.still ? goal : Math.min(goal, officer.x + dt * 4.5);
  officer.moving = !police.still && next < goal - 0.01;
  officer.x = Math.max(officer.x, next);
};

const follow = (officer, x, dt, halted) => {
  officer.moving = !police.still && !halted;
  if (!halted) officer.behind = Math.max(officer.spot, officer.behind - dt * ENTER * 1.4);
  officer.x = x - officer.behind;
};

const drawOfficer = (ctx, officer) => {
  const { u } = camera;
  const step = officer.moving && officer.y < 0.02 ? Math.abs(Math.sin(officer.phase)) : 0;
  const tall = TALL * officer.size;
  const wide = (tall * BODY[0]) / BODY[1];
  const x = screenX(officer.x);
  const y = screenY(officer.y + step * 0.09);
  ctx.save();
  ctx.translate(x, y);
  if (officer.moving) ctx.rotate(0.1 + Math.sin(officer.phase) * 0.03);
  const top = ((-TALL * officer.size * FEET) / BODY[1]) * u;
  ctx.drawImage(pictures.body, (-wide / 2) * u, top, wide * u, tall * u);
  const lampWide = wide * 0.3;
  ctx.drawImage(
    pictures.lamp,
    (-lampWide / 2 + wide * 0.02) * u,
    ((-TALL * officer.size * (FEET - 34)) / BODY[1] - lampWide * 0.55) * u,
    lampWide * u,
    lampWide * 0.6 * u,
  );
  ctx.restore();
  if (x + wide * u * 0.3 > 0 && x - wide * u * 0.3 < camera.width) police.seen++;
  officer.lampX = x;
  officer.lampY = y - tall * ((FEET - 30) / BODY[1]) * u;
};

export function drawPolice(ctx, game, runner, dt, halted, crashX) {
  if (!police.on || !game) return;
  if (pictures.unit !== unitNow()) bake();
  if (!game.over && !halted) leaveTrail(runner);
  if (!pictures.body) return;
  police.seen = 0;
  const speed = game.speed || 7;
  for (let n = officers.length - 1; n >= 0; n--) {
    const officer = officers[n];
    if (game.over) catchUp(officer, crashX, dt);
    else follow(officer, runner.x, dt, halted);
    officer.y = heightAt(officer.x - officer.delay * speed);
    if (officer.moving) officer.phase += dt * speed * 1.6;
    drawOfficer(ctx, officer);
  }
}

export function drawPoliceLight(ctx, clock, dx, dy) {
  if (!police.on || !pictures.glow) return;
  const pulse = police.still ? 0.7 : 0.55 + 0.4 * Math.sin((clock / 1000) * Math.PI * 2 * PULSE);
  const size = 1.5 * camera.u * (0.85 + pulse * 0.3);
  ctx.globalCompositeOperation = 'lighter';
  for (const { lampX, lampY } of officers) {
    if (lampX === undefined) continue;
    ctx.globalAlpha = pulse;
    ctx.drawImage(pictures.glow, lampX + dx - size / 2, lampY + dy - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
