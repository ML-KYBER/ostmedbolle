import { addPopup, burstCrumbs } from '../../canvas/particles.js';
import { bunSprites, drawBun } from '../../canvas/sprites.js';
import { INK, finePointer } from '../../front/config.js';
import { ctx } from '../../front/dom.js';
import { sound } from '../../core/sound.js';
import { randomBetween } from '../../core/random.js';
import { boardColors } from '../colors.js';
import { setLives, shakeLives } from '../hud.js';
import { drawBoard, drawPlate } from '../marks.js';
import { queueInput } from '../run.js';
import { drawScenery } from '../scenery.js';
import { BALL_RADIUS } from '../sim/brud.js';
import { stage, stageTop } from '../stage.js';

const STEEL = 3;
const BRICK_COLORS = { 1: '#FFD54A', 2: '#FFB43F' };
const POWER_UP_COLORS = { wide: '#FFD54A', three: '#FF632C', slow: '#FFF9EE', life: '#FFB43F' };
const POWER_UP_TEXTS = {
  wide: 'Bred tallerken!',
  slow: 'Ro på!',
  life: '+1 liv',
  three: 'Tre boller!',
};
const KEYS = { ArrowLeft: 0, ArrowRight: 1, a: 2, d: 3 };
const LAUNCH_KEYS = [' ', 'ArrowUp', 'w', 'Enter'];
const FULL = Math.PI * 2;

const POWER_UP_SIGNS = {
  wide(radius) {
    ctx.moveTo(-radius * 0.55, 0);
    ctx.lineTo(radius * 0.55, 0);
    ctx.moveTo(-radius * 0.3, -radius * 0.25);
    ctx.lineTo(-radius * 0.55, 0);
    ctx.lineTo(-radius * 0.3, radius * 0.25);
    ctx.moveTo(radius * 0.3, -radius * 0.25);
    ctx.lineTo(radius * 0.55, 0);
    ctx.lineTo(radius * 0.3, radius * 0.25);
    ctx.stroke();
  },
  three(radius) {
    for (const offset of [-0.45, 0, 0.45]) {
      ctx.moveTo(offset * radius + radius * 0.17, 0);
      ctx.arc(offset * radius, 0, radius * 0.17, 0, FULL);
    }
    ctx.fill();
  },
  slow(radius) {
    ctx.arc(0, 0, radius * 0.55, 0, FULL);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius * 0.35);
    ctx.moveTo(0, 0);
    ctx.lineTo(radius * 0.25, radius * 0.12);
    ctx.stroke();
  },
  life(radius) {
    const wide = radius * 0.9;
    const narrow = radius * 0.45;
    const low = -radius * 0.05;
    const high = -radius * 0.75;
    ctx.moveTo(0, radius * 0.5);
    ctx.bezierCurveTo(-wide, low, -narrow, high, 0, -radius * 0.3);
    ctx.bezierCurveTo(narrow, high, wide, low, 0, radius * 0.5);
    ctx.fill();
  },
};

let game = null;
let drag = null;
const view = { scale: 1, left: 0, top: 0 };

const fitView = () => {
  const top = stageTop() + 8;
  const height = stage.height - top - 14;
  view.scale = Math.min((stage.width - 16) / game.fw, height / game.fh);
  view.left = (stage.width - game.fw * view.scale) / 2;
  view.top = top + (height - game.fh * view.scale) / 2;
};

const toScreenX = x => view.left + x * view.scale;
const toScreenY = y => view.top + y * view.scale;
const middleOf = brick => [toScreenX(brick.x + brick.w / 2), toScreenY(brick.y + brick.h / 2)];

const effects = {
  level: number => addPopup(stage.width / 2, toScreenY(game.fh * 0.5), `Bane ${number + 1}`),
  launch: () => sound.plop(0.3),
  power(type, x, lives) {
    if (type === 'life') setLives(lives);
    addPopup(toScreenX(x), toScreenY(game.py) - 34, POWER_UP_TEXTS[type], '#C98A00');
    sound.gold();
  },
  cleared(bonus) {
    const x = stage.width / 2;
    const y = toScreenY(game.fh * 0.45);
    addPopup(x, y, `Bane klaret! +${bonus}`);
    burstCrumbs(x, y, 30, ['#FFD54A', '#FFB43F', '#FF632C', '#FFF1B8'], 1.4);
    sound.combo();
  },
  steel: () => sound.tone('square', 300, 280, 0.05, 0.05),
  crack(brick) {
    sound.tone('triangle', 500, 420, 0.07, 0.12);
    burstCrumbs(...middleOf(brick), 4, ['#FFB43F', '#E8A21A'], 0.4);
  },
  smash(brick, chain) {
    const [x, y] = middleOf(brick);
    const colors =
      brick.t === 2 ? ['#FFB43F', '#E8A21A', '#FFD54A'] : ['#FFD54A', '#FFF1B8', '#FFB43F'];
    burstCrumbs(x, y, 12, colors, 0.7);
    sound.crunch();
    if (chain >= 4 && chain % 2 === 0) addPopup(x, y - 10, `Kæde ×${chain}`);
  },
  pad: () => sound.plop(0.35),
  lost(lives) {
    setLives(lives);
    shakeLives();
    sound.av();
    addPopup(toScreenX(game.pad.x), toScreenY(game.py) - 40, 'Øv!');
  },
};

const drawDots = (x, y, width, height) => {
  const gap = 20 * view.scale;
  ctx.fillStyle = boardColors().dots;
  for (let dotY = y + gap / 2; dotY < y + height; dotY += gap)
    for (let dotX = x + gap / 2; dotX < x + width; dotX += gap) ctx.fillRect(dotX, dotY, 2, 2);
};

