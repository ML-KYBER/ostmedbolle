import { addPopup, burstCrumbs } from '../../canvas/particles.js';
import { INK } from '../../front/config.js';
import { ctx } from '../../front/dom.js';
import { sound } from '../../core/sound.js';
import { clamp } from '../../core/numbers.js';
import { boardColors } from '../colors.js';
import { drawDish } from '../marks.js';
import { queueInput } from '../run.js';
import { drawRisingKitchen } from '../scenery.js';
import { BASE_WIDTH, SLICE_HEIGHT } from '../sim/ost.js';
import { drawTable, stage, stageTop } from '../stage.js';

const COLORS = ['#FFD54A', '#FFC23D', '#FFE07A', '#FFB43F'];
const CRUMB_COLORS = ['#FFD54A', '#FFB43F', '#FFF1B8'];
const DROP_KEYS = [' ', 'Enter', 'ArrowDown', 's'];
const RING_TIME = 0.5;

let game = null;
const view = { rise: 0, zoom: 1, fit: 1, base: 0, rings: [] };

const fitView = () => {
  view.fit = clamp(Math.min(stage.width / 480, (stage.height - stageTop()) / 640), 0.55, 1.6);
  view.base = stage.height - Math.max(130, stage.height * 0.21);
};

const toScreenX = x => stage.width / 2 + x * view.fit * view.zoom;
const toScreenY = y => view.base - (y - view.rise) * view.fit * view.zoom;

const effects = {
  miss(x, y) {
    addPopup(toScreenX(x), toScreenY(y + SLICE_HEIGHT) - 20, 'Øv!');
    sound.av();
  },
  perfect(x, width, y, streak) {
    view.rings.push({ x, w: width, y, t: 0 });
    const text = streak > 1 ? `Perfekt ×${streak}` : 'Perfekt!';
    addPopup(toScreenX(x), toScreenY(y + SLICE_HEIGHT) - 24, text, '#C98A00');
    [660, 880, 1100].forEach((base, i) => {
      const pitch = base + streak * 40;
      sound.tone('triangle', pitch, pitch, 0.12, 0.16, i * 0.05);
    });
  },
  cut(x, y) {
    burstCrumbs(toScreenX(x), toScreenY(y + SLICE_HEIGHT / 2), 8, CRUMB_COLORS, 0.6);
    sound.plop(0.35);
  },
  milestone(count) {
    addPopup(stage.width / 2, stageTop() + 70, `${count} skiver!`);
    sound.combo();
  },
};

const riseOf = height => {
  const room = view.base - (stageTop() + (stage.height - stageTop()) * 0.32);
  return Math.max(0, height - room / view.fit);
};

const zoomOut = height => Math.min(1, (view.base - stageTop() - 50) / ((height + 60) * view.fit));

const update = dt => {
  if (!game) return;
  const count = game.layers.length;
  for (const ring of view.rings) ring.t += dt;
  view.rings = view.rings.filter(ring => ring.t < RING_TIME);
  const zoom = game.dead ? zoomOut((count - 1) * SLICE_HEIGHT) : 1;
  const rise = game.dead ? 0 : riseOf(count * SLICE_HEIGHT);
  view.zoom += (zoom - view.zoom) * Math.min(1, dt * 3);
  view.rise += (rise - view.rise) * Math.min(1, dt * (game.dead ? 3 : 6));
};

