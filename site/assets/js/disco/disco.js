import { hero, root, songAudio, themeMeta } from '../front/dom.js';
import { disco, state } from '../front/state.js';
import { sound } from '../core/sound.js';
import { reducedMotion } from '../front/config.js';
import { clamp } from '../core/numbers.js';
import { track } from '../privacy/consent.js';
import { showing } from '../town/elsewhere.js';
import { DISCO_COLORS, DISCO_SECONDS, toRgba } from './settings.js';

const NO_DISCO = ['jagt', 'kort', 'velkomst', 'in-space'];

let loading = null;
let scene = null;

export const warmDisco = () =>
  (loading ||= import('./scene.js')
    .then(module => module.prepareScene())
    .catch(() => (loading = null)));

const mayDance = () =>
  !disco.on && state.mode === 'idle' && !document.hidden && !NO_DISCO.some(showing);

export async function startDisco() {
  if (!mayDance()) return;
  const createScene = await warmDisco();
  if (!createScene || !mayDance()) return;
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
  root.classList.add('disco');
  scene = createScene();
  document.addEventListener('visibilitychange', stopDisco);
  if (themeMeta) themeMeta.content = root.classList.contains('dark') ? '#1A0B45' : '#5B2F73';
}

export function fitDisco() {
  if (scene) scene.fit();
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
  document.removeEventListener('visibilitychange', stopDisco);
  scene.remove();
  scene = null;
  root.classList.remove('disco');
  for (const el of [hero.img, hero.ring])
    for (const prop of ['scale', 'rotate', 'filter']) el.style[prop] = '';
  if (themeMeta) themeMeta.content = state.themeColor;
}

export function updateDisco(t) {
  const seconds = (t - disco.t0) / 1000;
  if (seconds >= DISCO_SECONDS || root.classList.contains('jagt')) return stopDisco();
  const beat = Math.max(0, seconds) / 0.5;
  const beatIndex = Math.floor(beat);
  const ending = seconds >= DISCO_SECONDS - 0.5;
  disco.t = Math.max(0, seconds);
  disco.beat = beat;
  disco.env = scene.update();
  if (ending) root.classList.remove('disco');
  if (beatIndex !== disco.bi) {
    disco.bi = beatIndex;
    lightLogo(beatIndex, ending);
    scene.onBeat(beatIndex, ending);
  }
  if (!reducedMotion) danceLogo();
}

function lightLogo(beatIndex, ending) {
  if (ending) hero.img.style.filter = '';
  else if (!reducedMotion || !beatIndex)
    hero.img.style.filter = `drop-shadow(0 0 1.1rem ${toRgba(DISCO_COLORS[beatIndex % DISCO_COLORS.length], 0.9)})`;
}

function danceLogo() {
  const fade = clamp(Math.min(disco.t, DISCO_SECONDS - disco.t) / 0.5, 0, 1);
  const swing = Math.sin(Math.PI * disco.beat) * 9 * fade;
  const pulse = (1 - (disco.beat % 1)) ** 3 * fade;
  for (const el of [hero.img, hero.ring]) {
    el.style.rotate = `${swing.toFixed(2)}deg`;
    el.style.scale = (1 + 0.05 * pulse).toFixed(4);
  }
}
