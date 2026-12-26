import { steder } from '../places/place-data.js';
import { clearPadding, fitPadding, map, showUserMarker } from '../map/map.js';
import { COPENHAGEN_BOUNDS, DISTRICTS, areaOf, boundsOf } from '../places/places.js';
import { createPopupMenu } from './popup-menu.js';
import { createUnvisitedSwitch } from '../places/unvisited-switch.js';
import { actions } from './state.js';
import { createButton, createElement, formatPlaceCount, query, reducedMotion } from './helpers.js';

const SWITCH_PAUSE = 260;

const button = query('#verden');
const menu = createElement('div', 'hop');
let popup = null;

const inCopenhagen = place => [...DISTRICTS, 'Resten af KBH'].includes(areaOf(place));
const inDenmark = place => areaOf(place) !== 'Udlandet';
const inAarhus = place => areaOf(place) === 'Aarhus';

const DESTINATIONS = [
  ['København', steder.filter(inCopenhagen), COPENHAGEN_BOUNDS],
  ['Aarhus', steder.filter(inAarhus)],
  ['Danmark', steder.filter(inDenmark)],
  ['Hele verden', steder],
].filter(([, places]) => places.length);

const createChoice = (name, note) => {
  const choice = createButton('hop-valg');
  const text = createElement('small', null, note);
  choice.append(createElement('b', null, name), text);
  menu.append(choice);
  return { choice, text };
};

const flyToBounds = bounds => {
  popup.close();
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
        popup.close();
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

const addUnvisitedSwitch = () => {
  const { choice, prepare } = createUnvisitedSwitch(e => {
    if (e.detail) setTimeout(popup.close, SWITCH_PAUSE);
  });
  menu.append(choice);
  button.addEventListener('click', prepare);
};

export const setupJumpMenu = () => {
  menu.id = 'hop';
  menu.setAttribute('aria-label', 'Kortet');
  menu.append(createElement('p', 'hop-titel', 'Vis på kortet'));
  addUnvisitedSwitch();
  menu.append(createElement('p', 'hop-titel', 'Hop til'));
  addNearMe();
  for (const [name, places, bounds] of DESTINATIONS) {
    const { choice } = createChoice(name, formatPlaceCount(places.length));
    choice.addEventListener('click', () => flyToBounds(bounds ?? boundsOf(places)));
  }
  popup = createPopupMenu(button, menu);
};
