import { clamp } from '../../core/numbers.js';
import { randomBetween } from '../../core/random.js';
import { addPopup, burstCrumbs } from '../../canvas/particles.js';
import { bunSprites, burntSprites, drawBun, goldenSprites } from '../../canvas/sprites.js';
import { BREAD_COLORS, GOLD_COLORS, INK } from '../../front/config.js';
import { ctx } from '../../front/dom.js';
import { sound } from '../../core/sound.js';
import { state } from '../../front/state.js';
import { boardColors } from '../colors.js';
import { drawBoard, drawStar } from '../marks.js';
import { queueInput } from '../run.js';
import { drawScenery } from '../scenery.js';
import { stage, stageTop } from '../stage.js';

const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 's', 'a', 'd'];
const CHEESE_COLORS = ['#FFD54A', '#FFB43F', '#FFF1B8'];
const SWIPE_LENGTH = 20;

let game = null;
let swipe = null;
const view = { cell: 30, left: 0, top: 0, blink: 2 };

const fitView = () => {
  const top = stageTop() + 10;
  const width = stage.width - 24;
  const height = stage.height - top - 18;
  view.cell = Math.max(8, Math.floor(Math.min(width / game.cols, height / game.rows)));
  view.left = Math.round((stage.width - view.cell * game.cols) / 2);
  view.top = Math.round(top + (height - view.cell * game.rows) / 2);
};

const cellCenter = ({ x, y }) => [
  view.left + (x + 0.5) * view.cell,
  view.top + (y + 0.5) * view.cell,
];

const effects = {
  die(head) {
    const [x, y] = cellCenter(head);
    burstCrumbs(x, y, 22, BREAD_COLORS, 1.2);
    addPopup(x, y - view.cell, 'Av!');
    sound.av();
  },
  eat(item, golden) {
    const [x, y] = cellCenter(item);
    if (golden) burstCrumbs(x, y, 24, GOLD_COLORS, 1.2);
    else burstCrumbs(x, y, 12, CHEESE_COLORS, 0.8);
    addPopup(x, y - view.cell * 0.6, golden ? '+5' : '+1', golden ? '#C98A00' : '#E0501D');
    if (golden) sound.gold();
    else sound.crunch();
  },
  full() {
    addPopup(stage.width / 2, stage.height * 0.4, 'Fuld plade!');
    sound.combo();
  },
  goldGone(item) {
    const [x, y] = cellCenter(item);
    burstCrumbs(x, y, 10, GOLD_COLORS, 0.6);
  },
};

const drawChecks = (left, top) => {
  const { cell } = view;
  ctx.fillStyle = boardColors().check;
  for (let y = 0; y < game.rows; y++)
    for (let x = y & 1; x < game.cols; x += 2)
      ctx.fillRect(left + x * cell, top + y * cell, cell, cell);
};

const drawField = () => {
  const { cell, left, top } = view;
  const corner = Math.min(18, cell * 0.6);
  drawBoard(left, top, cell * game.cols, cell * game.rows, corner, drawChecks);
};

const drawCheese = food => {
  const [x, y] = cellCenter(food);
  const size = view.cell * Math.min(1, food.t * 5) * (1 + Math.sin(food.t * 5) * 0.05);
  if (size <= 0) return;
  const wedge = new Path2D();
  ctx.save();
  ctx.translate(x, y);
  wedge.moveTo(-0.42 * size, 0.3 * size);
  wedge.lineTo(0.42 * size, 0.3 * size);
  wedge.lineTo(0.42 * size, -0.3 * size);
  wedge.closePath();
  ctx.fillStyle = '#FFD54A';
  ctx.fill(wedge);
  ctx.save();
  ctx.clip(wedge);
  ctx.fillStyle = '#FFB43F';
  ctx.fillRect(-0.42 * size, 0.19 * size, 0.84 * size, 0.11 * size);
  ctx.fillStyle = 'rgba(201,138,0,.45)';
  for (const [holeX, holeY, radius] of [
    [0.24, 0.02, 0.08],
    [0.04, 0.14, 0.055],
    [0.32, -0.15, 0.05],
  ]) {
    ctx.beginPath();
    ctx.arc(holeX * size, holeY * size, radius * size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.6, view.cell * 0.07);
  ctx.strokeStyle = INK;
  ctx.stroke(wedge);
  ctx.restore();
};

const drawSmoke = (x, y) => {
  ctx.save();
  ctx.strokeStyle = 'rgba(107,90,76,.55)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const startX = x + side * view.cell * 0.14;
    ctx.beginPath();
    ctx.moveTo(startX, y);
    for (let j = 1; j <= 5; j++)
      ctx.lineTo(startX + Math.sin(state.now * 0.006 + j + side) * 2.5, y - j * view.cell * 0.09);
    ctx.stroke();
  }
  ctx.restore();
};

