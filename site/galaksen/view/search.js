import { make } from '../../assets/js/core/elements.js';
import { searchPlanets } from '../planets.js';
import { isCompact, parts } from './parts.js';

const { topbar, searchForm, searchField, searchButton, suggestions } = parts;

const isOpen = () => topbar.dataset.sog === 'aaben';

const createSuggestion = planet => {
  const item = document.createElement('li');
  const button = make('button', '', planet.name);
  button.type = 'button';
  button.dataset.slug = planet.slug;
  button.append(make('span', '', planet.district));
  item.append(button);
  return item;
};

const moveInSuggestions = event => {
  const buttons = [...suggestions.querySelectorAll('button')];
  const at = buttons.indexOf(document.activeElement);
  const next = { ArrowDown: at + 1, ArrowUp: at - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  if (next < 0) searchField.focus();
  else buttons[Math.min(next, buttons.length - 1)].focus();
};

export const setupSearch = ({ planets, measure, wake, choose }) => {
  let opener = null;

  const open = () => {
    topbar.dataset.sog = 'aaben';
    searchButton.setAttribute('aria-expanded', 'true');
    measure();
    searchField.focus();
  };

  const close = () => {
    topbar.dataset.sog = '';
    searchButton.setAttribute('aria-expanded', 'false');
    suggestions.hidden = true;
    searchField.value = '';
    searchField.blur();
    measure();
    wake();
  };

  const suggest = () => {
    const matches = searchPlanets(planets, searchField.value);
    suggestions.replaceChildren(...matches.map(createSuggestion));
    suggestions.hidden = matches.length === 0;
    measure();
  };

  const pick = planet => {
    choose(planet);
    if (isCompact()) {
      opener = searchButton;
      close();
    } else {
      opener = searchField;
      searchField.value = planet.name;
      suggestions.hidden = true;
    }
    parts.card.focus({ preventScroll: true });
  };

  searchField.addEventListener('input', suggest);
  searchField.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') suggestions.querySelector('button')?.focus();
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (isOpen()) return close();
    suggestions.hidden = true;
    searchField.value = '';
    measure();
  });
  searchButton.addEventListener('pointerdown', event => event.preventDefault());
  searchButton.addEventListener('click', () => (isOpen() ? close() : open()));
  searchForm.addEventListener('focusout', event => {
    if (isOpen() && !searchField.value && !searchForm.contains(event.relatedTarget)) close();
  });
  searchForm.addEventListener('submit', event => {
    event.preventDefault();
    const [first] = searchPlanets(planets, searchField.value);
    if (first) pick(first);
  });
  suggestions.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) pick(planets.find(planet => planet.slug === button.dataset.slug));
  });
  suggestions.addEventListener('keydown', moveInSuggestions);

  const closeFromOutside = () => {
    if (isOpen()) return close();
    suggestions.hidden = true;
    measure();
  };

  const clear = () => {
    searchField.value = '';
    suggestions.hidden = true;
  };

  const takeOpener = () => {
    const taken = opener;
    opener = null;
    return taken;
  };

  return { closeFromOutside, clear, takeOpener };
};
