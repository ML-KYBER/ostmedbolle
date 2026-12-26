import { loadUnvisited, onUnvisitedChange, showUnvisited, unvisited } from './unvisited.js';
import { createButton, createElement, formatPlaceCount } from '../core/helpers.js';

export const createUnvisitedSwitch = onChoose => {
  const choice = createButton('hop-valg hop-skift');
  const text = createElement('span');
  const note = createElement('small', null, 'Steder uden BMO-score');
  const track = createElement('i', 'skyder');
  track.setAttribute('aria-hidden', 'true');
  choice.setAttribute('role', 'switch');
  text.append(createElement('b', null, 'Flere bagerier'), note);
  choice.append(text, track);
  const update = () => {
    choice.setAttribute('aria-checked', String(unvisited.on));
    if (unvisited.places.length)
      note.textContent = `${formatPlaceCount(unvisited.places.length)} uden BMO-score`;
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
