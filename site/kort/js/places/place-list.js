import { punkter, steder } from './place-data.js';
import { clearPadding, fitPadding, hideUserMarker, map, showUserMarker } from '../map/map.js';
import {
  deselectPlace,
  listButton,
  openSheet,
  replaceSheetContent,
  sheet,
  sheetContent,
  updateAddress,
  updateToolbarButtons,
} from '../core/panel.js';
import {
  PLACES_BY_SCORE,
  boundsOf,
  copenhagenNow,
  distanceInMeters,
  locationOf,
  openingStatus,
  openingStatusText,
  showPlace,
} from './places.js';
import {
  communityScoreOf,
  listUnvisited,
  loadUnvisited,
  onUnvisitedChange,
  unvisited,
} from './unvisited.js';
import { FILTERS, IN_SUN, NEAR_ME, OPEN_NOW, OPEN_NOW_WORDS } from './list-filters.js';
import { createRow } from './list-rows.js';
import { resetVote } from '../community/vote-data.js';
import { prepareSunLines } from '../sun/sun-line.js';
import { describeDoorSun } from '../sun/sun-text.js';
import { onSunClock, shownTime, sunClock } from '../sun/sun-clock.js';
import { sunnySlugs } from '../sun/door-sun.js';
import { sunAt } from '../sun/sun.js';
import { actions, state } from '../core/state.js';
import {
  SEARCH_ICON,
  createButton,
  createElement,
  createIcon,
  formatLongDistance,
  formatScore,
  narrowScreen,
  normalizeSearchText,
  query,
  reducedMotion,
} from '../core/helpers.js';

const activeFilters = new Set();
let listElement = null,
  searchInput = null,
  resultCount = null,
  clearFiltersButton = null,
  rowList = null,
  rows = [],
  unvisitedRows = [],
  unvisitedGroup = null,
  orderedRows = [],
  chipButtons = [],
  lastRandomPick = -1;

const updateRowSubtitles = showOpening => {
  const now = copenhagenNow(),
    showSun = activeFilters.has(IN_SUN);
  for (const row of [...rows, ...unvisitedRows]) {
    const { place } = row;
    row.subtitle.textContent = [
      locationOf(place),
      place.lukket
        ? 'lukket'
        : showOpening
          ? openingStatusText(openingStatus(place, now), true)
          : '',
      showSun && IN_SUN.sunny.has(place.slug) ? describeDoorSun(place.slug).short : '',
      state.userPosition ? formatLongDistance(row.distance) : '',
    ]
      .filter(Boolean)
      .join(', ');
  }
};

const resultCountText = (searching, count) => {
  if (!searching) return state.userPosition ? 'Nærmeste først' : 'Højeste BMO-score først';
  if (!count && activeFilters.has(IN_SUN) && sunAt(shownTime()).altitude < 0)
    return 'Solen er gået ned';
  if (!count) return 'Ingen steder fundet';
  return `${count} ${count === 1 ? 'sted' : 'steder'}`;
};

const addUnvisitedRows = async () => {
  const places = await loadUnvisited();
  if (unvisitedRows.length || !places.length) return;
  unvisitedRows = places.map(createRow);
  measureDistances();
  sortRows();
  applyFilters(false, true);
  updateCommunityScores();
};

const updateCommunityScores = () => {
  for (const { place, score } of unvisitedRows) {
    const value = communityScoreOf(place);
    score.hidden = value == null;
    if (value != null) score.lastChild.textContent = formatScore(value);
  }
};

const filterUnvisited = (matches, filters, words) => {
  const isWanted = unvisited.on || words.length > 0;
  if (isWanted && !unvisitedRows.length) addUnvisitedRows().catch(() => {});
  const found = [];
  for (const row of unvisitedRows) {
    row.item.hidden = !(isWanted && matches(row));
    if (!row.item.hidden) found.push(row.place);
  }
  unvisitedGroup.hidden = !found.length || Boolean(state.userPosition);
  listUnvisited(isWanted && (filters.length || words.length) ? found : null, words.length > 0);
  return found;
};

const applyFilters = (moveMap, keepScroll = false) => {
  const allWords = normalizeSearchText(searchInput.value).split(/\s+/).filter(Boolean),
    wantsOpenNow = allWords.some(word => OPEN_NOW_WORDS.includes(word)),
    words = allWords.filter(
      word => !OPEN_NOW_WORDS.includes(word) && !(wantsOpenNow && word === 'nu'),
    );
  const filters = FILTERS.filter(filter => filter.test && activeFilters.has(filter));
  if (activeFilters.has(IN_SUN)) IN_SUN.sunny = sunnySlugs(shownTime());
  const matches = ({ place, searchText }) =>
    words.every(word => searchText.includes(word)) &&
    filters.every(filter => filter.test(place)) &&
    !(wantsOpenNow && !OPEN_NOW.test(place)) &&
    !(state.userPosition && place.lukket);
  const visible = new Set();
  rows.forEach((row, i) => {
    row.item.hidden = !matches(row);
    if (!row.item.hidden) visible.add(PLACES_BY_SCORE[i]);
  });
  const foundUnvisited = filterUnvisited(matches, filters, words),
    count = visible.size + foundUnvisited.length;
  const searching = Boolean(allWords.length || filters.length);
  updateRowSubtitles(wantsOpenNow || activeFilters.has(OPEN_NOW));
  resultCount.textContent = resultCountText(searching, count);
  clearFiltersButton.hidden = !activeFilters.size;
  listButton.classList.toggle('filter', visible.size < steder.length);
  map.getSource('steder')?.setData(
    visible.size === steder.length
      ? punkter
      : {
          ...punkter,
          features: punkter.features.filter(feature => visible.has(feature.properties.i)),
        },
  );
  if (!keepScroll) sheetContent.scrollTop = 0;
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
    map.fitBounds(boundsOf([...[...visible].map(i => steder[i]), ...foundUnvisited]), {
      padding,
      maxZoom: 15,
      duration: reducedMotion.matches ? 0 : 900,
    });
  }
};