const drawRock = rock => {
  const [x, y] = cellCenter(rock);
  const glow = boardColors().rockGlow;
  if (glow) {
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, view.cell * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
  const sprite = burntSprites[(rock.x + rock.y) % burntSprites.length];
  drawBun({ s: sprite, x, y, r: 0, f: 1, w: view.cell * 1.05 }, Math.min(1, rock.t * 4), 1);
  drawSmoke(x, y - view.cell * 0.28);
};

const drawGold = gold => {
  const [x, y] = cellCenter(gold);
  const { cell } = view;
  if (gold.life > 2 || Math.sin(gold.t * 18) > -0.3)
    drawBun(
      { s: goldenSprites[2], x, y, r: Math.sin(gold.t * 3) * 0.15, f: 1, w: cell * 1.15 },
      Math.min(1, gold.t * 4) * (1 + Math.sin(gold.t * 6) * 0.05),
      1,
    );
  const timeLeft = (Math.PI * 2 * Math.max(0, gold.life)) / 7;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, cell * 0.72, -Math.PI / 2, -Math.PI / 2 + timeLeft);
  ctx.stroke();
  ctx.fillStyle = '#FFE680';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) {
    const angle = gold.t * 3 + i * 2.1;
    drawStar(x + Math.cos(angle) * cell * 0.7, y + Math.sin(angle) * cell * 0.5, cell * 0.14);
  }
  ctx.restore();
};

const line = (fromX, fromY, toX, toY) => {
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
};

const drawEye = (x, y, radius) => {
  if (game.dead) {
    const reach = radius * 0.7;
    ctx.beginPath();
    line(x - reach, y - reach, x + reach, y + reach);
    line(x + reach, y - reach, x - reach, y + reach);
    ctx.stroke();
    return;
  }
  if (view.blink < 0) {
    ctx.beginPath();
    line(x - radius, y, x + radius, y);
    ctx.stroke();
    return;
  }
  const [lookX, lookY] = game.dir;
  const full = Math.PI * 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, full);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x + lookX * radius * 0.45, y + lookY * radius * 0.45, radius * 0.5, 0, full);
  ctx.fill();
};

const drawFace = ([x, y]) => {
  const { cell } = view;
  ctx.save();
  ctx.lineWidth = Math.max(1.4, cell * 0.055);
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) drawEye(x + side * cell * 0.2, y - cell * 0.07, cell * 0.12);
  ctx.beginPath();
  if (game.dead) ctx.arc(x, y + cell * 0.22, cell * 0.1, Math.PI * 1.15, Math.PI * 1.85);
  else ctx.arc(x, y + cell * 0.08, cell * 0.12, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.restore();
};

const drawString = points => {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = INK;
  ctx.lineWidth = view.cell * 0.44;
  ctx.stroke();
  ctx.strokeStyle = '#FFD54A';
  ctx.lineWidth = view.cell * 0.3;
  ctx.stroke();
  ctx.restore();
};

const drawArrow = ([x, y]) => {
  const { cell } = view;
  const [dirX, dirY] = game.dir;
  const bob = 0.85 + Math.sin(game.t * 6) * 0.12;
  const tipX = x + dirX * cell * 1.05 * bob;
  const tipY = y + dirY * cell * 1.05 * bob;
  ctx.save();
  ctx.fillStyle = '#FF632C';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(tipX + dirX * cell * 0.22, tipY + dirY * cell * 0.22);
  ctx.lineTo(
    tipX - dirX * cell * 0.12 - dirY * cell * 0.2,
    tipY - dirY * cell * 0.12 + dirX * cell * 0.2,
  );
  ctx.lineTo(
    tipX - dirX * cell * 0.12 + dirY * cell * 0.2,
    tipY - dirY * cell * 0.12 - dirX * cell * 0.2,
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

const drawSnake = progress => {
  const count = game.body.length;
  const points = game.body.map((part, i) => {
    const before = game.prev[i] || part;
    return cellCenter({
      x: before.x + (part.x - before.x) * progress,
      y: before.y + (part.y - before.y) * progress,
    });
  });
  drawString(points);
  for (let i = count - 1; i >= 0; i--) {
    const [x, y] = points[i];
    const turn = i ? Math.sin(game.t * 4 + i) * 0.06 : 0;
    const width = view.cell * (i ? 1.08 - (0.3 * i) / count : 1.3);
    const sprite = bunSprites[i % bunSprites.length];
    drawBun({ s: sprite, x, y, r: turn, f: i % 2 ? -1 : 1, w: width }, 1, 1);
  }
  drawFace(points[0]);
  if (!game.go && !game.dead) drawArrow(points[0]);
};

const directionOf = (dx, dy) => {
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 3 : 2;
  return dy > 0 ? 1 : 0;
};

export const gameView = {
  start(current) {
    game = current;
    swipe = null;
    view.blink = 2;
    fitView();
  },
  update(dt) {
    if (!game) return;
    view.blink -= dt;
    if (view.blink < -0.14) view.blink = randomBetween(2, 4.5);
  },
  draw() {
    if (!game) return;
    drawScenery('felt');
    ctx.save();
    if (game.shake)
      ctx.translate(randomBetween(-1, 1) * 7 * game.shake, randomBetween(-1, 1) * 7 * game.shake);
    drawField();
    game.rocks.forEach(drawRock);
    if (game.food) drawCheese(game.food);
    if (game.gold) drawGold(game.gold);
    drawSnake(game.go && !game.dead ? clamp(game.acc * game.speed, 0, 1) : 1);
    ctx.restore();
  },
  effect(name, ...details) {
    effects[name]?.(...details);
  },
  stop() {
    game = null;
    swipe = null;
  },
  resize() {
    if (game) fitView();
  },
  key(key, down) {
    const at = KEYS.indexOf(key);
    if (down && at >= 0) queueInput('t', at % 4);
  },
  down(e) {
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
  },
  move(e) {
    if (!swipe || swipe.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_LENGTH) return;
    queueInput('t', directionOf(dx, dy));
    swipe.x = e.clientX;
    swipe.y = e.clientY;
  },
  up(e) {
    if (swipe && swipe.id === e.pointerId) swipe = null;
  },
};
