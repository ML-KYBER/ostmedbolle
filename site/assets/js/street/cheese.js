import { stopAnchors } from './street.js';
import { sound } from '../core/sound.js';
import { addCheese, cheeseBank } from '../cheese/bank.js';
import { whenStill } from '../town/still.js';
import { readTaken, saveTaken, shipCame } from './cheese-save.js';
import { findSpots } from './cheese-spots.js';

const SVG = 'http://www.w3.org/2000/svg';
const POP = 360;

export function setupCheese({ section, strip, walker, particles, calm, sprite, height }) {
  cheeseBank();
  const shipped = shipCame();
  const taken = readTaken();
  const layer = document.createElement('div');
  layer.className = 'spil-ost';
  layer.setAttribute('aria-hidden', 'true');
  strip.append(layer);
  const ground = section.querySelector('.gade-jord');
  const stops = [...section.querySelectorAll('.univers-kort .uk')];
  let slices = [];
  let seen = '';
  let onCount = () => {};

  const tell = () => onCount(slices.filter(slice => taken.has(slice.key)).length, slices.length);

  const build = key => {
    const svg = document.createElementNS(SVG, 'svg');
    const use = document.createElementNS(SVG, 'use');
    svg.setAttribute('viewBox', '0 0 48 48');
    use.setAttribute('href', `${sprite}#ostskive`);
    svg.append(use);
    svg.setAttribute('class', `skive${key === 'gate' ? ' gave' : ''}`);
    svg.dataset.ost = key;
    svg.style.setProperty('--bob', `${(Math.random() * -2.4).toFixed(2)}s`);
    return svg;
  };

  const layout = force => {
    const anchors = stopAnchors();
    if (anchors.length < 2) return;
    const unit = walker.offsetHeight || 100;
    layer.style.setProperty('--u', `${unit}px`);
    const mark = `${anchors.join(',')}|${calm.matches}|${unit}`;
    if (mark === seen && !force) return;
    seen = mark;
    const spots = findSpots({ section, layer, ground, walker }, stops, anchors, unit, calm.matches);
    const keep = new Map(slices.map(slice => [slice.key, slice]));
    slices = spots.map(({ key, high, spot, reach }) => {
      const el = keep.get(key)?.el ?? build(key);
      el.classList.toggle('hoej', high);
      el.classList.toggle('lav', !high);
      el.style.left = `calc(var(--gaa) + ${spot.at}px)`;
      el.style.bottom = `calc(var(--jord) + var(--u) * ${spot.lift})`;
      if (!taken.has(key) && !el.isConnected) layer.append(el);
      return { key, el, reach };
    });
    for (const slice of slices)
      if (slice.el.isConnected) {
        const box = slice.el.getBoundingClientRect();
        slice.last = box.left + box.width / 2;
      }
    tell();
  };

  const pop = slice => {
    const box = slice.el.getBoundingClientRect();
    const eaten = readTaken();
    const fresh = !eaten.has(slice.key);
    for (const key of eaten) taken.add(key);
    taken.add(slice.key);
    saveTaken(taken);
    if (fresh) addCheese(1, 'gade');
    particles.crumbs(box.left + box.width / 2, box.top + box.height / 2);
    if (sound.live) {
      sound.tone('triangle', 760, 1180, 0.1, 0.12);
      sound.tone('sine', 1180, 1560, 0.1, 0.07, 0.07);
    }
    if (calm.matches) slice.el.remove();
    else {
      slice.el.classList.add('pop');
      setTimeout(() => slice.el.remove(), POP);
    }
    tell();
  };

  const check = () => {
    if (!slices.length) return;
    const unit = walker.offsetHeight || 100;
    const base = walker.getBoundingClientRect();
    const floor = ground ? ground.getBoundingClientRect().top : base.bottom;
    const lift = height();
    const low = lift + unit * 0.08;
    const top = lift + unit * 0.92;
    const centre = base.left + base.width / 2;
    for (const slice of slices) {
      if (taken.has(slice.key) || !slice.el.isConnected) continue;
      const box = slice.el.getBoundingClientRect();
      const at = box.left + box.width / 2;
      const before = slice.last;
      slice.last = at;
      if (floor - box.top < low || floor - box.bottom > top) continue;
      const near = Math.abs(at - centre) <= unit * slice.reach + box.width / 2;
      const crossed = before !== undefined && (before - centre) * (at - centre) < 0;
      if (near || crossed) pop(slice);
    }
  };

  const onStep = () => {
    layout(false);
    check();
  };
  section.addEventListener('gade:skridt', onStep);
  const figures = new MutationObserver(() => relayout());
  const watchFigures = () => {
    const layerOfFigures = strip.querySelector('.by-figurer');
    if (layerOfFigures)
      figures.observe(layerOfFigures, {
        childList: true,
        attributes: true,
        attributeFilter: ['class'],
      });
  };
  const relayout = whenStill(() => {
    watchFigures();
    layout(true);
  });
  const watcher = new ResizeObserver(relayout);
  watcher.observe(section);
  figures.observe(strip, { childList: true });
  watchFigures();
  layout(true);

  return {
    shipped,
    check,
    count: () => slices.filter(slice => taken.has(slice.key)).length,
    total: () => slices.length,
    onCount(handler) {
      onCount = handler;
      tell();
    },
    dispose() {
      section.removeEventListener('gade:skridt', onStep);
      watcher.disconnect();
      figures.disconnect();
      layer.remove();
    },
  };
}
