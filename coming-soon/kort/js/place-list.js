import { punkter, stationer, steder } from './place-data.js';
import { clearPadding, fitPadding, hideUserMarker, map, showUserMarker } from './map.js';
import {
  deselectPlace,
  listButton,
  openSheet,
  replaceSheetContent,
  sheet,
  sheetContent,
  updateAddress,
  updateToolbarButtons,
} from './panel.js';
import {
  DISTRICTS,
  PLACES_BY_SCORE,
  areaOf,
  boundsOf,
  copenhagenNow,
  distanceInMeters,
  openingStatus,
  openingStatusText,
} from './places.js';
import { resetVote } from './vote-data.js';
import { actions, state } from './state.js';
import {
  SEARCH_ICON,
  createBunImage,
  createButton,
  createElement,
  createIcon,
  formatLongDistance,
  formatScore,
  narrowScreen,
  normalizeSearchText,
  query,
  reducedMotion,
} from './helpers.js';

const NEAR_ME = { label: 'Nær mig' };
const OPEN_NOW = {
  label: 'Åbent nu',
  test: place => !place.lukket && openingStatus(place)?.open !== false,
};
const OPEN_NOW_WORDS = ['abent', 'aben', 'aaben', 'aabent', 'abne', 'aabne'];
const AREAS = [...DISTRICTS, 'Resten af KBH', 'Aarhus', 'Resten af Danmark', 'Udlandet'];
const CHEESES = [
  ['Vesterhavsost', 'vesterhavsost'],
  ['Gammel knas', 'gammel knas'],
  ['Danbo', 'danbo'],
  ['Comté', 'comte'],
];
const FILTERS = [
  NEAR_ME,
  ...AREAS.map(area => ({ label: area, group: 'sted', test: place => areaOf(place) === area })),
  OPEN_NOW,
  { label: 'Score 5+', test: place => place.besog[0].bmo >= 5 },
  {
    label: 'Under 35 kr.',
    test: place => place.besog[0].pris != null && place.besog[0].pris < 35,
  },
  ...CHEESES.map(([label, cheese]) => ({
    label,
    group: 'ost',
    test: place =>
      place.besog.some(visit => normalizeSearchText(visit.ostetype || '').includes(cheese)),
  })),
];

const activeFilters = new Set();
let listElement = null,
  searchInput = null,
  resultCount = null,
  clearFiltersButton = null,
  rowList = null,
  rows = [],
  orderedRows = [],
  lastRandomPick = -1;

const updateRowSubtitles = showOpening => {
  const now = copenhagenNow();
  for (const row of rows) {
    const place = steder[row.index];
    row.subtitle.textContent = [
      place.by,
      place.lukket
        ? 'lukket'
        : showOpening
          ? openingStatusText(openingStatus(place, now), true)
          : '',
      state.userPosition ? formatLongDistance(row.distance) : '',
    ]
      .filter(Boolean)
      .join(', ');
  }
};

const resultCountText = (searching, count) => {
  if (!searching) return state.userPosition ? 'Nærmeste først' : 'Højeste BMO-score først';
  if (!count) return 'Ingen steder fundet';
  return `${count} ${count === 1 ? 'sted' : 'steder'}`;
};

