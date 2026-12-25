import { whenStill } from '../town/still.js';
import { setupAbyss } from './abyss.js';
import { setupDoors } from './doors.js';
import { setupHarbour } from './harbour.js';
import { setupStreetInput } from './input.js';
import { savedSpot } from './memory.js';
import { findParts } from './parts.js';
import { placeProps } from './props.js';
import { setupSeason } from './season.js';
import { createView } from './view.js';
import { createWalk } from './walk.js';
import { createWay } from './way.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const ELSEWHERE = [
  'velkomst',
  'kort',
  'playing',
  'in-space',
  'privat-ind',
  'afgrund-ind',
  'snuppet',
  'husintro',
];

let town = null;

export const walkTo = (index, instant) => town?.walkTo(index, instant);
export const walkSpeed = () => (town ? town.walkSpeed() : 0);
export const streetEnds = () => (town ? town.ends() : [0, 0]);
export const halt = () => town?.halt();
export const currentStop = () => (town ? town.currentStop() : -1);
export const stopAnchors = () => (town ? town.stopAnchors() : []);
export const showRooms = () => (town ? town.showRooms() : Promise.resolve());
export const walkToHarbour = () => town?.toHarbour();

const busyTown = section =>
  section.closest('[inert]') ||
  section.classList.contains('snakker') ||
  section.classList.contains('spil-kort') ||
  section.classList.contains('havn-ud') ||
  document.querySelector('.dialogue') ||
  document.querySelector('dialog:modal') ||
  ELSEWHERE.some(name => document.documentElement.classList.contains(name));

const lightRooms = (rooms, calm) => {
  if (calm) {
    rooms.forEach(room => room.classList.add('vist'));
    return Promise.resolve();
  }
  return new Promise(resolve =>
    rooms.forEach((room, n) =>
      setTimeout(() => {
        room.classList.add('vist');
        if (n === rooms.length - 1) setTimeout(resolve, 350);
      }, n * 450),
    ),
  );
};

const walkWithFocus = ({ strip, list, links, sign }, way, walk) => {
  list.addEventListener('focusin', ({ target }) => {
    if (target === sign) {
      if (sign.matches(':focus-visible') && !walk.entered) walk.walkOn(way.sign, true);
      return;
    }
    const link = target.closest('.uk');
    const index = links.indexOf(link);
    if (index >= 0 && link.matches(':focus-visible')) walk.goTo(index);
  });
  strip.addEventListener('focusin', ({ target }) => {
    if (target.closest('.by-figurer') && target.matches(':focus-visible')) walk.goTo(0);
  });
};

const createStreet = (parts, calm, blocked) => {
  const { section, strip } = parts;
  const street = { harbour: null };
  const frame = { scroll: 0, offset: 0, written: -1 };

  const way = createWay(parts, calm);
  const view = createView(parts, way, {
    calm,
    follow: scroll => street.harbour?.render(scroll),
  });
  const render = () => view.render(frame.scroll, frame.offset, walk.entered);
  const show = () => {
    frame.scroll = frame.written = way.scrollAt(walk.at);
    frame.offset = walk.at - frame.scroll;
    strip.scrollLeft = frame.scroll;
    render();
  };
  const walk = createWalk(parts, way, {
    calm,
    blocked,
    show,
    onMouth: () => section.dispatchEvent(new CustomEvent('gade:mund')),
  });

  const measure = () => {
    way.measureStops();
    way.measureEnds();
    street.harbour?.measure();
    frame.scroll = strip.scrollLeft;
    way.measureGuests();
    view.forgetShade();
    placeProps(parts, way, calm);
  };
  const remeasure = () => {
    const { stop } = view;
    const share = stop >= 0 ? (walk.at - way.anchors[stop]) / way.speed : 0;
    measure();
    if (stop >= 0) walk.jumpTo(way.anchors[stop] + share * way.speed);
    else render();
  };
  const followScroll = () => {
    const now = strip.scrollLeft;
    if (Math.abs(now - frame.written) < (calm ? 16 : 1.5)) return;
    frame.scroll = frame.written = now;
    walk.slideTo(now + frame.offset);
    render();
  };

  return Object.assign(street, { way, view, walk, measure, remeasure, followScroll });
};

const openTheTown = ({ way, view, walk }, rooms, calm) => {
  town = {
    walkTo: walk.goTo,
    walkSpeed: () => way.speed,
    ends: () => [way.floor, way.sign],
    halt: walk.halt,
    currentStop: () => view.stop,
    stopAnchors: () => [...way.anchors],
    showRooms: () => lightRooms(rooms, calm),
    toHarbour: () => walk.walkOn(way.floor, true),
  };
};

export function setupStreet(section) {
  const parts = findParts(section);
  const { strip, list, links, houses, walker, prev, next, sign } = parts;
  const calm = reduced.matches;
  const blocked = () => busyTown(section);
  const street = createStreet(parts, calm, blocked);
  const { way, view, walk } = street;

  if (!calm) strip.classList.add('styret');
  strip.addEventListener('scroll', street.followScroll, { passive: true });
  const stepIn = () => {
    if (view.stop >= 0 && !blocked()) links[view.stop].click();
  };
  setupStreetInput({ section, strip, prev, next, calm, blocked, walk, way, stepIn });
  walkWithFocus(parts, way, walk);
  const markVisits = setupDoors({
    list,
    links,
    houses,
    blocked,
    calm,
    light: view.light,
    goTo: walk.goTo,
    current: () => view.stop,
  });
  document.addEventListener('dialogue:open', () => section.classList.add('snakker'));
  document.addEventListener('dialogue:close', () => section.classList.remove('snakker'));
  setupSeason(section);

  const place = whenStill(street.remeasure);
  addEventListener('resize', place);
  new ResizeObserver(place).observe(document.querySelector('footer'));
  document.fonts.ready.then(place);
  street.harbour = setupHarbour({ section, strip, walker, calm, blocked, walk, way });
  markVisits();
  street.measure();
  const spot = savedSpot(way.last);
  walk.goTo(Math.max(0, spot), true);
  if (spot < 0 && !calm) next.classList.add('vink');
  street.harbour?.arrive();
  walker.classList.remove('gaar');
  openTheTown(street, parts.rooms, calm);
  setupAbyss({ section, walker, sign, walk, way });
}
