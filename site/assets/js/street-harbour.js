import { storage } from './utils.js';
import { setupWalkOut } from './street-harbour-walk.js';

const SVG = 'http://www.w3.org/2000/svg';
const SPRITE = 'assets/kvarter.svg?v=3';
const DEPTH = 0.6;
const END = 960;
const BOAT = [420, 760];
const LAMPS = [
  [534, 772],
  [628, 772],
  [722, 772],
  [796, 760],
  [858, 760],
];
const CLOSED = 'Havnen er lukket, så længe politiet er her.';
const OPEN = 'Havnen. Sejl ud på Bollehavet';
const SAID = 4200;
const FROM_SEA = 'bmo-fra-havet';
const root = document.documentElement;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const draw = (tag, attributes = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  return el;
};

const lit = () => {
  try {
    return JSON.parse(storage.get('bmo-hav')).owned.includes('lygter');
  } catch (error) {
    return false;
  }
};

const lamps = () => {
  const group = draw('g', { class: 'havn-lamper' });
  for (const [x, y] of LAMPS)
    group.append(
      draw('path', { d: `M${x},${y}v-34`, class: 'havn-pael' }),
      draw('circle', { cx: x, cy: y - 40, r: 22, class: 'havn-skaer' }),
      draw('circle', { cx: x, cy: y - 40, r: 8, class: 'havn-pare' }),
    );
  return group;
};

const flag = name => {
  try {
    const value = sessionStorage.getItem(name);
    sessionStorage.removeItem(name);
    return value === '1';
  } catch (error) {
    return false;
  }
};

const scene = (viewBox, name) => {
  const svg = draw('svg', { viewBox });
  svg.append(draw('use', { href: `${SPRITE}#${name}` }));
  return svg;
};

