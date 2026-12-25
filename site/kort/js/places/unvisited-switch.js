import { loadUnvisited, onUnvisitedChange, showUnvisited, unvisited } from './unvisited.js';
import { createButton, createElement } from '../core/helpers.js';

export const placeCount = count => `${count} ${count === 1 ? 'sted' : 'steder'}`;

export const createUnvisitedSwitch = onChoose => {
  const choice = createButton('hop-valg hop-skift'),
    text = createElement('span'),
    note = createElement('small', null, 'Steder uden BMO-score'),
    track = createElement('i', 'skyder');
  track.setAttribute('aria-hidden', 'true');
  choice.setAttribute('role', 'switch');
  text.append(createElement('b', null, 'Flere bagerier'), note);
  choice.append(text, track);
  const update = () => {
    choice.setAttribute('aria-checked', String(unvisited.on));
    if (unvisited.places.length)
      note.textContent = `${placeCount(unvisited.places.length)} uden BMO-score`;
  };
  choice.addEventListener('click', e => {
    const isOn = !unvisited.on;
    choice.setAttribute('aria-checked', String(isOn));
    onChoose?.(e);
    showUnvisited(isOn).catch(() => {
      unvisited.on = false;
      note.textContent = 'Kunne ikke hentes. Prøv igen';
      choice.setAttribute('aria-checked', 'false');
    });
  });
  onUnvisitedChange(update);
  update();
  return { choice, prepare: () => loadUnvisited().then(update, () => {}) };
};
