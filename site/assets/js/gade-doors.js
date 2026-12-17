import { markVisited, saveSpot, stopKey, visitedKeys } from './gade-store.js';

export function setupDoors({ list, links, houses, blocked, calm, light, goTo, current }) {
  const stamp = () => {
    const seen = visitedKeys();
    houses.forEach((item, i) => item.classList.toggle('besoegt', seen.includes(stopKey(links[i]))));
  };
  let entered = -1;
  const remember = i => {
    markVisited(links[i]);
    saveSpot(i);
    stamp();
  };
  list.addEventListener(
    'click',
    event => {
      if (!event.isTrusted || !blocked() || !event.target.closest('.uk')) return;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
  list.addEventListener('click', event => {
    const link = event.target.closest('.uk');
    const i = links.indexOf(link);
    if (i < 0) return;
    remember(i);
    if (
      link.tagName === 'BUTTON' ||
      link.getAttribute('href').startsWith('kort/') ||
      link.origin !== location.origin
    ) {
      entered = -1;
      light(i);
      goTo(i, link.tagName !== 'BUTTON');
      return;
    }
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      calm
    )
      return;
    event.preventDefault();
    entered = i;
    light(i);
    houses[i].classList.add('ind');
    setTimeout(() => location.assign(link.href), 360);
  });
  addEventListener('pagehide', () => {
    const spot = entered >= 0 ? entered : current();
    if (spot >= 0) saveSpot(spot);
  });
  addEventListener('pageshow', event => {
    entered = -1;
    if (event.persisted) houses.forEach(item => item.classList.remove('ind'));
  });
  return stamp;
}
