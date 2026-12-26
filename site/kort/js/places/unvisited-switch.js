import { make } from '../../../assets/js/core/elements.js';
import { createButton } from '../core/parts.js';
import { formatPlaceCount } from '../core/words.js';
import { loadUnvisited, onUnvisitedChange, showUnvisited, unvisited } from './unvisited.js';

export const createUnvisitedSwitch = onChoose => {
  const choice = createButton('hop-valg hop-skift');
  const text = make('span');
  const note = make('small', null, 'Steder uden BMO-score');
  const track = make('i', 'skyder');
  track.setAttribute('aria-hidden', 'true');
  choice.setAttribute('role', 'switch');
  text.append(make('b', null, 'Flere bagerier'), note);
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
