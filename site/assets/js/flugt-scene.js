import { frames, part, put } from './flugt-sprites.js';
import {
  camera,
  reachAlpha,
  reachEnd,
  screenX,
  screenY,
  worldLeft,
  worldRight,
} from './flugt-camera.js';

const CAVE = '#120E1C',
  DEEP = '#4A120E',
  TILE = 16,
  GROUND_TILE = 4,
  FONDUE_TILE = 2,
  SURFACE = -0.3,
  MASK_SCALE = 0.25,
  ZONE_DARK = [
    [24, 10, 18],
    [26, 13, 10],
    [16, 11, 30],
    [24, 17, 10],
  ],
  ZONE_GLOW = ['255,106,58', '255,150,60', '156,123,255', '255,196,90'],
  PROPS = ['deko-aare', 'deko-fald', 'deko-flok', 'deko-krystal'],
  PROP_Y = { 'deko-aare': 6, 'deko-fald': 10.6, 'deko-flok': 10.3, 'deko-krystal': 0.2 },
  PROP_ALPHA = { 'deko-aare': 0.85, 'deko-fald': 0.85, 'deko-flok': 0.85, 'deko-krystal': 0.55 };

const mask = document.createElement('canvas'),
  glow = document.createElement('canvas'),
  warm = document.createElement('canvas'),
  holes = [],
  propZones = new Map();

let maskKey = '';

export const sceneStats = { holes: 0, far: -99 };

function bakeGlow(canvas, rgb, strength) {
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d'),
    gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, `rgba(${rgb},${strength})`);
  gradient.addColorStop(0.45, `rgba(${rgb},${strength * 0.35})`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
}

bakeGlow(warm, '255,122,58', 0.55);

export function bakeLight(zone) {
  const { width, height, u, ox } = camera,
    key = `${zone}|${Math.round(width)}|${Math.round(height)}|${Math.round(ox / 4)}|${u.toFixed(1)}`;
  if (key === maskKey) return;
  maskKey = key;
  const [r, g, b] = ZONE_DARK[zone],
    dark = alpha => `rgba(${r},${g},${b},${alpha})`;
  mask.width = Math.max(1, Math.ceil(width * MASK_SCALE));
  mask.height = Math.max(1, Math.ceil(height * 2 * MASK_SCALE));
  const m = mask.getContext('2d');
  m.setTransform(MASK_SCALE, 0, 0, MASK_SCALE, 0, 0);
  const lamp = m.createRadialGradient(ox + 3 * u, height, 1.5 * u, ox + 3 * u, height, 10 * u);
  lamp.addColorStop(0, dark(0));
  lamp.addColorStop(0.5, dark(0.06));
  lamp.addColorStop(1, dark(0.34));
  m.fillStyle = lamp;
  m.fillRect(0, 0, width, height * 2);
  const ahead = m.createLinearGradient(ox + 8.5 * u, 0, ox + 9.8 * u, 0);
  ahead.addColorStop(0, dark(0));
  ahead.addColorStop(1, dark(0.76));
  m.fillStyle = ahead;
  m.fillRect(ox + 8.5 * u, 0, width, height * 2);
  const behind = m.createLinearGradient(ox - 2.2 * u, 0, ox - 4.5 * u, 0);
  behind.addColorStop(0, dark(0));
  behind.addColorStop(1, dark(0.5));
  m.fillStyle = behind;
  m.fillRect(0, 0, Math.max(0, ox - 2.2 * u), height * 2);
  bakeGlow(glow, ZONE_GLOW[zone], 0.42);
}

function tiles(ctx, frame, factor, topY) {
  const u = camera.u,
    width = TILE * u,
    offset = (((camera.x * factor * u) % width) + width) % width;
  for (let x = -offset; x < camera.width; x += width)
    put(ctx, frame, x - 0.5, topY, u, (width + 1) / (frame.wU * u), 1);
}

export function drawBack(ctx, zone) {
  const { u, width, height } = camera;
  ctx.fillStyle = CAVE;
  ctx.fillRect(-20, -20, width + 40, height + 40);
  tiles(ctx, frames['bag-fjern'], 0.15, screenY(10.5));
  tiles(ctx, frames['bag-midt'], 0.4, screenY(11));
  const step = 7,
    shift = camera.x * 0.4,
    first = Math.floor((shift - camera.ox / u) / step) - 1,
    last = Math.ceil((shift + (width - camera.ox) / u) / step) + 1;
  for (let k = first; k <= last; k++) {
    if (k % 2) continue;
    if (!propZones.has(k)) propZones.set(k, zone);
    const name = PROPS[propZones.get(k)],
      x = camera.ox + (k * step + 3 - shift) * u;
    ctx.globalAlpha = PROP_ALPHA[name];
    put(ctx, frames[name], x, screenY(PROP_Y[name]), u, 0.9);
  }
  ctx.globalAlpha = 1;
}

export function forgetProps() {
  propZones.clear();
}

export function drawRoof(ctx) {
  const top = screenY(11.8);
  if (top > 0) {
    ctx.fillStyle = CAVE;
    ctx.fillRect(-20, -20, camera.width + 40, top + 21);
  }
  const frame = frames.loft,
    u = camera.u,
    width = TILE * u,
    offset = (((camera.x * u) % width) + width) % width;
  for (let x = -offset; x < camera.width; x += width)
    put(ctx, frame, x - 0.5, top, u, (width + 1) / (frame.wU * u), 1);
}

function collectHoles(game) {
  holes.length = 0;
  const left = worldLeft() - 1,
    right = worldRight() + 1;
  if (game) {
    for (const item of game.items)
      if (item.k === 'pit' && item.x + item.w > left && item.x < right)
        holes.push({ a: item.x, b: item.x + item.w, lake: false });
    for (const lake of game.lakes)
      if (lake.x1 > left && lake.x0 < right) holes.push({ a: lake.x0, b: lake.x1, lake: true });
  }
  holes.sort((p, q) => p.a - q.a);
  return { left, right };
}

