import { stopAnchors } from './street.js';
import { sound } from '../core/sound.js';
import { storage } from '../core/utils.js';
import { obstacleBoxes, clash } from './obstacles.js';
import { addCheese, cheeseBank } from '../cheese/bank.js';
import { whenStill } from '../town/still.js';

const KEY = 'bmo-by-ost';
const DAY = 'bmo-by-ost-dag';
const SVG = 'http://www.w3.org/2000/svg';
const HIGH = [1.18, 1.3, 1.42, 1.54];
const LOW = [0.5, 0.6, 0.7, 0.8];
const GATE = [1.12, 1.2, 1.3, 1.42];
const KNEE = 0.3;

const read = () => {
  try {
    const list = JSON.parse(storage.get(KEY));
    return new Set(Array.isArray(list) ? list.filter(item => typeof item === 'string') : []);
  } catch (error) {
    return new Set();
  }
};

const shipCame = () => {
  try {
    if (!JSON.parse(storage.get('bmo-hav'))?.done?.ost) return false;
  } catch (error) {
    return false;
  }
  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(part => String(part).padStart(2, '0'))
    .join('-');
  const seen = storage.get(DAY);
  if (seen && seen >= today) return false;
  if (seen) storage.set(KEY, '[]');
  storage.set(DAY, today);
  return Boolean(seen);
};

const sweep = (from, to, prefer) => {
  const spots = [];
  for (let x = Math.min(from, to); x <= Math.max(from, to); x += 5) spots.push(x);
  return spots.sort((a, b) => Math.abs(a - prefer) - Math.abs(b - prefer));
};

export function setupCheese({ section, strip, walker, particles, calm, sprite, height }) {
  cheeseBank();
  const shipped = shipCame();
  const taken = read();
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

  const plan = anchors => {
    const slots = [{ key: 'gate', gate: true }];
    const park = stops.findIndex(stop => stop.classList.contains('park-ven'));
    for (let gap = 0; gap < anchors.length - 1; gap++) {
      if (park >= 0 && gap === park) continue;
      const castle = stops[gap]?.closest('.borg') && stops[gap + 1]?.closest('.borg');
      if (castle && gap !== 2) continue;
      const n = castle ? 1 : park >= 0 && gap > park ? gap - 1 : gap;
      slots.push({ key: `g${n}`, gap, high: !calm.matches && n % 2 === 1 });
    }
    return slots;
  };

  const place = (slots, anchors, unit) => {
    const home =
      (parseFloat(getComputedStyle(section).getPropertyValue('--gaa')) / 100 || 0.3) *
      layer.offsetWidth;
    const origin = layer.getBoundingClientRect().left + home;
    const floor = ground
      ? ground.getBoundingClientRect().top
      : walker.getBoundingClientRect().bottom;
    const size = unit * 0.46;
    const blocks = obstacleBoxes(section);
    const free = (at, lift) => {
      const bottom = floor - lift * unit;
      const left = origin + at - size / 2;
      return !clash({ l: left, r: left + size, t: bottom - size, b: bottom }, blocks);
    };
    const find = (positions, lifts) => {
      for (const lift of lifts) for (const at of positions) if (free(at, lift)) return { at, lift };
      return null;
    };
    const covers = (at, lift) => {
      const bottom = floor - lift * unit;
      const left = origin + at - size / 2;
      return blocks.reduce((sum, box) => {
        const wide = Math.min(left + size, box.r) - Math.max(left, box.l);
        const tall = Math.min(bottom, box.b) - Math.max(bottom - size, box.t);
        return sum + Math.max(0, wide) * Math.max(0, tall);
      }, 0);
    };
    const least = (positions, lifts) =>
      lifts
        .flatMap(lift => positions.map(at => ({ at, lift, cover: covers(at, lift) })))
        .reduce((best, spot) => (spot.cover < best.cover ? spot : best));
    for (const slot of slots) {
      let spot = null;
      if (slot.gate) {
        const door = anchors[0];
        spot = calm.matches
          ? find(sweep(door + unit * 0.65, door + unit * 2, door + unit * 0.9), LOW)
          : find(sweep(door - unit * 1.4, door - unit * 0.12, door - unit * 0.7), GATE);
        slot.high = !calm.matches;
        if (!spot)
          spot = {
            at: door - unit * (calm.matches ? -0.9 : 0.7),
            lift: calm.matches ? LOW[0] : GATE[0],
          };
        slot.reach = Math.max(0.6, Math.abs(spot.at - door) / unit + 0.25);
      } else {
        const from = anchors[slot.gap] + unit * 0.3;
        const to = anchors[slot.gap + 1] - unit * 0.3;
        const positions = sweep(from, to, (from + to) / 2);
        spot = find(positions, slot.high ? HIGH : LOW);
        if (!spot && !calm.matches) {
          spot = find(positions, slot.high ? LOW : HIGH);
          if (spot) slot.high = !slot.high;
        }
        if (!spot) {
          const wide = sweep(from - unit * 0.6, to + unit * 0.6, (from + to) / 2);
          spot = find(wide, calm.matches ? [...LOW, KNEE] : [...HIGH, ...LOW, KNEE]);
          if (spot) slot.high = spot.lift >= HIGH[0];
        }
        if (!spot) spot = least(positions, slot.high ? HIGH : LOW);
      }
      slot.spot = spot;
    }
  };

  const layout = force => {
    const anchors = stopAnchors();
    if (anchors.length < 2) return;
    const unit = walker.offsetHeight || 100;
    layer.style.setProperty('--u', `${unit}px`);
    const mark = `${anchors.join(',')}|${calm.matches}|${unit}`;
    if (mark === seen && !force) return;
    seen = mark;
    const slots = plan(anchors);
    place(slots, anchors, unit);
    const keep = new Map(slices.map(slice => [slice.key, slice]));
    slices = [];
    for (const slot of slots) {
      const old = keep.get(slot.key);
      const el = old ? old.el : build(slot.key);
      if (!slot.spot) {
        el.remove();
        continue;
      }
      el.classList.toggle('hoej', Boolean(slot.high));
      el.classList.toggle('lav', !slot.high);
      el.style.left = `calc(var(--gaa) + ${slot.spot.at}px)`;
      el.style.bottom = `calc(var(--jord) + var(--u) * ${slot.spot.lift})`;
      if (!taken.has(slot.key) && !el.isConnected) layer.append(el);
      slices.push({ key: slot.key, el, reach: slot.reach || 0.36 });
    }
    for (const slice of slices)
      if (slice.el.isConnected) {
        const box = slice.el.getBoundingClientRect();
        slice.last = box.left + box.width / 2;
      }
    tell();
  };

  const pop = slice => {
    const box = slice.el.getBoundingClientRect();
    const eaten = read();
    const fresh = !eaten.has(slice.key);
    for (const key of eaten) taken.add(key);
    taken.add(slice.key);
    storage.set(KEY, JSON.stringify([...taken]));
    if (fresh) addCheese(1, 'gade');
    particles.crumbs(box.left + box.width / 2, box.top + box.height / 2);
    if (sound.live) {
      sound.tone('triangle', 760, 1180, 0.1, 0.12);
      sound.tone('sine', 1180, 1560, 0.1, 0.07, 0.07);
    }
    if (calm.matches) slice.el.remove();
    else {
      slice.el.classList.add('pop');
      setTimeout(() => slice.el.remove(), 360);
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
