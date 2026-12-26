import { highlightPlace, map } from '../map/map.js';
import { fetchVoteData, loadCandidates, resetVote, vote } from '../community/vote-data.js';
import { PLACE_SLUGS, activePlace } from '../places/places.js';
import { selectUnvisited } from '../places/unvisited.js';
import { actions, state } from './state.js';
import { finePointer, hasMap, isEmbedded, narrowScreen, query, reducedMotion } from './page.js';
import { BACK_ICON, createButton, createIcon } from './parts.js';

export const sheet = query('#sted');
export const sheetContent = query('#sted .indhold');
export const listButton = query('#liste');
const quizButton = query('#quizk');
const moreButtons = [query('#merek'), query('#merek-mobil')];

const overlayViews = ['gaet', 'smag', 'spoerg'];
let lastView = '';
let opener = null;
let keyboardUse = false;

export const keyboardUsed = () => keyboardUse;

export const returnFocus = from => {
  if (!overlayViews.includes(from)) return false;
  if (!keyboardUse) {
    opener = null;
    document.activeElement?.blur();
    return true;
  }
  const visible = element => element?.isConnected && element.getClientRects().length > 0;
  const dock = moreButtons.find(visible) ?? moreButtons[0];
  const target = visible(opener) ? opener : dock;
  opener = null;
  target.focus({ preventScroll: true });
  return true;
};

export const updateToolbarButtons = () => {
  if (state.view !== lastView) {
    if (
      overlayViews.includes(state.view) &&
      !overlayViews.includes(lastView) &&
      lastView !== 'sted'
    ) {
      const active = document.activeElement;
      opener = active && active !== document.body ? active : null;
    }
    lastView = state.view;
  }
  listButton.setAttribute('aria-expanded', String(state.view === 'liste'));
  quizButton.setAttribute('aria-expanded', String(state.view === 'quiz'));
  for (const button of moreButtons)
    button.setAttribute('aria-expanded', String(state.view === 'mere'));
  actions.routeViewChanged?.();
};

export const sheetLeaveMs = () => (narrowScreen.matches ? 560 : 320);

export const openSheet = () => {
  sheet.hidden = false;
  requestAnimationFrame(() => sheet.classList.add('ind'));
};

let resizing = null;
let shownCard = '';
let holdingPlaceholder = false;

const sheetSize = () => [sheet.offsetWidth, sheet.offsetHeight];

const sheetIsShown = () => sheet.classList.contains('ind') && !reducedMotion.matches;

const animateSheetSize = ([fromWidth, fromHeight]) => {
  const [width, height] = sheetSize();
  if (sheetContent.scrollHeight > sheetContent.clientHeight + 1) sheet.classList.remove('skifter');
  const keyframes = {};
  if (Math.abs(fromWidth - width) > 1) keyframes.width = [`${fromWidth}px`, `${width}px`];
  if (Math.abs(fromHeight - height) > 1) keyframes.height = [`${fromHeight}px`, `${height}px`];
  if (!Object.keys(keyframes).length) return sheet.classList.remove('skifter');
  const animation = sheet.animate(keyframes, {
    duration: 380,
    easing: 'cubic-bezier(.2,.9,.3,1)',
  });
  resizing = animation;
  animation.onfinish = () => {
    if (resizing !== animation) return;
    resizing = null;
    sheet.classList.remove('skifter');
  };
};

export const resizeSheetAround = change => {
  const animate = sheetIsShown();
  const before = sheetSize();
  resizing?.cancel();
  resizing = null;
  sheet.classList.toggle('skifter', animate);
  change(before);
  if (animate) queueMicrotask(() => animateSheetSize(before));
};

export const replaceSheetContent = (render, { mode = '', placeholder = false } = {}) => {
  const card = `${state.view} ${state.activePlace} ${state.unvisited?.slug} ${vote.activeSlug}`;
  const animate = sheetIsShown();
  const fade = animate && (card !== shownCard || holdingPlaceholder);
  shownCard = card;
  holdingPlaceholder = animate && placeholder;
  resizeSheetAround(([, height]) => {
    sheet.style.height = holdingPlaceholder ? `${height}px` : '';
    sheet.classList.toggle('som-liste', mode === 'liste');
    sheet.classList.toggle('kort-ind', mode === 'kort');
    render();
    sheetContent.scrollTop = 0;
  });
  if (fade)
    sheetContent.animate(
      { opacity: [0, 1], transform: ['translateY(0.6rem)', 'none'] },
      { duration: 280, delay: 40, easing: 'ease-out', fill: 'backwards' },
    );
};

