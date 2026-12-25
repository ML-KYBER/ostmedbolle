import { clamp } from '../core/utils.js';
import { CLOSED, createHarbourHint } from './harbour-hint.js';
import { createHarbourScene } from './harbour-scene.js';
import { setupWalkOut } from './harbour-walk.js';

const DEPTH = 0.6;
const WIDTH = 1280;
const END = 960;
const BOAT = [420, 760];
const OPEN = 'Havnen. Sejl ud på Bollehavet';
const SAID = 4200;
const FROM_SEA = 'bmo-fra-havet';
const root = document.documentElement;

const shut = () => root.classList.contains('jagt') || root.classList.contains('snuppet');

const comesFromSea = () => {
  try {
    const value = sessionStorage.getItem(FROM_SEA);
    sessionStorage.removeItem(FROM_SEA);
    return value === '1';
  } catch (error) {
    return false;
  }
};

const plainClick = event =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

const opensHarbour = event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return false;
  if (event.key !== 'Enter' && event.key !== 'ArrowDown') return false;
  return !(event.target instanceof Element && event.target.closest('a, button, summary, input'));
};

const createVoice = section => {
  const voice = document.createElement('p');
  voice.className = 'by-skjult';
  voice.setAttribute('role', 'status');
  section.append(voice);
  return voice;
};

const createHorizon = ({ strip, link, layer, castle, calm }) => {
  const horizon = { scroll: 0, scale: 0.5, shown: false };
  let left = 0;
  let castleEnd = 0;

  const measure = () => {
    const origin = strip.getBoundingClientRect().left - strip.scrollLeft;
    const box = castle.getBoundingClientRect();
    const edge = box.left - origin;
    castleEnd = box.right - origin;
    horizon.scale = layer.offsetWidth / WIDTH;
    left = clamp(edge - 570 * horizon.scale, -130 * horizon.scale, -50 * horizon.scale);
    link.style.width = `${Math.max(44, edge - 4).toFixed(0)}px`;
  };
  const render = scroll => {
    horizon.scroll = scroll;
    const x = calm ? left : left - DEPTH * scroll;
    const end = x + END * horizon.scale;
    layer.style.visibility = end > 0 ? '' : 'hidden';
    if (end > 0) layer.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
    horizon.shown = !calm || castleEnd - scroll >= end;
    layer.classList.toggle('gemt', !horizon.shown);
    link.classList.toggle('slumrer', !horizon.shown);
  };
  const boat = () => {
    const art = layer.getBoundingClientRect();
    const [x, y] = BOAT.map(value => value * horizon.scale);
    return [art.left + x, art.top + y, x, y];
  };
  return Object.assign(horizon, { measure, render, boat });
};

export function setupHarbour({ section, strip, walker, calm, blocked, walk, way }) {
  const link = strip.querySelector('.havn-vej');
  const back = section.querySelector('.gade-bagby');
  const barrier = section.querySelector('.gade-sperre');
  const castle = section.querySelector('.univers-kort > .borg');
  if (!link || !back || !barrier || !castle) return null;

  const { layer, hangLamps } = createHarbourScene();
  back.after(layer);
  const voice = createVoice(section);
  const showHint = createHarbourHint(section, walker);
  const horizon = createHorizon({ strip, link, layer, castle, calm });
  const out = setupWalkOut({
    section,
    strip,
    walker,
    link,
    barrier,
    layer,
    walk,
    way,
    goal: horizon.boat,
  });
  let said = 0;

  const atBarrier = () =>
    calm ? horizon.scroll <= 4 : walk.at <= way.floor + walker.offsetWidth * 0.45;
  const wanted = () => said || (atBarrier() && horizon.shown);
  const hint = () => showHint(Boolean(!out.leaving() && !blocked() && wanted()), shut());
  const render = scroll => {
    horizon.render(scroll);
    hint();
  };
  const label = () => {
    const closed = shut();
    link.setAttribute('aria-label', closed ? CLOSED : OPEN);
    if (closed) link.setAttribute('aria-disabled', 'true');
    else {
      link.removeAttribute('aria-disabled');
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

  link.addEventListener('click', event => {
    if (shut()) {
      event.preventDefault();
      return refuse();
    }
    if (blocked() || out.leaving()) return event.preventDefault();
    if (calm || !plainClick(event)) return;
    event.preventDefault();
    out.leave();
    hint();
  });
  link.addEventListener('auxclick', event => shut() && event.preventDefault());
  link.addEventListener('focus', () => {
    if (!link.matches(':focus-visible') || out.leaving() || blocked()) return;
    walk.walkOn(way.floor, true);
  });
  addEventListener(
    'keydown',
    event => {
      if (out.leaving() || !opensHarbour(event)) return;
      if (blocked() || !atBarrier() || !horizon.shown) return;
      event.preventDefault();
      link.click();
    },
    true,
  );
  new MutationObserver(label).observe(root, { attributes: true, attributeFilter: ['class'] });
  addEventListener('storage', event => event.key === 'bmo-hav' && hangLamps());
  addEventListener('pageshow', event => {
    if (!event.persisted) return;
    const was = out.settle();
    if (comesFromSea() || was) walk.jumpTo(way.floor);
    hangLamps();
  });
  label();
  hangLamps();

  return {
    render,
    measure: horizon.measure,
    arrive: () => comesFromSea() && walk.jumpTo(way.floor),
  };
}
