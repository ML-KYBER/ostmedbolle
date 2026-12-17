import { steder } from './place-data.js';
import { clearPadding, fitPadding, map, showUserMarker } from './map.js';
import { COPENHAGEN_BOUNDS, DISTRICTS, areaOf, boundsOf } from './places.js';
import { actions } from './state.js';
import { createButton, createElement, query, reducedMotion } from './helpers.js';

const button = query('#verden');
const menu = createElement('div', 'hop');
let keyboardUse = false,
  closeTimer = 0;

const inCopenhagen = place => [...DISTRICTS, 'Resten af KBH'].includes(areaOf(place));
const inDenmark = place => areaOf(place) !== 'Udlandet';
const inAarhus = place => areaOf(place) === 'Aarhus';

const DESTINATIONS = [
  ['København', steder.filter(inCopenhagen), COPENHAGEN_BOUNDS],
  ['Aarhus', steder.filter(inAarhus)],
  ['Danmark', steder.filter(inDenmark)],
  ['Hele verden', steder],
].filter(([, places]) => places.length);

const placeCount = count => `${count} ${count === 1 ? 'sted' : 'steder'}`;

const createChoice = (name, note) => {
  const choice = createButton('hop-valg');
  const text = createElement('small', null, note);
  choice.append(createElement('b', null, name), text);
  menu.append(choice);
  return { choice, text };
};

const isOpen = () => button.getAttribute('aria-expanded') === 'true';

const openMenu = fromKeyboard => {
  clearTimeout(closeTimer);
  keyboardUse = fromKeyboard;
  const box = button.getBoundingClientRect();
  menu.style.setProperty('--hop-x', `${box.left + box.width / 2}px`);
  menu.style.setProperty('--hop-y', `${innerHeight - box.top + 12}px`);
  menu.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => menu.classList.add('ind'));
  if (fromKeyboard) menu.querySelector('button:not([hidden])').focus({ preventScroll: true });
};

const closeMenu = () => {
  if (!isOpen()) return;
  button.setAttribute('aria-expanded', 'false');
  menu.classList.remove('ind');
  if (menu.contains(document.activeElement)) {
    if (keyboardUse) button.focus({ preventScroll: true });
    else document.activeElement.blur();
  } else if (!keyboardUse && document.activeElement === button) button.blur();
  if (reducedMotion.matches) menu.hidden = true;
  else closeTimer = setTimeout(() => (menu.hidden = true), 220);
};

const flyToBounds = bounds => {
  closeMenu();
  actions.closePanel();
  clearPadding();
  map.fitBounds(bounds, {
    padding: fitPadding(),
    maxZoom: 14,
    duration: reducedMotion.matches ? 0 : 1600,
  });
};

const addNearMe = () => {
  const { choice, text } = createChoice('Nær mig', 'Din placering');
  if (!navigator.geolocation) choice.hidden = true;
  choice.addEventListener('click', () => {
    choice.classList.add('vent');
    text.textContent = 'Finder dig…';
    navigator.geolocation.getCurrentPosition(
      position => {
        choice.classList.remove('vent');
        text.textContent = 'Din placering';
        const here = { lat: position.coords.latitude, lon: position.coords.longitude };
        showUserMarker(here);
        closeMenu();
        actions.closePanel();
        clearPadding();
        map.flyTo({
          center: [here.lon, here.lat],
          zoom: Math.max(map.getZoom(), 14),
          duration: reducedMotion.matches ? 0 : 1600,
        });
      },
      () => {
        choice.classList.remove('vent');
        text.textContent = 'Din placering kunne ikke findes';
      },
      { maximumAge: 300000, timeout: 12000 },
    );
  });
};

export const setupJumpMenu = () => {
  menu.id = 'hop';
  menu.hidden = true;
  menu.setAttribute('aria-label', 'Hop til');
  menu.append(createElement('p', 'hop-titel', 'Hop til'));
  addNearMe();
  for (const [name, places, bounds] of DESTINATIONS) {
    const { choice } = createChoice(name, placeCount(places.length));
    choice.addEventListener('click', () => flyToBounds(bounds ?? boundsOf(places)));
  }
  document.body.append(menu);
  button.addEventListener('click', e => (isOpen() ? closeMenu() : openMenu(e.detail === 0)));
  addEventListener(
    'pointerdown',
    e => {
      if (isOpen() && !menu.contains(e.target) && !button.contains(e.target)) closeMenu();
    },
    true,
  );
  addEventListener(
    'keydown',
    e => {
      if (!isOpen()) return;
      if (e.key === 'Tab') keyboardUse = true;
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      closeMenu();
    },
    true,
  );
  addEventListener('resize', closeMenu);
};