function groundSpan(ctx, from, to, alpha = 1) {
  if (to <= from) return;
  const frame = frames.grund,
    u = camera.u,
    top = screenY(0);
  ctx.globalAlpha = alpha;
  for (let k = Math.floor(from / GROUND_TILE); k * GROUND_TILE < to; k++) {
    const start = Math.max(from, k * GROUND_TILE),
      end = Math.min(to, (k + 1) * GROUND_TILE);
    if (end <= start) continue;
    part(
      ctx,
      frame,
      start - k * GROUND_TILE,
      0,
      end - start,
      frame.hU,
      screenX(start) - 0.4,
      top - frame.ayU * u,
      u,
    );
  }
  ctx.globalAlpha = 1;
}

function fondueSpan(ctx, from, to, now) {
  const frame = frames[Math.floor(now / 380) % 2 ? 'fondue-2' : 'fondue-1'],
    u = camera.u,
    top = screenY(SURFACE) - frame.ayU * u;
  for (let k = Math.floor(from / FONDUE_TILE); k * FONDUE_TILE < to; k++) {
    const start = Math.max(from, k * FONDUE_TILE),
      end = Math.min(to, (k + 1) * FONDUE_TILE);
    if (end > start)
      part(
        ctx,
        frame,
        start - k * FONDUE_TILE,
        0,
        end - start,
        frame.hU,
        screenX(start) - 0.4,
        top,
        u,
      );
  }
  ctx.fillStyle = DEEP;
  const bottom = top + frame.hU * u - 1;
  ctx.fillRect(screenX(from), bottom, (to - from) * u, camera.height - bottom + 20);
}

export function drawGround(ctx, game, now, geysers) {
  const { left, right } = collectHoles(game),
    u = camera.u,
    reach = reachEnd(),
    deep = screenY(-1.5) - 1;
  ctx.fillStyle = CAVE;
  ctx.fillRect(-20, deep, camera.width + 40, camera.height - deep + 20);
  sceneStats.holes = 0;
  sceneStats.far = -99;
  let cursor = left;
  for (const hole of holes) {
    if (hole.a >= reach || hole.b <= cursor) continue;
    groundSpan(ctx, cursor, hole.a);
    const end = Math.min(hole.b, reach);
    fondueSpan(ctx, Math.max(hole.a, left), end, now);
    sceneStats.holes++;
    sceneStats.far = Math.max(sceneStats.far, hole.a - camera.x);
    if (hole.a > left) put(ctx, frames['kant-v'], screenX(hole.a), screenY(0), u);
    if (hole.b <= reach) put(ctx, frames['kant-h'], screenX(hole.b), screenY(0), u);
    if (hole.lake) drawGeyserIdle(ctx, hole.a, now, geysers);
    if (hole.b > reach - 1)
      for (let i = 0; i < 16; i++) {
        const from = Math.max(hole.a, reach - 1 + i / 16);
        groundSpan(ctx, from, reach - 1 + (i + 1) / 16, (i + 1) / 17);
      }
    cursor = end;
  }
  groundSpan(ctx, cursor, right);
}

function drawGeyserIdle(ctx, x, now, geysers) {
  for (const geyser of geysers) if (Math.abs(geyser.x - x - 0.6) < 0.01) return;
  const alpha = reachAlpha(x, x + 1.2);
  if (!alpha) return;
  ctx.globalAlpha = alpha;
  const bob = 0.85 + 0.15 * Math.sin(now * 0.012);
  put(ctx, frames['gejser-1'], screenX(x + 0.6), screenY(SURFACE), camera.u, 0.9, bob);
  ctx.globalAlpha = 1;
}

export function drawGeysers(ctx, geysers) {
  const u = camera.u;
  for (const geyser of geysers) {
    const t = geyser.t / geyser.life,
      index = t < 0.15 ? 2 : t < 0.7 ? 4 : t < 0.85 ? 3 : 2;
    put(ctx, frames[`gejser-${index}`], screenX(geyser.x), screenY(SURFACE), u, 1, geyser.tall);
  }
}

export function drawStones(ctx, game, alphaOf) {
  if (!game) return;
  const u = camera.u,
    down = frames['drypsten-ned'],
    up = frames['drypsten-op'];
  for (const item of game.items) {
    if (item.k !== 'gap') continue;
    const centre = item.x + item.w / 2,
      alpha = alphaOf(item, centre - 0.7, centre + 0.7);
    if (!alpha) continue;
    ctx.globalAlpha = alpha;
    const below = Math.min(up.hU, item.lo + 1.8);
    part(ctx, up, 0, 0, up.wU, below, screenX(centre) - 0.7 * u, screenY(item.lo), u);
    const above = Math.min(down.hU, 12 - item.hi);
    part(
      ctx,
      down,
      0,
      down.hU - above,
      down.wU,
      above,
      screenX(centre) - 0.7 * u,
      screenY(item.hi + above),
      u,
    );
  }
  ctx.globalAlpha = 1;
}

export function drawFront(ctx) {
  const frame = frames.for,
    u = camera.u,
    width = TILE * u,
    bottom = Math.max(camera.height, screenY(-2.4)),
    offset = (((camera.x * 1.3 * u) % width) + width) % width;
  for (let x = -offset; x < camera.width; x += width)
    put(ctx, frame, x - 0.5, bottom, u, (width + 1) / (frame.wU * u), 1);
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

export const lightPixels = () => mask.width * mask.height + 2 * 64 * 64;