export const setFullCard = full => {
  if (
    !narrowScreen.matches ||
    state.view !== 'sted' ||
    sheet.classList.contains('kort-ind') !== full
  )
    return;
  resizeSheetAround(() => {
    sheet.classList.toggle('kort-ind', !full);
    sheetContent.scrollTop = 0;
  });
};

export const setAddress = url => {
  if (!isEmbedded) history.replaceState(history.state, '', url);
};

export const updateAddress = index =>
  setAddress(index >= 0 ? `#${PLACE_SLUGS[index]}` : location.pathname + location.search);

export const deselectPlace = () => {
  if (state.activePlace < 0 && !state.unvisited) return;
  selectUnvisited(null);
  state.activePlace = -1;
  highlightPlace(-1);
};

const travelMs = mode => {
  if (reducedMotion.matches) return 0;
  return mode === 'fly' ? 1800 : 700;
};

export const flyToPlace = (place, mode) => {
  const sheetBox = sheet.getBoundingClientRect();
  const top = narrowScreen.matches ? query('.top').getBoundingClientRect().bottom + 8 : 0;
  const bottom = narrowScreen.matches
    ? Math.min(
        parseFloat(getComputedStyle(sheet).bottom) + sheet.offsetHeight + 8,
        innerHeight - top - 80,
      )
    : 0;
  map[mode === 'fly' ? 'flyTo' : 'easeTo']({
    center: [place.lon, place.lat],
    zoom: Math.max(map.getZoom(), 14.5),
    padding: { top, bottom, left: narrowScreen.matches ? 0 : sheetBox.width + 24, right: 0 },
    duration: travelMs(mode),
  });
};

const backToList = () => {
  const from = state.view;
  const byKeyboard = keyboardUse && sheet.contains(document.activeElement);
  if (from === 'liste') return;
  actions.showList(byKeyboard ? activePlace() : null);
  if (returnFocus(from) || !byKeyboard || sheet.contains(document.activeElement)) return;
  listButton.focus({ preventScroll: true });
};

export const closePanel = () => {
  if (!state.view) return;
  if (!hasMap()) return backToList();
  const from = state.view;
  if (state.view === 'liste') state.listScrollTop = sheetContent.scrollTop;
  state.view = '';
  state.cameFromList = false;
  resetVote();
  deselectPlace();
  updateToolbarButtons();
  updateAddress(-1);
  sheet.classList.remove('ind');
  const hideSheet = () => {
    if (!state.view) sheet.hidden = true;
  };
  if (reducedMotion.matches) hideSheet();
  else setTimeout(hideSheet, sheetLeaveMs());
  map.easeTo({
    padding: { top: 0, bottom: 0, left: 0, right: 0 },
    duration: reducedMotion.matches ? 0 : 400,
  });
  returnFocus(from);
};

export const createBackButton = (text, onClick) => {
  const button = createButton('tilbage');
  button.append(createIcon(BACK_ICON), text);
  button.addEventListener('click', onClick);
  return button;
};

export const createReturnButton = from =>
  from === 'mere'
    ? createBackButton('Udforsk', e => actions.openMore(e.detail === 0))
    : createBackButton('Liste', () => actions.showList(null));

export const setupToolbar = () => {
  listButton.addEventListener('click', () =>
    state.view === 'liste' && hasMap()
      ? closePanel()
      : actions.showList(finePointer.matches ? 'soeg' : null),
  );
  quizButton.addEventListener('click', e =>
    state.view === 'quiz' ? closePanel() : actions.startQuiz(e.detail === 0),
  );
  for (const button of moreButtons)
    button.addEventListener('click', e =>
      state.view === 'mere' ? closePanel() : actions.openMore(e.detail === 0),
    );
};

export const prefetchVote = () => {
  loadCandidates().catch(() => {});
  fetchVoteData();
};

export const setupPanelClosing = () => {
  query('#sted .x').addEventListener('click', closePanel);
  addEventListener('pointerdown', () => (keyboardUse = false), true);
  addEventListener('keydown', e => {
    if (e.key === 'Tab' || (e.key === 'Enter' && !e.target.matches?.('input,textarea')))
      keyboardUse = true;
    if (e.key !== 'Escape' || !state.view) return;
    const hadFocus = sheet.contains(document.activeElement);
    closePanel();
    if (!keyboardUse) document.activeElement.blur();
    else if (hadFocus && hasMap()) listButton.focus({ preventScroll: true });
  });
};
