import { highlightPlace, map } from './map.js';
import { resetVote } from './vote-data.js';
import { PLACE_SLUGS } from './places.js';
import { actions, state } from './state.js';
import {
  BACK_ICON,
  createButton,
  createIcon,
  finePointer,
  isEmbedded,
  narrowScreen,
  query,
  reducedMotion,
} from './helpers.js';

export const sheet = query('#sted');
export const sheetContent = query('#sted .indhold');
export const listButton = query('#liste');
const voteButton = query('#stemk');
const quizButton = query('#quizk');

export const updateToolbarButtons = () => {
  listButton.setAttribute('aria-expanded', String(state.view === 'liste'));
  voteButton.setAttribute(
    'aria-expanded',
    String(state.view === 'stem' || state.view === 'kandidat'),
  );
  quizButton.setAttribute('aria-expanded', String(state.view === 'quiz'));
};

export const openSheet = () => {
  sheet.hidden = false;
  requestAnimationFrame(() => sheet.classList.add('ind'));
};

const animateSheetHeight = (from, to) =>
  sheet.animate(
    { height: [`${from}px`, `${to}px`] },
    { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1)' },
  );

export const replaceSheetContent = render => {
  const before = narrowScreen.matches ? sheet.offsetHeight : 0;
  render();
  sheetContent.scrollTop = 0;
  if (!narrowScreen.matches || reducedMotion.matches) return;
  const after = sheet.offsetHeight;
  if (Math.abs(before - after) > 1) animateSheetHeight(before, after);
};

export const setFullCard = full => {
  if (
    !narrowScreen.matches ||
    state.view !== 'sted' ||
    sheet.classList.contains('kort-ind') !== full
  )
    return;
  const before = sheet.offsetHeight;
  sheet.classList.toggle('kort-ind', !full);
  sheetContent.scrollTop = 0;
  const after = sheet.offsetHeight;
  if (!reducedMotion.matches && Math.abs(before - after) > 1) animateSheetHeight(before, after);
};

export const setAddress = url => {
  if (!isEmbedded) history.replaceState(history.state, '', url);
};

export const updateAddress = index =>
  setAddress(index >= 0 ? `#${PLACE_SLUGS[index]}` : location.pathname + location.search);

export const deselectPlace = () => {
  if (state.activePlace < 0) return;
  state.activePlace = -1;
  highlightPlace(-1);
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
    duration: reducedMotion.matches ? 0 : mode === 'fly' ? 1800 : 700,
  });
};

export const closePanel = () => {
  if (!state.view) return;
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
  else setTimeout(hideSheet, narrowScreen.matches ? 560 : 320);
  map.easeTo({
    padding: { top: 0, bottom: 0, left: 0, right: 0 },
    duration: reducedMotion.matches ? 0 : 400,
  });
};

export const createBackButton = (text, onClick) => {
  const button = createButton('tilbage');
  button.append(createIcon(BACK_ICON), text);
  button.addEventListener('click', onClick);
  return button;
};

export const setupToolbar = () => {
  listButton.addEventListener('click', () =>
    state.view === 'liste' ? closePanel() : actions.showList(finePointer.matches ? 'soeg' : null),
  );
  voteButton.addEventListener('click', e =>
    state.view === 'stem' ? closePanel() : actions.openVote(e.detail === 0),
  );
  quizButton.addEventListener('click', e =>
    state.view === 'quiz' ? closePanel() : actions.startQuiz(e.detail === 0),
  );
};

export const setupPanelClosing = () => {
  let keyboardUse = false;
  query('#sted .x').addEventListener('click', closePanel);
  addEventListener('pointerdown', () => (keyboardUse = false), true);
  addEventListener('keydown', e => {
    if (e.key === 'Tab') keyboardUse = true;
    if (e.key !== 'Escape' || !state.view) return;
    const hadFocus = sheet.contains(document.activeElement);
    closePanel();
    if (!hadFocus) return;
    if (keyboardUse) listButton.focus({ preventScroll: true });
    else document.activeElement.blur();
  });
};
