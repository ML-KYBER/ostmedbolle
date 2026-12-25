import { camera, reachAlpha, reachEnd, screenX, screenY, worldLeft, worldRight } from './camera.js';
import { frames, put, putColumns, putRows } from './sprites.js';

const CAVE = '#120E1C';
const DEEP = '#4A120E';
const TILE = 16;
const GROUND_TILE = 4;
const FONDUE_TILE = 2;
const SURFACE = -0.3;
const PROP_STEP = 7;
const FADE_STEPS = 16;
const PROPS = [
  { name: 'deko-aare', y: 6, alpha: 0.85 },
  { name: 'deko-fald', y: 10.6, alpha: 0.85 },
  { name: 'deko-flok', y: 10.3, alpha: 0.85 },
  { name: 'deko-krystal', y: 0.2, alpha: 0.55 },
];

const holes = [];
const propZones = new Map();

export const sceneStats = { far: -99 };

function drawTiles(ctx, frame, factor, y) {
  const { u } = camera;
  const width = TILE * u;
  const offset = (((camera.x * factor * u) % width) + width) % width;
  for (let x = -offset; x < camera.width; x += width)
    put(ctx, frame, x - 0.5, y, (width + 1) / (frame.wU * u), 1);
}

const drawProps = (ctx, zone) => {
  const { u, ox, width } = camera;
  const shift = camera.x * 0.4;
  const first = Math.floor((shift - ox / u) / PROP_STEP) - 1;
  const last = Math.ceil((shift + (width - ox) / u) / PROP_STEP) + 1;
  for (let k = first; k <= last; k++) {
    if (k % 2) continue;
    if (!propZones.has(k)) propZones.set(k, zone);
    const { name, y, alpha } = PROPS[propZones.get(k)];
    ctx.globalAlpha = alpha;
    put(ctx, frames[name], ox + (k * PROP_STEP + 3 - shift) * u, screenY(y), 0.9);
  }
  ctx.globalAlpha = 1;
};

export function drawBack(ctx, zone) {
  ctx.fillStyle = CAVE;
  ctx.fillRect(-20, -20, camera.width + 40, camera.height + 40);
  drawTiles(ctx, frames['bag-fjern'], 0.15, screenY(10.5));
  drawTiles(ctx, frames['bag-midt'], 0.4, screenY(11));
  drawProps(ctx, zone);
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
  drawTiles(ctx, frames.loft, 1, top);
}

function collectHoles(game, left, right) {
  holes.length = 0;
  if (!game) return;
  for (const item of game.items)
    if (item.k === 'pit' && item.x + item.w > left && item.x < right)
      holes.push({ start: item.x, end: item.x + item.w, lake: false });
  for (const lake of game.lakes)
    if (lake.x1 > left && lake.x0 < right) holes.push({ start: lake.x0, end: lake.x1, lake: true });
  holes.sort((a, b) => a.start - b.start);
}

function drawSpan(ctx, frame, tile, from, to, y) {
  const top = screenY(y) - frame.ayU * camera.u;
  for (let k = Math.floor(from / tile); k * tile < to; k++) {
    const start = Math.max(from, k * tile);
    const end = Math.min(to, (k + 1) * tile);
    if (end > start)
      putColumns(ctx, frame, start - k * tile, end - start, screenX(start) - 0.4, top);
  }
}

function drawFloor(ctx, from, to, alpha = 1) {
  if (to <= from) return;
  ctx.globalAlpha = alpha;
  drawSpan(ctx, frames.grund, GROUND_TILE, from, to, 0);
  ctx.globalAlpha = 1;
}

function drawFondue(ctx, from, to, now) {
  const { u, height } = camera;
  const frame = frames[Math.floor(now / 380) % 2 ? 'fondue-2' : 'fondue-1'];
  drawSpan(ctx, frame, FONDUE_TILE, from, to, SURFACE);
  ctx.fillStyle = DEEP;
  const bottom = screenY(SURFACE) - frame.ayU * u + frame.hU * u - 1;
  ctx.fillRect(screenX(from), bottom, (to - from) * u, height - bottom + 20);
}

function fadeFloorIn(ctx, start, reach) {
  for (let i = 0; i < FADE_STEPS; i++) {
    const from = Math.max(start, reach - 1 + i / FADE_STEPS);
    drawFloor(ctx, from, reach - 1 + (i + 1) / FADE_STEPS, (i + 1) / (FADE_STEPS + 1));
  }
}

function drawRestingGeyser(ctx, x, now, geysers) {
  for (const geyser of geysers) if (Math.abs(geyser.x - x - 0.6) < 0.01) return;
  const alpha = reachAlpha(x, x + 1.2);
  if (!alpha) return;
  ctx.globalAlpha = alpha;
  const bob = 0.85 + 0.15 * Math.sin(now * 0.012);
  put(ctx, frames['gejser-1'], screenX(x + 0.6), screenY(SURFACE), 0.9, bob);
  ctx.globalAlpha = 1;
}

export function drawGround(ctx, game, now, geysers) {
  const left = worldLeft() - 1;
  const right = worldRight() + 1;
  collectHoles(game, left, right);
  const reach = reachEnd();
  const deep = screenY(-1.5) - 1;
  ctx.fillStyle = CAVE;
  ctx.fillRect(-20, deep, camera.width + 40, camera.height - deep + 20);
  sceneStats.far = -99;
  let cursor = left;
  for (const { start, end, lake } of holes) {
    if (start >= reach || end <= cursor) continue;
    drawFloor(ctx, cursor, start);
    cursor = Math.min(end, reach);
    drawFondue(ctx, Math.max(start, left), cursor, now);
    sceneStats.far = Math.max(sceneStats.far, start - camera.x);
    if (start > left) put(ctx, frames['kant-v'], screenX(start), screenY(0));
    if (end <= reach) put(ctx, frames['kant-h'], screenX(end), screenY(0));
    if (lake) drawRestingGeyser(ctx, start, now, geysers);
    if (end > reach - 1) fadeFloorIn(ctx, start, reach);
  }
  drawFloor(ctx, cursor, right);
}

const geyserFrame = share => {
  if (share < 0.15) return frames['gejser-2'];
  if (share < 0.7) return frames['gejser-4'];
  return frames[share < 0.85 ? 'gejser-3' : 'gejser-2'];
};

export function drawGeysers(ctx, geysers) {
  for (const { x, t, life, tall } of geysers)
    put(ctx, geyserFrame(t / life), screenX(x), screenY(SURFACE), 1, tall);
}

export function drawStones(ctx, game, alphaOf) {
  if (!game) return;
  const { u } = camera;
  const down = frames['drypsten-ned'];
  const up = frames['drypsten-op'];
  for (const item of game.items) {
    if (item.k !== 'gap') continue;
    const centre = item.x + item.w / 2;
    const alpha = alphaOf(item, centre - 0.7, centre + 0.7);
    if (!alpha) continue;
    ctx.globalAlpha = alpha;
    const left = screenX(centre) - 0.7 * u;
    putRows(ctx, up, 0, Math.min(up.hU, item.lo + 1.8), left, screenY(item.lo));
    const above = Math.min(down.hU, 12 - item.hi);
    putRows(ctx, down, down.hU - above, above, left, screenY(item.hi + above));
  }
  ctx.globalAlpha = 1;
}

export function drawFront(ctx) {
  drawTiles(ctx, frames.for, 1.3, Math.max(camera.height, screenY(-2.4)));
}
