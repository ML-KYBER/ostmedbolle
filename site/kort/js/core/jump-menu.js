import { steder } from '../../../assets/js/places/place-data.js';
import {
  ABROAD,
  DISTRICTS,
  REST_OF_COPENHAGEN,
  areaOf,
} from '../../../assets/js/places/geography.js';
import { make } from '../../../assets/js/core/elements.js';
import { clearPadding, fitPadding, map, showUserMarker } from '../map/map.js';
import { COPENHAGEN_BOUNDS, boundsOf } from '../places/places.js';
import { createUnvisitedSwitch } from '../places/unvisited-switch.js';
import { query, reducedMotion } from './page.js';
import { createButton } from './parts.js';
import { formatPlaceCount } from './words.js';
import { createPopupMenu } from './popup-menu.js';
import { actions } from './state.js';

const SWITCH_PAUSE = 260;

const button = query('#verden');
const menu = make('div', 'hop');
let popup = null;

const inCopenhagen = place => [...DISTRICTS, REST_OF_COPENHAGEN].includes(areaOf(place));
const inDenmark = place => areaOf(place) !== ABROAD;
const inAarhus = place => areaOf(place) === 'Aarhus';

const DESTINATIONS = [
  ['København', steder.filter(inCopenhagen), COPENHAGEN_BOUNDS],
  ['Aarhus', steder.filter(inAarhus)],
  ['Danmark', steder.filter(inDenmark)],
  ['Hele verden', steder],
].filter(([, places]) => places.length);

const createChoice = (name, note) => {
  const choice = createButton('hop-valg');
  const text = make('small', null, note);
  choice.append(make('b', null, name), text);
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
  menu.append(make('p', 'hop-titel', 'Vis på kortet'));
  addUnvisitedSwitch();
  menu.append(make('p', 'hop-titel', 'Hop til'));
  addNearMe();
  for (const [name, places, bounds] of DESTINATIONS) {
    const { choice } = createChoice(name, formatPlaceCount(places.length));
    choice.addEventListener('click', () => flyToBounds(bounds ?? boundsOf(places)));
  }
  popup = createPopupMenu(button, menu);
};
