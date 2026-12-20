import { steder } from './place-data.js';
import { clearPadding, fitPadding, map, showUserMarker } from './map.js';
import { COPENHAGEN_BOUNDS, DISTRICTS, areaOf, boundsOf } from './places.js';
import { createPopupMenu } from './popup-menu.js';
import { loadUnvisited, onUnvisitedChange, showUnvisited, unvisited } from './unvisited.js';
import { actions } from './state.js';
import { createButton, createElement, query, reducedMotion } from './helpers.js';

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

const placeCount = count => `${count} ${count === 1 ? 'sted' : 'steder'}`;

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
  const choice = createButton('hop-valg hop-skift'),
    text = createElement('span'),
    note = createElement('small', null, 'Steder uden BMO-score'),
    track = createElement('i', 'skyder');
  track.setAttribute('aria-hidden', 'true');
  choice.setAttribute('role', 'switch');
  text.append(createElement('b', null, 'Flere bagerier'), note);
  choice.append(text, track);
  menu.append(choice);
  const update = () => {
    choice.setAttribute('aria-checked', String(unvisited.on));
    if (unvisited.places.length)
      note.textContent = `${placeCount(unvisited.places.length)} uden BMO-score`;
  };
  choice.addEventListener('click', e => {
    const isOn = !unvisited.on;
    choice.setAttribute('aria-checked', String(isOn));
    if (e.detail) setTimeout(popup.close, SWITCH_PAUSE);
    showUnvisited(isOn).catch(() => {
      unvisited.on = false;
      note.textContent = 'Kunne ikke hentes. Prøv igen';
      choice.setAttribute('aria-checked', 'false');
    });
  });
  button.addEventListener('click', () =>
    loadUnvisited().then(
      () => update(),
      () => {},
    ),
  );
  onUnvisitedChange(update);
  update();
};

export const setupJumpMenu = () => {
  menu.id = 'hop';
  menu.setAttribute('aria-label', 'Kortet');
  menu.append(createElement('p', 'hop-titel', 'Vis på kortet'));
  addUnvisitedSwitch();
  menu.append(createElement('p', 'hop-titel', 'Hop til'));
  addNearMe();
  for (const [name, places, bounds] of DESTINATIONS) {
    const { choice } = createChoice(name, placeCount(places.length));
    choice.addEventListener('click', () => flyToBounds(bounds ?? boundsOf(places)));
  }
  popup = createPopupMenu(button, menu);
};