const drawField = () => {
  const x = toScreenX(0);
  const y = toScreenY(0);
  const width = game.fw * view.scale;
  drawBoard(x, y, width, game.fh * view.scale, 16, drawDots);
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = boardColors().dash;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 12, toScreenY(game.fh - 10));
  ctx.lineTo(x + width - 12, toScreenY(game.fh - 10));
  ctx.stroke();
  ctx.restore();
};

const drawRivets = (x, y, width, height) => {
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  for (const [shareX, shareY] of [
    [0.2, 0.3],
    [0.55, 0.65],
    [0.8, 0.35],
  ]) {
    ctx.beginPath();
    ctx.arc(x + width * shareX, y + height * shareY, height * 0.12, 0, FULL);
    ctx.fill();
  }
};

const drawHoles = (x, y, width, height) => {
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.fillRect(x, y, width, height * 0.25);
  ctx.fillStyle = 'rgba(201,138,0,.38)';
  for (const [shareX, shareY, size] of [
    [0.28, 0.6, 0.16],
    [0.7, 0.42, 0.12],
  ]) {
    const radius = height * size;
    ctx.beginPath();
    ctx.ellipse(x + width * shareX, y + height * shareY, radius * 1.3, radius, 0, 0, FULL);
    ctx.fill();
  }
};

const drawCrack = (x, y, width, height) => {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + width * 0.45, y);
  ctx.lineTo(x + width * 0.52, y + height * 0.45);
  ctx.lineTo(x + width * 0.44, y + height * 0.7);
  ctx.lineTo(x + width * 0.5, y + height);
  ctx.stroke();
};

const drawBrick = brick => {
  const jitter = brick.hit ? randomBetween(-1, 1) * 2 * brick.hit : 0;
  const x = toScreenX(brick.x) + jitter;
  const y = toScreenY(brick.y);
  const width = brick.w * view.scale;
  const height = brick.h * view.scale;
  const path = new Path2D();
  path.roundRect(x, y, width, height, Math.min(5 * view.scale, height * 0.35));
  ctx.fillStyle = brick.t === STEEL ? boardColors().hard : BRICK_COLORS[brick.t];
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  if (brick.t === STEEL) drawRivets(x, y, width, height);
  else drawHoles(x, y, width, height);
  if (brick.t === 2 && brick.hp === 1) drawCrack(x, y, width, height);
  ctx.restore();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.stroke(path);
};

const drawPowerUp = powerUp => {
  const radius = 14 * view.scale;
  ctx.save();
  ctx.translate(toScreenX(powerUp.x), toScreenY(powerUp.y));
  ctx.rotate(Math.sin(powerUp.r) * 0.2);
  ctx.fillStyle = POWER_UP_COLORS[powerUp.t];
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, FULL);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.lineWidth = Math.max(1.5, radius * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  POWER_UP_SIGNS[powerUp.t](radius);
  ctx.restore();
};

const drawBall = ball => {
  const sprite = bunSprites[ball.s % bunSprites.length];
  const width = BALL_RADIUS * 2.5 * view.scale;
  const x = toScreenX(ball.x);
  const y = toScreenY(ball.y);
  drawBun({ s: sprite, x, y, r: ball.spin, f: 1, w: width }, 1, 1);
};

const drawPrompt = () => {
  const text = finePointer ? 'Klik!' : 'Tryk!';
  const x = toScreenX(game.pad.x);
  const y = toScreenY(game.py - 52);
  ctx.save();
  ctx.font = `400 ${Math.round(24 * Math.max(0.8, view.scale))}px "Caveat Brush", cursive`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.65 + Math.sin(game.t * 5) * 0.35;
  ctx.lineWidth = 5;
  ctx.strokeStyle = boardColors().promptEdge;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = boardColors().prompt;
  ctx.fillText(text, x, y);
  ctx.restore();
};

export const gameView = {
  start(current) {
    game = current;
    drag = null;
    fitView();
    setLives(3);
  },
  stop() {
    game = null;
    drag = null;
  },
  effect(name, ...details) {
    effects[name]?.(...details);
  },
  draw() {
    if (!game) return;
    const { pad } = game;
    drawScenery('felt');
    drawField();
    for (const brick of game.bricks) if (!brick.dead) drawBrick(brick);
    game.pows.forEach(drawPowerUp);
    drawPlate(toScreenX(pad.x), toScreenY(game.py), pad.w * view.scale, pad.bump, 2.2);
    game.balls.forEach(drawBall);
    if (game.balls.some(ball => ball.stuck) && !game.dead && !(game.wait > 0)) drawPrompt();
  },
  resize() {
    if (game) fitView();
  },
  down(e) {
    if (!game) return;
    if (e.pointerType === 'mouse') queueInput('l');
    else drag = { id: e.pointerId, x: e.clientX, x0: e.clientX };
  },
  move(e) {
    if (!game) return;
    if (e.pointerType === 'mouse') {
      queueInput('x', Math.round(((e.clientX - view.left) / view.scale) * 100));
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    queueInput('d', Math.round(((e.clientX - drag.x) / view.scale) * 100));
    drag.x = e.clientX;
  },
  up(e) {
    if (!drag || drag.id !== e.pointerId) return;
    if (Math.abs(e.clientX - drag.x0) < 12) queueInput('l');
    drag = null;
  },
  key(key, down) {
    if (key in KEYS) queueInput('k', KEYS[key], down ? 1 : 0);
    if (down && LAUNCH_KEYS.includes(key)) queueInput('l');
  },
};
