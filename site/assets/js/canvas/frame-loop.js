import { disco, state } from '../front/state.js';
import { ctx, playButton, rainCanvas, root } from '../front/dom.js';
import { loadImage } from '../core/pictures.js';
import { fitDisco, stopDisco, updateDisco } from '../disco/disco.js';
import { reducedMotion } from '../front/config.js';
import { advanceGame } from '../games/session.js';
import { fitStage, stage } from '../games/stage.js';
import { bakeSprite, bunSprites, burntSprites, drawBun, goldenSprites } from './sprites.js';
import { ambientBuns, fillAmbientBuns, respawnAmbientBun } from './ambient-buns.js';
import { crumbs, popups } from './particles.js';

const POPUP_SECONDS = 0.8;

let lastTime = 0;
let ambientAlpha = 1;
let painted = false;

const wantedAlpha = () => (state.mode === 'idle' ? 1 : 0);

const settled = () =>
  reducedMotion &&
  !disco.on &&
  !state.game &&
  !crumbs.length &&
  !popups.length &&
  Math.abs(ambientAlpha - wantedAlpha()) < 0.005 &&
  ambientBuns.every(bun => !bun.pop && !bun.die);

export function resize() {
  painted = false;
  state.width = innerWidth;
  state.height = innerHeight;
  state.pixelRatio = Math.min(2, devicePixelRatio || 1);
  rainCanvas.width = Math.round(state.width * state.pixelRatio);
  rainCanvas.height = Math.round(state.height * state.pixelRatio);
  if (bunSprites.length) fillAmbientBuns();
  fitDisco();
  fitStage();
  if (state.gameModule && state.gameModule.resize) state.gameModule.resize();
}

const moveBuns = (t, dt) => {
  for (const bun of ambientBuns) {
    bun.pop = Math.max(0, bun.pop - dt * 5);
    if (bun.die) {
      bun.die += dt;
      if (bun.die > 0.25) respawnAmbientBun(bun, true);
      continue;
    }
    bun.y += bun.vy * dt;
    bun.r += bun.vr * dt;
    if (!reducedMotion) bun.x += Math.sin((t / 1000) * 0.6 + bun.ph) * 8 * dt;
    if (bun.y - bun.w > state.height) respawnAmbientBun(bun, true);
  }
};

const moveParticles = dt => {
  for (const crumb of crumbs) {
    crumb.t += dt;
    crumb.vy += 900 * dt;
    crumb.x += crumb.vx * dt;
    crumb.y += crumb.vy * dt;
    crumb.r += crumb.vr * dt;
  }
  for (let i = crumbs.length - 1; i >= 0; i--) if (crumbs[i].t > crumbs[i].l) crumbs.splice(i, 1);
  for (const popup of popups) popup.t += dt;
  for (let i = popups.length - 1; i >= 0; i--) if (popups[i].t > POPUP_SECONDS) popups.splice(i, 1);
};

const drawBuns = () => {
  if (ambientAlpha <= 0.01) return;
  const danceAmount = disco.on && !reducedMotion ? disco.env : 0;
  for (const bun of ambientBuns) {
    const life = bun.die ? 1 - bun.die / 0.25 : 1;
    const swing = danceAmount * Math.sin(Math.PI * disco.beat) * bun.f;
    drawBun(
      bun,
      (1 - 0.1 * bun.pop) * (0.6 + 0.4 * life),
      ambientAlpha * life,
      -Math.abs(swing) * bun.w * 0.15,
      swing * 0.35,
    );
  }
};

const drawGame = () => {
  const scale = state.pixelRatio * stage.scale;
  ctx.setTransform(scale, 0, 0, scale, state.pixelRatio * stage.x, state.pixelRatio * stage.y);
  ctx.save();
  if (stage.framed) {
    ctx.beginPath();
    ctx.roundRect(0, 0, stage.width, stage.height, 9.6 / stage.scale);
    ctx.clip();
  }
  if (state.game.game || state.gameModule.always) state.gameModule.draw();
};

const drawCrumbs = () => {
  for (const crumb of crumbs) {
    ctx.save();
    ctx.globalAlpha = 1 - crumb.t / crumb.l;
    ctx.translate(crumb.x, crumb.y);
    ctx.rotate(crumb.r);
    ctx.fillStyle = crumb.c;
    ctx.fillRect(-crumb.s / 2, -crumb.s / 2, crumb.s, crumb.s * 0.8);
    ctx.restore();
  }
};

const drawPopups = width => {
  ctx.font = `400 ${width < 600 ? 30 : 36}px "Caveat Brush", cursive`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  for (const popup of popups) {
    const y = popup.y - popup.t * 50;
    ctx.globalAlpha = 1 - popup.t / POPUP_SECONDS;
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#F9F3E8';
    ctx.strokeText(popup.txt, popup.x, y);
    ctx.fillStyle = popup.col;
    ctx.fillText(popup.txt, popup.x, y);
  }
  ctx.globalAlpha = 1;
};

const draw = () => {
  ctx.setTransform(state.pixelRatio, 0, 0, state.pixelRatio, 0, 0);
  ctx.clearRect(0, 0, state.width, state.height);
  drawBuns();
  const onStage = !!(state.gameModule && state.game);
  if (onStage) drawGame();
  drawCrumbs();
  drawPopups(onStage ? stage.width : state.width);
  if (onStage) ctx.restore();
};

function frame(t) {
  state.now = t;
  const elapsed = (t - lastTime) / 1000 || 0;
  const dt = Math.min(0.05, elapsed);
  lastTime = t;
  if (state.introFullscreen || root.classList.contains('kort')) {
    stopDisco();
    requestAnimationFrame(frame);
    return;
  }
  if (painted && settled()) {
    setTimeout(() => requestAnimationFrame(frame), 100);
    return;
  }
  ambientAlpha += (wantedAlpha() - ambientAlpha) * Math.min(1, dt * 6);
  moveBuns(t, dt);
  if (disco.on) updateDisco(t);
  if (state.game) advanceGame(Math.min(0.1, elapsed));
  moveParticles(dt);
  draw();
  painted = settled();
  requestAnimationFrame(frame);
}

export function startFrameLoop() {
  Promise.all([1, 2, 3, 4, 5, 6].map(i => loadImage(`assets/bun-${i}.svg`)))
    .then(images => {
      for (const img of images) {
        bunSprites.push(bakeSprite(img));
        burntSprites.push(bakeSprite(img, 'rgba(40,20,8,.62)'));
        goldenSprites.push(bakeSprite(img, 'rgba(255,200,30,.5)'));
      }
      resize();
      if (document.fonts) document.fonts.load('36px "Caveat Brush"');
      requestAnimationFrame(t => {
        lastTime = t;
        frame(t);
      });
    })
    .catch(() => {
      playButton.hidden = true;
    });
  resize();
}
