import { disco, state } from '../core/state.js';
import { ASSET_VERSION, reducedMotion } from '../core/config.js';
import { DISCO_SECONDS } from './settings.js';
import { clamp } from '../core/utils.js';
import { createLights } from './lights.js';
import { createFloor } from './floor.js';
import { createBall, placeBall } from './ball.js';
import { createConfetti } from './confetti.js';
import { createDancers } from './dancers.js';
import { createShades } from './shades.js';

const smooth = value => {
  const t = clamp(value, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

const span = (start, rise, end, fall) =>
  reducedMotion
    ? smooth(disco.t / 1.2) * smooth((DISCO_SECONDS - disco.t) / 1.2)
    : smooth((disco.t - start) / rise) * smooth((end - disco.t) / fall);

export function prepareScene() {
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `assets/css/disco.css?v=${ASSET_VERSION}`;
    link.onload = () => resolve(createScene);
    link.onerror = () => {
      link.remove();
      reject(new Error('disco.css'));
    };
    document.head.append(link);
  });
}

const layer = (tag, name) => {
  const el = document.createElement(tag);
  el.className = name;
  el.setAttribute('aria-hidden', 'true');
  return el;
};

const sizeCanvas = (canvas, width, height, ratio) => {
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
};

function createScene() {
  const root = document.documentElement;
  const section = document.querySelector('section.gade');
  const find = selector => section.querySelector(selector);
  const sky = find('.gade-himmel');
  const skyline = find('.gade-skyline');
  const strip = find('.gade-strip');
  const ground = find('.gade-jord');

  const evening = layer('i', 'disko-aften');
  const haze = layer('i', 'disko-dis');
  const city = skyline.cloneNode(true);
  const air = layer('canvas', 'disko-luft');
  const tiles = layer('canvas', 'disko-gulv');
  const veil = layer('i', 'disko-slor');
  const glow = layer('canvas', 'disko-lys');
  const top = layer('canvas', 'disko-top');
  const layers = [evening, haze, city, air, tiles, veil, glow, top];

  city.classList.add('disko-by');
  sky.prepend(evening);
  find('.skumring').before(haze);
  skyline.after(city, air);
  ground.append(tiles);
  strip.after(veil, glow);
  section.append(top);
  section.classList.add('disko');

  const view = {
    width: 0,
    height: 0,
    ground: 0,
    scroll: strip.scrollLeft,
    night: +root.classList.contains('dark'),
    pace: { light: 0, floor: 0, floorOut: 1 },
    ball: { x: 0, y: 0, radius: 40 },
    walkerX: 0,
    speakers: null,
  };
  const lights = createLights(view, air.getContext('2d'), glow.getContext('2d', { alpha: false }));
  const floor = createFloor(view, tiles.getContext('2d'));
  const ball = createBall(view, top.getContext('2d'));
  const confetti = createConfetti(view, top.getContext('2d'));
  const shades = createShades(sky);
  const dancers = reducedMotion ? null : createDancers(section, view, shades.list);
  let lastTime = 0;

  const fit = () => {
    const box = section.getBoundingClientRect();
    const walker = find('.bollenaut').getBoundingClientRect();
    const speakers = find('.h-tek').getBoundingClientRect();
    view.width = section.clientWidth;
    view.height = section.clientHeight;
    view.scroll = strip.scrollLeft;
    view.ground = view.height - ground.offsetHeight;
    view.walkerX = walker.left - box.left + walker.width / 2;
    view.speakers = {
      x: speakers.left - box.left + view.scroll,
      y: speakers.top - box.top,
      width: speakers.width,
      height: speakers.height,
    };
    placeBall(view, section, box);
    sizeCanvas(air, view.width, view.height, 1);
    sizeCanvas(glow, view.width, view.height, 1);
    sizeCanvas(top, view.width, view.height, state.pixelRatio);
    sizeCanvas(tiles, view.width, tiles.clientHeight, state.pixelRatio);
    floor.fit(tiles.clientHeight);
    if (dancers) dancers.fit(box);
  };

  const onStep = event => {
    view.scroll = event.detail.sx;
    if (dancers) dancers.follow();
  };
  section.addEventListener('gade:skridt', onStep);
  fit();

  return {
    fit,
    update() {
      const dt = Math.min(0.05, Math.max(0, disco.t - lastTime));
      const dim = span(0, 0.75, DISCO_SECONDS, 1);
      lastTime = disco.t;
      view.night = clamp(view.night + (root.classList.contains('dark') ? dt : -dt) / 1.2, 0, 1);
      view.pace.light = span(0.45, 0.7, DISCO_SECONDS - 0.4, 0.6);
      view.pace.floor = reducedMotion ? 1 : clamp((disco.t - 0.3) / 0.8, 0, 1);
      view.pace.floorOut = span(-1, 0.1, DISCO_SECONDS - 0.1, 0.8);
      for (const el of [evening, haze, veil]) el.style.opacity = dim.toFixed(3);
      city.style.opacity = (dim * +(skyline.style.opacity || 1)).toFixed(3);
      city.style.transform = skyline.style.transform;
      lights.draw();
      floor.draw();
      top.getContext('2d').clearRect(0, 0, view.width, view.height);
      confetti.draw(dt);
      ball.draw();
      return dim;
    },
    onBeat(beatIndex, ending) {
      section.dataset.takt =
        beatIndex < DISCO_SECONDS * 2 - 2
          ? String(reducedMotion ? 0 : (beatIndex >> 1) % 3)
          : 'slut';
      if (!reducedMotion && !ending && beatIndex && beatIndex % 4 === 0) confetti.burst();
    },
    remove() {
      section.removeEventListener('gade:skridt', onStep);
      if (dancers) dancers.remove();
      shades.remove();
      for (const el of layers) el.remove();
      section.classList.remove('disko');
      delete section.dataset.takt;
    },
  };
}
