import { hero, lightsCanvas, logo, root, songAudio, themeMeta } from './dom.js';
import { disco, state } from './state.js';
import { clamp, randomBetween, toRgba } from './utils.js';
import { sound } from './sound.js';
import { DISCO_COLORS, DISCO_SECONDS, reducedMotion } from './config.js';
import { drawLights } from './disco-scene.js';
import { track } from './consent.js';
import { burstCrumbs } from './particles.js';

export function fitDiscoBalls() {
  const logoRect = logo.getBoundingClientRect(),
    radius = clamp(Math.min(state.width, state.height) * 0.075, 26, 54);
  if (logoRect.top - 10 >= radius * 1.2)
    disco.balls = [
      [
        state.width / 2,
        Math.max(radius + 10, Math.min(logoRect.top - radius - 6, state.height * 0.16)),
        radius,
      ],
    ];
  else {
    const sideRadius = Math.max(18, Math.min(radius, logoRect.left / 2 - 8)),
      y = sideRadius + Math.max(18, state.height * 0.05);
    disco.balls = [
      [logoRect.left / 2, y, sideRadius],
      [state.width - logoRect.left / 2, y, sideRadius],
    ];
  }
  disco.by = disco.balls[0][1];
}

export function startDisco() {
  if (disco.on || state.mode !== 'idle') return;
  track('disco');
  const music = songAudio.paused ? sound.disco() : null;
  Object.assign(disco, {
    on: true,
    t0: performance.now() + (music ? music.lead * 1000 : 0),
    t: 0,
    beat: 0,
    bi: -1,
    env: 0,
    music,
  });
  disco.specks = Array.from({ length: state.width < 600 ? 70 : 110 }, () => ({
    th: randomBetween(0, Math.PI * 2),
    ph: randomBetween(-0.3, 1.35),
    r: randomBetween(2.2, 5.5),
  }));
  fitDiscoBalls();
  lightsCanvas.hidden = false;
  root.classList.add('disco');
  if (themeMeta) themeMeta.content = '#1B0E2E';
}

export function stopDiscoMusic() {
  if (disco.music) {
    disco.music.stop();
    disco.music = null;
  }
}

export function stopDisco() {
  if (!disco.on) return;
  stopDiscoMusic();
  disco.on = false;
  disco.env = 0;
  root.classList.remove('disco');
  lightsCanvas.hidden = true;
  for (const el of [hero.main, hero.h1, hero.img, hero.ring, ...hero.buttons])
    for (const prop of ['scale', 'rotate', 'translate', 'filter', 'color', 'textShadow'])
      el.style[prop] = '';
  if (themeMeta) themeMeta.content = state.themeColor;
}

export function updateDisco(t) {
  const seconds = (t - disco.t0) / 1000;
  if (seconds >= DISCO_SECONDS) return stopDisco();
  const fade = clamp(Math.min(seconds, DISCO_SECONDS - seconds) / 0.5, 0, 1),
    beat = Math.max(0, seconds) / 0.5,
    beatIndex = Math.floor(beat);
  disco.t = seconds;
  disco.beat = beat;
  disco.env = fade * fade * (3 - 2 * fade);
  if (seconds >= DISCO_SECONDS - 0.5) root.classList.remove('disco');
  if (beatIndex !== disco.bi) {
    disco.bi = beatIndex;
    onBeat(beatIndex, seconds >= DISCO_SECONDS - 0.5);
  }
  if (!reducedMotion) danceHero();
  drawLights();
}

function onBeat(beatIndex, ending) {
  if (ending) {
    hero.h1.style.color = hero.h1.style.textShadow = hero.img.style.filter = '';
    return;
  }
  const color = DISCO_COLORS[beatIndex % DISCO_COLORS.length];
  if (!reducedMotion || !beatIndex) {
    hero.h1.style.color = toRgba(color);
    hero.h1.style.textShadow = `0 0 .3em ${toRgba(color, 0.8)}`;
    hero.img.style.filter = `drop-shadow(0 0 1.1rem ${toRgba(color, 0.9)})`;
  }
  if (!reducedMotion && beatIndex && beatIndex % 4 === 0)
    for (const x of [0.06, 0.94])
      burstCrumbs(
        state.width * x,
        state.height + 10,
        28,
        DISCO_COLORS.map(discoColor => toRgba(discoColor)),
        3,
      );
}

function danceHero() {
  const beat = disco.beat,
    fade = disco.env,
    swing = Math.sin(Math.PI * beat),
    pulse = (1 - (beat % 1)) ** 3 * fade;
  hero.main.style.scale = (1 + 0.03 * pulse).toFixed(4);
  hero.img.style.rotate = hero.ring.style.rotate = `${(swing * 9 * fade).toFixed(2)}deg`;
  hero.h1.style.rotate = `${(-swing * 4 * fade).toFixed(2)}deg`;
  hero.h1.style.translate = `0 ${(-Math.abs(swing) * 8 * fade).toFixed(1)}px`;
  hero.buttons.forEach((el, i) => {
    const wave = Math.sin(Math.PI * (beat - i / 3));
    el.style.translate = `0 ${(-Math.abs(wave) * 10 * fade).toFixed(1)}px`;
    el.style.rotate = `${(wave * 3 * fade).toFixed(2)}deg`;
  });
}
