import { make } from '../../../assets/js/core/elements.js';
import { createButton } from '../core/parts.js';
import { normalizeSearchText } from '../core/words.js';
import { keyboardUsed } from '../core/panel.js';

const INPUT_ATTRIBUTES = {
  'aria-label': 'Gæt en bolle',
  role: 'combobox',
  'aria-autocomplete': 'list',
  'aria-controls': 'gaet-forslag',
  'aria-expanded': 'false',
};

const createInput = () => {
  const input = make('input', 'gaet-input');
  Object.assign(input, {
    type: 'text',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: false,
    enterKeyHint: 'go',
    placeholder: 'Skriv navnet på en bolle',
  });
  for (const [name, value] of Object.entries(INPUT_ATTRIBUTES)) input.setAttribute(name, value);
  return input;
};

const createList = () => {
  const list = make('ul', 'gaet-forslag');
  list.id = 'gaet-forslag';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Forslag');
  list.hidden = true;
  return list;
};

const createOption = (place, i, isActive, onPick) => {
  const option = make('li', 'gaet-valg');
  option.id = `gaet-valg-${i}`;
  option.setAttribute('role', 'option');
  option.setAttribute('aria-selected', String(isActive));
  option.append(make('b', null, place.navn), make('small', null, place.by));
  option.addEventListener('mousedown', e => e.preventDefault());
  option.addEventListener('click', () => onPick(place, false));
  return option;
};

export const createGuessForm = ({ suggestionsFor, isPressing, onPick }) => {
  const element = make('form', 'gaet-form');
  const row = make('div', 'gaet-input-raekke');
  const input = createInput();
  const list = createList();
  const none = make('p', 'gaet-ingen', 'Ingen bolle med det navn');
  const submit = createButton('ig gaet-send', 'Gæt');
  submit.type = 'submit';
  submit.disabled = true;
  none.hidden = true;
  let matches = [];
  let active = -1;
  let enterPressed = false;

  const paint = () => {
    list.replaceChildren(
      ...matches.map((place, i) => createOption(place, i, i === active, onPick)),
    );
    list.hidden = !matches.length;
    none.hidden = matches.length || !input.value.trim();
    submit.disabled = !matches.length;
    input.setAttribute('aria-expanded', String(matches.length > 0));
    if (active >= 0) input.setAttribute('aria-activedescendant', `gaet-valg-${active}`);
    else input.removeAttribute('aria-activedescendant');
    list.children[active]?.scrollIntoView({ block: 'nearest' });
  };

  const closeSuggestions = () => {
    if (list.hidden) return false;
    active = -1;
    list.replaceChildren();
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    return true;
  };

  input.addEventListener('input', () => {
    const text = normalizeSearchText(input.value.trim());
    active = -1;
    matches = text ? suggestionsFor(text) : [];
    paint();
  });
  input.addEventListener('blur', () => {
    if (!isPressing()) closeSuggestions();
  });
  input.addEventListener('keydown', e => {
    enterPressed = e.key === 'Enter';
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (!matches.length) return;
    e.preventDefault();
    if (!list.hidden)
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
    paint();
  });
  element.addEventListener('submit', e => {
    e.preventDefault();
    const place = matches[Math.max(active, 0)];
    if (place) onPick(place, enterPressed || keyboardUsed());
    enterPressed = false;
  });
  row.append(input, submit);
  element.append(row, list, none);
  return { element, input, closeSuggestions };
};
