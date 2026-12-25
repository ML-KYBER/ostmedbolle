import { createElement } from '../dom.js';
import { ABROAD, REST_OF_DENMARK } from '../market.js';

const DISTRICT_CHIPS = 8;

const chipSectors = sectors => {
  const districts = sectors.filter(sector => sector.region === 'kbh').slice(0, DISTRICT_CHIPS);
  const specials = [REST_OF_DENMARK, ABROAD]
    .map(name => sectors.find(sector => sector.by === name))
    .filter(Boolean);
  return [...districts, ...specials];
};

export const createSearch = () => {
  const search = createElement('input', 'soeg');
  Object.assign(search, { type: 'search', placeholder: 'Søg sted, symbol, bydel' });
  search.setAttribute('aria-label', 'Søg i børsen');
  search.autocomplete = 'off';
  return search;
};

export const createChips = (sectors, onPick) => {
  const group = createElement('div', 'chips');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Vælg sektor');
  const chips = new Map();
  const add = (key, label, count) => {
    const chip = createElement('button', 'chip', label);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', 'false');
    if (count != null) chip.append(' ', createElement('small', null, String(count)));
    chip.addEventListener('click', () => onPick(key));
    chips.set(key, chip);
    group.append(chip);
  };
  add(null, 'Alle', null);
  for (const sector of chipSectors(sectors)) add(sector.by, sector.by, sector.count);
  return { group, chips };
};

export const noteText = minimum =>
  `– betyder færre end ${minimum} bedømmelser fra folket. »nyt« betyder, at der ikke er en tidligere score at sammenligne med.`;
