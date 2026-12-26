import { ctx, hud, root } from '../front/dom.js';
import { INK, reducedMotion } from '../front/config.js';

const STAGE_WIDTH = 960;
const STAGE_HEIGHT = 720;

const SIDE = 32;
const ABOVE = 16;
const BELOW = 24;
const BAND = 64;
const BEZEL = 12;
const MAX_FRAME = 1120;
const CURTAIN_TIME = 600;

const roomy = matchMedia('(min-width: 48rem) and (pointer: fine)');

export const stage = { framed: false, x: 0, y: 0, width: 0, height: 0, scale: 1 };

const setPixels = (name, value) => root.style.setProperty(name, `${Math.round(value)}px`);

export function fitStage() {
  if (!stage.framed) {
    Object.assign(stage, { x: 0, y: 0, width: innerWidth, height: innerHeight, scale: 1 });
    return;
  }
  const roomWidth = Math.min(innerWidth - SIDE * 2, MAX_FRAME) - BEZEL * 2;
  const roomHeight = innerHeight - ABOVE - BELOW - BAND - BEZEL;
  const screenWidth = Math.max(320, Math.floor(Math.min(roomWidth, (roomHeight * 4) / 3) / 4) * 4);
  const screenHeight = (screenWidth * 3) / 4;
  const frameWidth = screenWidth + BEZEL * 2;
  const frameHeight = screenHeight + BAND + BEZEL;
  const frameX = Math.round((innerWidth - frameWidth) / 2);
  const frameY = Math.round(ABOVE + Math.max(0, (innerHeight - ABOVE - BELOW - frameHeight) / 2));
  Object.assign(stage, {
    x: frameX + BEZEL,
    y: frameY + BAND,
    width: STAGE_WIDTH,
    height: STAGE_HEIGHT,
    scale: screenWidth / STAGE_WIDTH,
  });
  setPixels('--ramme-x', frameX);
  setPixels('--ramme-y', frameY);
  setPixels('--ramme-b', frameWidth);
  setPixels('--ramme-h', frameHeight);
  setPixels('--skaerm-x', stage.x);
  setPixels('--skaerm-y', stage.y);
  setPixels('--skaerm-b', screenWidth);
  setPixels('--skaerm-h', screenHeight);
  const curtain = Math.max(0, Math.min(frameX * 0.55, innerWidth * 0.14));
  setPixels('--gardin', curtain);
  setPixels('--lampe-x', (curtain + frameX) / 2);
  root.classList.toggle('kasino-ingen-lampe', frameX - curtain < 84);
  root.style.setProperty('--skala', String(stage.scale));
}

export const stageTop = () => (stage.framed ? 0 : hud.getBoundingClientRect().bottom);

export const toStage = e => ({
  clientX: (e.clientX - stage.x) / stage.scale,
  clientY: (e.clientY - stage.y) / stage.scale,
  pointerId: e.pointerId,
  pointerType: e.pointerType,
});

let closing = 0;

export function openStage(full = false) {
  clearTimeout(closing);
  const shown = stage.framed;
  stage.framed = !full && (shown || roomy.matches);
  root.classList.toggle('spilscene', stage.framed);
  root.classList.toggle('flugt', full);
  root.classList.remove('gardin-luk');
  fitStage();
  if (shown || !stage.framed || reducedMotion) return;
  root.classList.add('gardin-ind');
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('gardin-ind')));
}

export function closeStage(done) {
  clearTimeout(closing);
  if (!stage.framed || reducedMotion) {
    shutStage();
    return done();
  }
  root.classList.add('gardin-luk');
  closing = setTimeout(() => {
    shutStage();
    done();
  }, CURTAIN_TIME);
}

function shutStage() {
  stage.framed = false;
  root.classList.remove('spilscene', 'gardin-luk', 'gardin-ind', 'flugt');
  fitStage();
}

export function drawTable(top) {
  const left = -8;
  const width = stage.width + 16;
  const bottom = stage.height + 8;
  if (top > bottom) return;
  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#6E4529';
  ctx.fillRect(left, top + 30, width, Math.max(0, bottom - top - 30));
  ctx.fillStyle = 'rgba(43,29,20,.18)';
  for (let x = 60; x < stage.width; x += 120) ctx.fillRect(x, top + 40, 2, bottom - top);
  ctx.fillStyle = '#8A5A3A';
  ctx.beginPath();
  ctx.roundRect(left, top + 18, width, 14, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2E7D5B';
  ctx.beginPath();
  ctx.roundRect(left, top, width, 20, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,249,238,.22)';
  ctx.fillRect(left + 12, top + 4, width - 24, 3);
  ctx.restore();
}
