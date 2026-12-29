import { smoothstep } from '../core/easing.js';
import { createSnow } from './snow.js';

/** How far a layer moves when the street moves one. */
export const DEPTHS = { skyline: 0.28, backRow: 0.6, front: 1.35 };
const STANDS_STILL = 170;

export const createView = (parts, way, { calm, follow }) => {
  const { section, houses, walker, prev, next, skyline, backRow, front, dusk } = parts;
  const told = { stop: -1, at: NaN };
  const view = { stop: -1 };
  const snow = createSnow(parts, way);
  let shade = -1;
  let atEnd = null;
  let before = null;
  let walked = false;
  let standing = 0;

  const slide = (layer, distance) => {
    layer.style.transform = `translate3d(${distance}px,0,0)`;
  };
  const slideLayers = scroll => {
    const gone = scroll - way.added;
    slide(skyline, -gone * DEPTHS.skyline);
    slide(backRow, -gone * DEPTHS.backRow);
    slide(front, -gone * DEPTHS.front);
  };

  const darken = at => {
    const evening = smoothstep(way.duskFrom, way.duskTo, at);
    const night = smoothstep(way.duskTo, way.mouth, at);
    const now = evening + night;
    if (now === shade) return;
    if (Math.abs(now - shade) <= 0.004 && !Number.isInteger(now)) return;
    shade = now;
    dusk.style.opacity = (Math.min(now, 1) * 0.82 + Math.max(0, now - 1) * 0.11).toFixed(3);
    for (const layer of [skyline, backRow]) {
      if (now) layer.style.opacity = (1 - Math.min(now, 1) * 0.85).toFixed(3);
      else layer.style.removeProperty('opacity');
    }
  };

  const light = stop => {
    houses[view.stop]?.classList.remove('taendt');
    view.stop = stop;
    houses[stop].classList.add('taendt');
  };
  const arriveAt = stop => {
    light(stop);
    section.dataset.stop = String(stop);
    prev.setAttribute('aria-label', stop === 0 ? 'Gå til Havnen' : 'Forrige hus');
    next.setAttribute('aria-label', stop === way.last ? 'Gå videre' : 'Næste hus');
  };
  const showEnd = ended => {
    if (ended === atEnd) return;
    atEnd = ended;
    next.classList.toggle('skjult', ended);
  };

  const tell = (stop, at, scroll) => {
    if (stop === told.stop && Math.abs(at - told.at) <= 0.5) return;
    told.stop = stop;
    told.at = at;
    section.dispatchEvent(new CustomEvent('street:step', { detail: { stop, at, scroll } }));
  };

  const stride = at => {
    if (before === null) {
      before = at;
      return;
    }
    if (Math.abs(at - before) <= 0.2) return;
    if (!walked) {
      walked = true;
      next.classList.remove('vink');
    }
    if (!calm) {
      walker.classList.add('gaar');
      walker.classList.toggle('baglaens', at < before);
      clearTimeout(standing);
      standing = setTimeout(() => walker.classList.remove('gaar'), STANDS_STILL);
    }
    before = at;
  };

  const render = (scroll, offset, entered) => {
    const at = scroll + offset;
    if (!calm) slideLayers(scroll);
    follow(scroll);
    darken(at);
    snow.render(scroll, at);
    if (Math.abs(offset) < 0.5) walker.style.removeProperty('left');
    else walker.style.left = `calc(var(--gaa) + ${offset.toFixed(1)}px)`;
    const stop = way.nearest(at);
    if (stop !== view.stop) arriveAt(stop);
    showEnd(entered || at >= way.mouth - 1);
    tell(stop, at, scroll);
    stride(at);
  };

  const measure = () => {
    shade = -1;
    snow.measure();
  };

  return Object.assign(view, { render, light, measure });
};