const applyFilters = moveMap => {
  const allWords = normalizeSearchText(searchInput.value).split(/\s+/).filter(Boolean),
    wantsOpenNow = allWords.some(word => OPEN_NOW_WORDS.includes(word)),
    words = allWords.filter(
      word => !OPEN_NOW_WORDS.includes(word) && !(wantsOpenNow && word === 'nu'),
    );
  const filters = FILTERS.filter(filter => filter.test && activeFilters.has(filter));
  const visible = new Set();
  for (const row of rows) {
    const place = steder[row.index];
    row.item.hidden = !(
      words.every(word => row.searchText.includes(word)) &&
      filters.every(filter => filter.test(place)) &&
      !(wantsOpenNow && !OPEN_NOW.test(place)) &&
      !(state.userPosition && place.lukket)
    );
    if (!row.item.hidden) visible.add(row.index);
  }
  const count = visible.size;
  const searching = Boolean(allWords.length || filters.length);
  updateRowSubtitles(wantsOpenNow || activeFilters.has(OPEN_NOW));
  resultCount.textContent = resultCountText(searching, count);
  clearFiltersButton.hidden = !activeFilters.size;
  listButton.classList.toggle('filter', count < steder.length);
  map.getSource('steder')?.setData(
    count === steder.length
      ? punkter
      : {
          ...punkter,
          features: punkter.features.filter(feature => visible.has(feature.properties.i)),
        },
  );
  sheetContent.scrollTop = 0;
  if (!moveMap || !count) return;
  const sheetBox = sheet.getBoundingClientRect(),
    padding = {
      ...fitPadding(),
      left: narrowScreen.matches ? fitPadding().left : sheetBox.width + 48,
    };
  if (state.userPosition && !filters.length && !words.length)
    map.easeTo({
      center: [state.userPosition.lon, state.userPosition.lat],
      zoom: Math.max(map.getZoom(), 13.5),
      padding: {
        top: 0,
        bottom: 0,
        left: narrowScreen.matches ? 0 : sheetBox.width + 24,
        right: 0,
      },
      duration: reducedMotion.matches ? 0 : 900,
    });
  else {
    clearPadding();
    map.fitBounds(boundsOf([...visible].map(i => steder[i])), {
      padding,
      maxZoom: 15,
      duration: reducedMotion.matches ? 0 : 900,
    });
  }
};

const sortRows = () => {
  orderedRows = state.userPosition ? [...rows].sort((a, b) => a.distance - b.distance) : rows;
  rowList.append(...orderedRows.map(row => row.item));
  updateRowSubtitles(activeFilters.has(OPEN_NOW));
};

const toggleNearMe = button => {
  if (activeFilters.has(NEAR_ME)) {
    activeFilters.delete(NEAR_ME);
    state.userPosition = null;
    hideUserMarker();
    button.setAttribute('aria-pressed', 'false');
    sortRows();
    applyFilters(false);
    return;
  }
  button.classList.add('vent');
  navigator.geolocation.getCurrentPosition(
    position => {
      button.classList.remove('vent');
      state.userPosition = { lat: position.coords.latitude, lon: position.coords.longitude };
      for (const row of rows)
        row.distance = distanceInMeters(state.userPosition, steder[row.index]);
      activeFilters.add(NEAR_ME);
      button.setAttribute('aria-pressed', 'true');
      showUserMarker(state.userPosition);
      sortRows();
      applyFilters(true);
    },
    () => {
      button.classList.remove('vent');
      resultCount.textContent = 'Din placering kunne ikke findes';
    },
    { maximumAge: 300000, timeout: 12000 },
  );
};

const toggleFilter = (filter, button, buttons) => {
  if (filter === NEAR_ME) return toggleNearMe(button);
  if (activeFilters.has(filter)) activeFilters.delete(filter);
  else {
    for (const other of FILTERS)
      if (filter.group && other.group === filter.group) activeFilters.delete(other);
    activeFilters.add(filter);
  }
  buttons.forEach((chip, i) =>
    chip.setAttribute('aria-pressed', String(activeFilters.has(FILTERS[i]))),
  );
  applyFilters(true);
};

const createSearchBar = () => {
  const searchBar = createElement('div', 'soeg');
  new ResizeObserver(() => {
    if (searchBar.isConnected)
      sheetContent.style.setProperty('--kop', `${searchBar.offsetHeight}px`);
  }).observe(searchBar);
  const field = createElement('label', 'felt');
  searchInput = createElement('input');
  Object.assign(searchInput, {
    type: 'search',
    placeholder: 'Søg sted, bydel eller station',
    autocomplete: 'off',
    spellcheck: false,
    enterKeyHint: 'search',
  });
  searchInput.setAttribute('aria-label', 'Søg blandt stederne');
  field.append(createIcon(...SEARCH_ICON), searchInput);
  const chipButtons = FILTERS.map(filter => {
    const chip = createButton('chip', filter.label);
    chip.setAttribute('aria-pressed', 'false');
    if (filter === NEAR_ME && !navigator.geolocation) chip.hidden = true;
    chip.addEventListener('click', () => toggleFilter(filter, chip, chipButtons));
    return chip;
  });
  const placeChips = chipButtons.filter(
    (_, i) => FILTERS[i] === NEAR_ME || FILTERS[i].group === 'sted',
  );
  const chipRows = [
    ['Hvor', placeChips],
    ['Filtre', chipButtons.filter(chip => !placeChips.includes(chip))],
  ].map(([label, buttons]) => {
    const row = createElement('div', 'chips');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    row.append(...buttons);
    return row;
  });
  const statusLine = createElement('div', 'linje');
  resultCount = createElement('p', 'antal', 'Højeste BMO-score først');
  resultCount.setAttribute('aria-live', 'polite');
  clearFiltersButton = createButton('ryd', 'Ryd filtre');
  clearFiltersButton.hidden = true;
  clearFiltersButton.addEventListener('click', () => {
    if (activeFilters.has(NEAR_ME)) toggleFilter(NEAR_ME, chipButtons[0], chipButtons);
    activeFilters.clear();
    chipButtons.forEach(chip => chip.setAttribute('aria-pressed', 'false'));
    applyFilters(false);
  });
  statusLine.append(resultCount, clearFiltersButton);
  searchBar.append(field, ...chipRows, statusLine);
  return searchBar;
};

