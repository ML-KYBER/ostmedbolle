import { clamp } from '../core/numbers.js';

const SKYLINE = 0.28;
const BACK_ROW = 0.6;
const FRONT = 1.35;
const STANDS_STILL = 170;

const smooth = share => share * share * (3 - 2 * share);

export const createView = (parts, way, { calm, follow }) => {
  const { section, houses, walker, prev, next, skyline, backRow, front, dusk } = parts;
  const told = { stop: -1, at: NaN };
  const view = { stop: -1 };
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
    slide(skyline, -gone * SKYLINE);
    slide(backRow, -gone * BACK_ROW);
    slide(front, -gone * FRONT);
  };

  const darken = at => {
    const evening = smooth(clamp((at - way.duskFrom) / (way.duskTo - way.duskFrom), 0, 1));
    const night = smooth(clamp((at - way.duskTo) / (way.mouth - way.duskTo), 0, 1));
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
    prev.classList.toggle('skjult', stop === 0);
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
    section.dispatchEvent(
      new CustomEvent('gade:skridt', { detail: { index: stop, p: at, sx: scroll } }),
    );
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
    if (Math.abs(offset) < 0.5) walker.style.removeProperty('left');
    else walker.style.left = `calc(var(--gaa) + ${offset.toFixed(1)}px)`;
    const stop = way.nearest(at);
    if (stop !== view.stop) arriveAt(stop);
    showEnd(entered || at >= way.mouth - 1);
    tell(stop, at, scroll);
    stride(at);
  };

  const forgetShade = () => {
    shade = -1;
  };

  return Object.assign(view, { render, light, forgetShade });
};