const measureDistances = () => {
  if (!state.userPosition) return;
  for (const row of [...rows, ...unvisitedRows])
    row.distance = distanceInMeters(state.userPosition, row.place);
};

const sortRows = () => {
  const isNearMe = Boolean(state.userPosition);
  orderedRows = [...rows, ...unvisitedRows];
  if (isNearMe) orderedRows.sort((a, b) => a.distance - b.distance);
  rowList.append(...(isNearMe ? orderedRows : rows).map(row => row.item));
  if (!isNearMe) unvisitedGroup.lastChild.append(...unvisitedRows.map(row => row.item));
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
      measureDistances();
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

const updateChips = () =>
  chipButtons.forEach((chip, i) =>
    chip.setAttribute('aria-pressed', String(activeFilters.has(FILTERS[i]))),
  );

const toggleFilter = async (filter, button) => {
  if (filter === NEAR_ME) return toggleNearMe(button);
  if (filter === IN_SUN) await prepareSunLines();
  if (activeFilters.has(filter)) activeFilters.delete(filter);
  else {
    for (const other of FILTERS)
      if (filter.group && other.group === filter.group) activeFilters.delete(other);
    activeFilters.add(filter);
  }
  updateChips();
  applyFilters(true);
};

const followSun = () => {
  if (!activeFilters.has(IN_SUN)) return;
  if (!sunClock.on) {
    activeFilters.delete(IN_SUN);
    updateChips();
  } else {
    const next = sunnySlugs(shownTime()),
      { sunny } = IN_SUN;
    if (next.size === sunny.size && [...next].every(slug => sunny.has(slug))) return;
  }
  applyFilters(false, true);
};

onSunClock(followSun);

onUnvisitedChange(() => {
  if (!listElement) return;
  applyFilters(false, true);
  updateCommunityScores();
});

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
  chipButtons = FILTERS.map(filter => {
    const chip = createButton('chip', filter.label);
    chip.setAttribute('aria-pressed', 'false');
    if (filter === NEAR_ME && !navigator.geolocation) chip.hidden = true;
    chip.addEventListener('click', () => toggleFilter(filter, chip));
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
    if (activeFilters.has(NEAR_ME)) toggleNearMe(chipButtons[0]);
    activeFilters.clear();
    updateChips();
    applyFilters(false);
  });
  statusLine.append(resultCount, clearFiltersButton);
  searchBar.append(field, ...chipRows, statusLine);
  return searchBar;
};

const buildList = () => {
  listElement = createElement('div', 'liste');
  const searchBar = createSearchBar();
  rowList = createElement('ul', 'alle');
  unvisitedGroup = createElement('section', 'flere-gruppe');
  unvisitedGroup.append(
    createElement('h3', null, 'Ikke besøgt af BMO'),
    createElement('ul', 'alle'),
  );
  unvisitedGroup.hidden = true;
  rows = PLACES_BY_SCORE.map(i => createRow(steder[i]));
  orderedRows = rows;
  rowList.append(...rows.map(row => row.item));
  searchInput.addEventListener('input', () => applyFilters(false));
  searchInput.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const firstVisible = orderedRows.find(row => !row.item.hidden);
    if (firstVisible) showPlace(firstVisible.place, true, true);
  });
  listElement.append(searchBar, rowList, unvisitedGroup);
  actions.listBuilt?.(listElement);
  if (unvisited.on) addUnvisitedRows().catch(() => {});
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
  const row = orderedRows.find(
    ({ place }) => place === focusTarget || place === steder[focusTarget],
  );
  if (row && !row.item.hidden) row.button.focus({ preventScroll: true });
  else if (focusTarget === 'soeg') searchInput.focus({ preventScroll: true });
};

export const showSunny = () => {
  if (!listElement) buildList();
  activeFilters.clear();
  activeFilters.add(IN_SUN);
  updateChips();
  showList(null);
  applyFilters(false);
};

export const setupRandomPick = () => {
  query('#held').addEventListener('click', e => {
    const visibleRows = PLACES_BY_SCORE.filter((_, i) => rows[i] && !rows[i].item.hidden);
    let pool = (visibleRows.length ? visibleRows : PLACES_BY_SCORE).filter(
      i => !steder[i].lukket && i !== lastRandomPick,
    );
    if (state.userPosition) {
      const nearby = pool.filter(i => distanceInMeters(state.userPosition, steder[i]) < 3000);
      if (nearby.length) pool = nearby;
    }
    if (sunClock.on) {
      const lit = sunnySlugs(shownTime()),
        inSun = pool.filter(i => lit.has(steder[i].slug));
      if (inSun.length) pool = inSun;
    }
    const wellRated = pool.filter(i => steder[i].besog[0].bmo >= 4.5);
    if (wellRated.length > 2) pool = wellRated;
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