const createRow = index => {
  const place = steder[index];
  const item = createElement('li');
  const button = createButton(place.lukket ? 'rad lukket-rad' : 'rad');
  const name = createElement('span', 'nv');
  const subtitle = createElement('small', null, place.lukket ? `${place.by}, lukket` : place.by);
  name.append(createElement('b', null, place.navn), subtitle);
  const score = place.besog[0].bmo;
  button.append(
    createBunImage(place.bun, 44, 31),
    name,
    createElement('span', 'pt', score != null ? formatScore(score) : '?'),
  );
  button.addEventListener('click', e => actions.openPlace(index, true, e.detail === 0));
  item.append(button);
  rowList.append(item);
  const station = place.st ? stationer[place.st[0]].navn : '';
  const searchText = normalizeSearchText(
    [
      place.navn,
      place.by,
      station,
      place.lukket ? 'lukket' : '',
      ...place.besog.map(visit => visit.ostetype || ''),
    ].join(' '),
  );
  return { index, item, button, subtitle, distance: 0, searchText };
};

const buildList = () => {
  listElement = createElement('div', 'liste');
  const searchBar = createSearchBar();
  rowList = createElement('ul', 'alle');
  rows = PLACES_BY_SCORE.map(createRow);
  orderedRows = rows;
  searchInput.addEventListener('input', () => applyFilters(false));
  searchInput.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const firstVisible = orderedRows.find(row => !row.item.hidden);
    if (firstVisible) actions.openPlace(firstVisible.index, true, true);
  });
  listElement.append(searchBar, rowList);
};

export const showList = focusTarget => {
  if (!listElement) buildList();
  deselectPlace();
  state.view = 'liste';
  state.cameFromList = false;
  resetVote();
  replaceSheetContent(() => sheetContent.replaceChildren(listElement), { mode: 'liste' });
  sheetContent.scrollTop = state.listScrollTop;
  sheet.setAttribute('aria-label', 'Alle steder');
  updateToolbarButtons();
  updateAddress(-1);
  openSheet();
  const row = rows.find(candidate => candidate.index === focusTarget);
  if (row && !row.item.hidden) row.button.focus({ preventScroll: true });
  else if (focusTarget === 'soeg') searchInput.focus({ preventScroll: true });
};

export const setupRandomPick = () => {
  query('#held').addEventListener('click', e => {
    const visibleRows = rows.filter(row => !row.item.hidden).map(row => row.index);
    let pool = (visibleRows.length ? visibleRows : PLACES_BY_SCORE).filter(
      i => !steder[i].lukket && i !== lastRandomPick,
    );
    if (state.userPosition) {
      const nearby = pool.filter(i => distanceInMeters(state.userPosition, steder[i]) < 3000);
      if (nearby.length) pool = nearby;
    }
    const wellRated = pool.filter(i => steder[i].besog[0].bmo >= 4.5);
    if (wellRated.length) pool = wellRated;
    if (!pool.length) return;
    lastRandomPick = pool[Math.floor(Math.random() * pool.length)];
    if (!reducedMotion.matches)
      e.currentTarget.querySelector('svg').animate(
        {
          transform: [
            'rotate(0deg) scale(1)',
            'rotate(200deg) scale(1.25)',
            'rotate(360deg) scale(1)',
          ],
        },
        { duration: 650, easing: 'cubic-bezier(.3,1.3,.5,1)' },
      );
    actions.openPlace(lastRandomPick, 'fly');
  });
};
