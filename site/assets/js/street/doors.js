import { markVisited, saveSpot, stopKey, visitedKeys } from './memory.js';
import {
  comeOutOfDoor,
  diveIntoDoor,
  prepareDoor,
  returnFromHouse,
  sceneOf,
} from '../doors/dive.js';

const STAND = 350;
const SETTLE = 300;
const LONGEST = 1500;
const root = document.documentElement;

const isPage = link =>
  link?.tagName === 'A' &&
  !link.getAttribute('href').startsWith('kort/') &&
  !link.getAttribute('href').startsWith('#') &&
  link.origin === location.origin;
const plain = event =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const settledFrames = () =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

export function setupDoors({ list, links, houses, blocked, calm, light, goTo, current }) {
  const stamp = () => {
    const seen = visitedKeys();
    houses.forEach((item, i) => item.classList.toggle('besoegt', seen.includes(stopKey(links[i]))));
  };
  let entered = -1;
  let standing = 0;
  let passing = false;
  const remember = i => {
    markVisited(links[i]);
    saveSpot(i);
    stamp();
  };
  const passOn = (link, detail) => {
    passing = true;
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
    passing = false;
  };
  list.addEventListener(
    'click',
    event => {
      const link = event.target.closest('.uk');
      if (!link || passing) return;
      const stopped = event.isTrusted && blocked();
      const card = link.tagName === 'BUTTON' && sceneOf(link) && !calm;
      if (!stopped && !card) return;
      event.preventDefault();
      event.stopPropagation();
      if (stopped) return;
      const { detail } = event;
      light(links.indexOf(link));
      diveIntoDoor(houses[links.indexOf(link)], link, {
        keyboard: detail === 0,
        show: () => passOn(link, detail),
      });
    },
    true,
  );
  list.addEventListener('click', event => {
    const link = event.target.closest('.uk');
    const i = links.indexOf(link);
    if (i < 0) return;
    remember(i);
    if (!isPage(link)) {
      entered = -1;
      light(i);
      goTo(i, link.tagName !== 'BUTTON');
      return;
    }
    if (event.defaultPrevented || calm || !plain(event)) return;
    event.preventDefault();
    entered = i;
    light(i);
    diveIntoDoor(houses[i], link, { keyboard: event.detail === 0 });
  });
  for (const kind of ['pointerover', 'pointerdown', 'focusin'])
    list.addEventListener(
      kind,
      event => {
        const link = event.target.closest('.uk');
        if (link && !calm) prepareDoor(link);
      },
      { passive: true },
    );
  list.closest('section')?.addEventListener('gade:skridt', event => {
    clearTimeout(standing);
    const link = links[event.detail.index];
    if (!calm) standing = setTimeout(() => prepareDoor(link), STAND);
  });
  addEventListener('pagehide', () => {
    clearTimeout(standing);
    const spot = entered >= 0 ? entered : current();
    if (spot >= 0) saveSpot(spot);
  });
  addEventListener('pageshow', event => {
    entered = -1;
    if (event.persisted) comeOutOfDoor();
  });
  const awake = async () => {
    const latest = performance.now() + LONGEST;
    while (!list.closest('section.spil') && performance.now() < latest) await pause(40);
  };
  const left = window.bmoDoor?.back?.scene;
  if (left) {
    const i = links.findIndex(link => isPage(link) && link.pathname === left.side);
    if (i >= 0)
      Promise.race([Promise.all([document.fonts?.ready, awake()]), pause(LONGEST)])
        .then(() => pause(SETTLE))
        .then(settledFrames)
        .then(() => returnFromHouse(houses[i], links[i], { keyboard: left.keyboard === true }));
  }
  return stamp;
}