const drawHoles = (holes, scale) => {
  ctx.fillStyle = 'rgba(201,138,0,.38)';
  for (const { x, y, r } of holes) {
    ctx.beginPath();
    ctx.ellipse(x * scale, y * scale, r * scale * 1.25, r * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
};

const drawSlice = (slice, y, angle = 0, squash = 0) => {
  const scale = view.fit * view.zoom;
  const width = slice.w * scale;
  const height = SLICE_HEIGHT * scale;
  const path = new Path2D();
  ctx.save();
  ctx.translate(
    toScreenX(slice.x),
    toScreenY(y + SLICE_HEIGHT / 2) + (squash ? height * 0.1 * squash : 0),
  );
  ctx.rotate(angle);
  if (squash) ctx.scale(1 + 0.05 * squash, 1 - 0.2 * squash);
  path.roundRect(-width / 2, -height / 2, width, height, Math.min(height * 0.35, width / 2, 8));
  ctx.fillStyle = COLORS[slice.col];
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.fillRect(-width / 2, -height / 2, width, height * 0.24);
  drawHoles(slice.holes, scale);
  ctx.restore();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.stroke(path);
  ctx.restore();
};

const drawBread = (x, y, width, height, scale) => {
  const path = new Path2D();
  path.roundRect(x - width / 2, y, width, height, [
    5 * scale,
    5 * scale,
    height * 0.95,
    height * 0.95,
  ]);
  ctx.fillStyle = '#C98443';
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = '#F3D9A4';
  ctx.fillRect(x - width / 2, y, width, height * 0.3);
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.beginPath();
  ctx.ellipse(
    x - width * 0.18,
    y + height * 0.6,
    width * 0.16,
    height * 0.14,
    -0.2,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();
  ctx.stroke(path);
};

const drawBase = () => {
  const scale = view.fit * view.zoom;
  const width = BASE_WIDTH * scale;
  const height = 40 * scale;
  const x = toScreenX(0);
  const y = toScreenY(0);
  const dishWidth = width * 1.5;
  const dishHeight = dishWidth * 0.2;
  drawTable(y + height + dishHeight * 0.4);
  ctx.save();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = INK;
  drawDish(x, y + (height + dishHeight * 0.25), y + (height + dishHeight * 0.05), dishWidth);
  drawBread(x, y, width, height, scale);
  ctx.restore();
};

const drawMark = number => {
  const y = toScreenY(number * SLICE_HEIGHT);
  if (y < -20 || y > stage.height + 20) return;
  const left = toScreenX(-BASE_WIDTH * 1.1);
  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = boardColors().mark;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(toScreenX(BASE_WIDTH * 1.1), y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = boardColors().markText;
  ctx.fillText(String(number), Math.max(10, left), y - 4);
};

const drawMarks = count => {
  const size = Math.round(22 * Math.max(0.8, view.fit * view.zoom));
  ctx.save();
  ctx.font = `400 ${size}px "Caveat Brush", cursive`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 2;
  for (let number = 10; number <= count + 5; number += 10) drawMark(number);
  ctx.restore();
};

const drawLayers = () => {
  for (let i = 1; i < game.layers.length; i++) {
    const y = (i - 1) * SLICE_HEIGHT;
    const above = toScreenY(y) < -SLICE_HEIGHT * 2;
    const below = toScreenY(y + SLICE_HEIGHT) > stage.height + SLICE_HEIGHT * 2;
    if (!above && !below) drawSlice(game.layers[i], y, 0, game.layers[i].sq);
  }
};

const drawRing = ring => {
  const scale = view.fit * view.zoom;
  const grow = ring.t * 40 * scale;
  ctx.save();
  ctx.strokeStyle = `rgba(232,162,26,${(1 - ring.t / RING_TIME).toFixed(3)})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(
    toScreenX(ring.x) - (ring.w * scale) / 2 - grow,
    toScreenY(ring.y + SLICE_HEIGHT) - grow,
    ring.w * scale + grow * 2,
    SLICE_HEIGHT * scale + grow * 2,
    10,
  );
  ctx.stroke();
  ctx.restore();
};

export const gameView = {
  start(current) {
    game = current;
    view.rise = 0;
    view.zoom = 1;
    view.rings = [];
    fitView();
  },
  update,
  draw() {
    if (!game) return;
    const count = game.layers.length - 1;
    drawRisingKitchen(view.rise * view.fit * view.zoom * 0.5);
    drawMarks(count);
    drawBase();
    drawLayers();
    if (game.act) drawSlice(game.act, count * SLICE_HEIGHT);
    for (const piece of game.fall) drawSlice(piece, piece.y, piece.r);
    view.rings.forEach(drawRing);
  },
  effect(name, ...details) {
    effects[name]?.(...details);
  },
  stop() {
    game = null;
  },
  resize() {
    if (game) fitView();
  },
  down() {
    queueInput('d');
  },
  key(key, down) {
    if (down && DROP_KEYS.includes(key)) queueInput('d');
  },
};