export function setupHarbour({ section, strip, walker, calm, blocked, town }) {
  const link = strip.querySelector('.havn-vej');
  const back = section.querySelector('.gade-bagby');
  const barrier = section.querySelector('.gade-sperre');
  const castle = section.querySelector('.univers-kort > .borg');
  if (!link || !back || !barrier || !castle) return null;
  const layer = make('div', 'gade-havn');
  layer.setAttribute('aria-hidden', 'true');
  const sweep = make('div', 'havn-fyr');
  const beam = draw('svg', { viewBox: '-440 -440 880 880' });
  beam.append(
    draw('use', { href: `${SPRITE}#havn-lys`, x: -440, y: -440, width: 880, height: 880 }),
  );
  sweep.append(beam);
  const body = make('div', 'havn-krop');
  const boat = make('div', 'havn-baad');
  boat.append(scene('0 0 290 290', 'havn-baad'));
  body.append(make('i', 'havn-glod'), scene('0 0 1280 860', 'havn'), boat);
  layer.append(sweep, body);
  back.after(layer);

  const tag = make('div', 'by-vink havn-vink');
  tag.setAttribute('aria-hidden', 'true');
  const voice = make('p', 'by-skjult');
  voice.setAttribute('role', 'status');
  section.append(voice);

  let left = 0;
  let scale = 0.5;
  let castleEnd = 0;
  let shown = false;
  let sx = 0;
  let said = 0;

  const shut = () => root.classList.contains('jagt') || root.classList.contains('snuppet');
  const atBarrier = () =>
    calm ? sx <= 4 : town.position() <= town.floor() + walker.offsetWidth * 0.45;

  const out = setupWalkOut({
    section,
    strip,
    walker,
    link,
    barrier,
    layer,
    town,
    goal: () => {
      const art = layer.getBoundingClientRect();
      return [
        art.left + BOAT[0] * scale,
        art.top + BOAT[1] * scale,
        BOAT[0] * scale,
        BOAT[1] * scale,
      ];
    },
  });

  const hint = () => {
    const closed = shut();
    const visible = !out.leaving() && !blocked() && (said || (atBarrier() && shown));
    if (visible && !tag.isConnected) {
      section.append(tag);
      void tag.offsetWidth;
    }
    tag.classList.toggle('vist', Boolean(visible));
    if (!visible) return;
    const key = `${closed}|${matchMedia('(hover: none)').matches}`;
    if (tag.dataset.key !== key) {
      tag.dataset.key = key;
      tag.classList.toggle('lukket', closed);
      const enter = closed || matchMedia('(hover: none)').matches;
      tag.replaceChildren(
        ...(enter ? [] : [make('kbd', 'tast bred', 'Enter')]),
        make('span', '', closed ? CLOSED : 'Havnen'),
      );
    }
    const view = section.getBoundingClientRect();
    const man = walker.getBoundingClientRect();
    const middle = man.left + man.width / 2 - view.left;
    const x = clamp(middle - tag.offsetWidth / 2, 8, view.width - tag.offsetWidth - 8);
    tag.style.setProperty('--x', `${x.toFixed(0)}px`);
    tag.style.setProperty('--y', `${(man.top - view.top - tag.offsetHeight - 10).toFixed(0)}px`);
    tag.style.setProperty('--hale', `${(middle - x).toFixed(0)}px`);
    tag.dataset.side = 'is-down';
  };

  const render = at => {
    sx = at;
    const x = calm ? left : left - DEPTH * sx;
    const end = x + END * scale;
    layer.style.visibility = end > 0 ? '' : 'hidden';
    if (end > 0) layer.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
    shown = !calm || castleEnd - sx >= end;
    layer.classList.toggle('gemt', !shown);
    link.classList.toggle('slumrer', !shown);
    hint();
  };

  const measure = () => {
    const origin = strip.getBoundingClientRect().left - strip.scrollLeft;
    const box = castle.getBoundingClientRect();
    const edge = box.left - origin;
    castleEnd = box.right - origin;
    scale = layer.offsetWidth / 1280;
    left = clamp(edge - 570 * scale, -130 * scale, -50 * scale);
    link.style.width = `${Math.max(44, edge - 4).toFixed(0)}px`;
  };

  const quay = () => {
    body.querySelector('.havn-kaj')?.remove();
    if (!lit()) return;
    const top = draw('svg', { viewBox: '0 0 1280 860', class: 'havn-kaj' });
    top.append(lamps());
    body.append(top);
  };

  const label = () => {
    const closed = shut();
    link.setAttribute('aria-label', closed ? CLOSED : OPEN);
    if (closed) link.setAttribute('aria-disabled', 'true');
    else link.removeAttribute('aria-disabled');
    if (!closed) {
      clearTimeout(said);
      said = 0;
      voice.textContent = '';
    }
    hint();
  };

  const refuse = () => {
    clearTimeout(said);
    said = setTimeout(() => {
      said = 0;
      hint();
    }, SAID);
    voice.textContent = CLOSED;
    hint();
  };

  const plain = event =>
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

  link.addEventListener('click', event => {
    if (shut()) {
      event.preventDefault();
      return refuse();
    }
    if (blocked() || out.leaving()) return event.preventDefault();
    if (calm || !plain(event)) return;
    event.preventDefault();
    out.leave();
    hint();
  });
  link.addEventListener('auxclick', event => shut() && event.preventDefault());
  link.addEventListener('focus', () => {
    if (!link.matches(':focus-visible') || out.leaving() || blocked()) return;
    town.walk(town.floor());
  });
  addEventListener(
    'keydown',
    event => {
      if (out.leaving() || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== 'Enter' && event.key !== 'ArrowDown') return;
      if (event.target instanceof Element && event.target.closest('a, button, summary, input'))
        return;
      if (blocked() || !atBarrier() || !shown) return;
      event.preventDefault();
      link.click();
    },
    true,
  );
  new MutationObserver(label).observe(root, { attributes: true, attributeFilter: ['class'] });
  addEventListener('storage', event => event.key === 'bmo-hav' && quay());
  addEventListener('pageshow', event => {
    if (!event.persisted) return;
    const was = out.settle();
    if (flag(FROM_SEA) || was) town.place(town.floor());
    quay();
  });
  label();
  quay();

  return {
    render,
    measure,
    arrive: () => flag(FROM_SEA) && town.place(town.floor()),
  };
}
