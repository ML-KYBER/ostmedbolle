import { make } from '../../../assets/js/core/elements.js';
import {
  DISTRICTS,
  REST_OF_COPENHAGEN,
  areaOf,
  distanceInMeters,
} from '../../../assets/js/places/geography.js';
import { openingStatus } from '../../../assets/js/places/opening-hours.js';
import { storage } from '../../../assets/js/core/storage.js';
import { capitalise } from '../../../assets/js/core/text.js';
import { steder } from '../../../assets/js/places/place-data.js';
import { formatPlaceCount } from '../core/words.js';
import { createButton } from '../core/parts.js';
import { finePointer } from '../core/page.js';
import { hideUserMarker, showUserMarker } from '../map/map.js';
import {
  createReturnButton,
  deselectPlace,
  keyboardUsed,
  openSheet,
  replaceSheetContent,
  resizeSheetAround,
  setAddress,
  sheet,
  sheetContent,
  updateToolbarButtons,
} from '../core/panel.js';
import { resetVote } from '../community/vote-data.js';
import { actions, state } from '../core/state.js';
import {
  EXAMPLES,
  addToHistory,
  createAsker,
  questionFromHash,
  questionToHash,
} from './ask-logic.js';
import { frameResults, restorePins, showPins, whenLeft } from './ask-map.js';
import { createResultRow } from './ask-results.js';

const STORAGE_KEY = 'bmo-spoerg';
const TITLE = 'Spørg bollen';
const MAX_QUESTION = 200;
const COPENHAGEN_AREAS = [REST_OF_COPENHAGEN, ...DISTRICTS];

const asker = createAsker(steder);

let ownPosition = null;
let ownMarker = false;
let history = [];
let parts = null;

const currentPosition = () => state.userPosition ?? ownPosition;

const contextFor = position => ({
  openState: place => openingStatus(place)?.open ?? null,
  distance: position ? place => distanceInMeters(position, place) : null,
  inCopenhagen: place => COPENHAGEN_AREAS.includes(areaOf(place)),
  random: Math.random,
});

const findPosition = () => {
  parts.locate.classList.add('vent');
  navigator.geolocation.getCurrentPosition(
    position => {
      parts.locate.classList.remove('vent');
      ownPosition = { lat: position.coords.latitude, lon: position.coords.longitude };
      if (!state.userPosition && !ownMarker) {
        ownMarker = true;
        whenLeft(() => {
          ownMarker = false;
          ownPosition = null;
          if (!state.userPosition) hideUserMarker();
        });
      }
      showUserMarker(ownPosition);
      ask(parts.input.value, { keepHash: true });
    },
    () => {
      parts.locate.classList.remove('vent');
      parts.note.textContent = 'Din placering kunne ikke findes';
      parts.note.hidden = false;
    },
    { maximumAge: 300000, timeout: 12000 },
  );
};

const noteTexts = (answer, query) => {
  const notes = [];
  if (answer.unknownHours)
    notes.push(`${formatPlaceCount(answer.unknownHours)} uden kendte åbningstider er ikke med`);
  if (answer.needsLocation) notes.push('Tæt på dig skal bruge din placering');
  if (query.unknown.length) notes.push(`forstod ikke: ${query.unknown.join(', ')}`);
  return notes;
};

const showAnswer = (query, answer, position) => {
  const { answerLine, note, count, results, clear, locate } = parts;
  resizeSheetAround(() => {
    results.replaceChildren();
    clear.hidden = false;
    locate.hidden = !(answer.needsLocation && navigator.geolocation);
    const notes = noteTexts(answer, query);
    note.textContent = notes.join('. ').replace(/^./, c => c.toUpperCase());
    note.hidden = !notes.length;
    if (query.nonsense) {
      answerLine.textContent = 'Det kunne jeg ikke bruge til noget. Prøv et af forslagene.';
      count.textContent = '';
      return;
    }
    answerLine.textContent = asker.readback(query, Boolean(position));
    if (!answer.indices.length) {
      count.textContent = 'Ingen steder passer. Prøv en anden bydel, eller tag et ord væk.';
      return;
    }
    count.textContent =
      answer.total > answer.indices.length
        ? `${answer.indices.length} af ${answer.total} steder`
        : formatPlaceCount(answer.indices.length);
    results.append(...answer.indices.map(index => createResultRow(index, query, position)));
  });
};

const renderHistory = () => {
  const { historyRow, historyLabel } = parts;
  historyRow.replaceChildren(
    ...history.map(text => {
      const chip = createButton('chip', capitalise(text));
      chip.addEventListener('click', () => ask(text, { fromChip: true }));
      return chip;
    }),
  );
  historyRow.hidden = historyLabel.hidden = !history.length;
};

const clearQuestion = () => {
  parts.input.value = '';
  state.askQuestion = '';
  resizeSheetAround(() => {
    parts.results.replaceChildren();
    parts.answerLine.textContent = '';
    parts.count.textContent = '';
    parts.note.hidden = true;
    parts.clear.hidden = true;
    parts.locate.hidden = true;
  });
  restorePins();
  setAddress('#spoerg');
  parts.input.focus({ preventScroll: true });
};

const ask = (text, { fromChip = false, keepHash = false } = {}) => {
  const clean = text.trim().slice(0, MAX_QUESTION);
  if (!clean) return;
  parts.input.value = clean;
  state.askQuestion = clean;
  const query = asker.parse(clean);
  const position = currentPosition();
  const answer = asker.answer(query, contextFor(position));
  if (!keepHash) {
    history = addToHistory(history, clean);
    storage.write(STORAGE_KEY, history);
    renderHistory();
  }
  setAddress(questionToHash(clean));
  showAnswer(query, answer, position);
  if (query.nonsense || !answer.indices.length) restorePins();
  else {
    showPins(answer.indices);
    frameResults(answer.indices);
  }
  if (fromChip && !finePointer.matches) parts.input.blur();
};

const buildForm = () => {
  const form = make('form', 'spoerg-form');
  const row = make('div', 'spoerg-raekke');
  const input = make('input', 'spoerg-input');
  const submit = createButton('ig spoerg-send', 'Spørg');
  submit.type = 'submit';
  Object.assign(input, {
    type: 'text',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: false,
    enterKeyHint: 'search',
    maxLength: MAX_QUESTION,
    placeholder: 'Skriv, hvad du leder efter',
  });
  input.setAttribute('aria-label', 'Spørg bollen');
  row.append(input, submit);
  form.append(row);
  form.addEventListener('submit', e => {
    e.preventDefault();
    ask(input.value);
  });
  return { form, input };
};

const buildChipRow = (label, className) => {
  const row = make('div', `spoerg-chips ${className}`);
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', label);
  return row;
};

const buildExamples = () => {
  const row = buildChipRow('Forslag', 'spoerg-forslag');
  for (const example of EXAMPLES) {
    const chip = createButton('chip', example);
    chip.addEventListener('click', () => ask(example, { fromChip: true }));
    row.append(chip);
  }
  return row;
};

const buildSection = () => {
  const section = make('section', 'spoerg');
  const top = make('div', 'q-top');
  const title = make('h2', null, TITLE);
  const { form, input } = buildForm();
  const historyLabel = make('p', 'fint spoerg-label', 'Dine seneste spørgsmål');
  const historyRow = buildChipRow('Dine seneste spørgsmål', 'spoerg-historik');
  const answerLine = make('p', 'spoerg-svar');
  const note = make('p', 'fint spoerg-note');
  const count = make('p', 'antal');
  const results = make('ul', 'alle spoerg-resultater');
  const clear = createButton('ryd', 'Ryd');
  const locate = createButton('ig alt spoerg-find', 'Brug min placering');
  const status = make('div', 'linje');
  title.tabIndex = -1;
  top.append(title);
  answerLine.setAttribute('aria-live', 'polite');
  count.setAttribute('aria-live', 'polite');
  note.hidden = clear.hidden = locate.hidden = true;
  clear.addEventListener('click', clearQuestion);
  locate.addEventListener('click', findPosition);
  status.append(count, clear);
  section.append(
    createReturnButton('mere'),
    top,
    make(
      'p',
      'spoerg-intro',
      'Skriv på dansk, for eksempel de 3 billigste åbne boller på Nørrebro.',
    ),
    form,
    buildExamples(),
    historyLabel,
    historyRow,
    answerLine,
    status,
    note,
    locate,
    results,
  );
  parts = {
    title,
    input,
    historyLabel,
    historyRow,
    answerLine,
    note,
    count,
    results,
    clear,
    locate,
  };
  renderHistory();
  return section;
};

const installEscapeHandler = () => {
  addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Escape' || state.view !== 'spoerg') return;
      e.stopPropagation();
      if (document.activeElement === parts.input && parts.input.value) clearQuestion();
      else actions.openMore(keyboardUsed());
    },
    true,
  );
};

let escapeInstalled = false;

export const openAsk = (fromKeyboard, question = '') => {
  if (state.view === 'liste') state.listScrollTop = sheetContent.scrollTop;
  if (!escapeInstalled) {
    escapeInstalled = true;
    installEscapeHandler();
  }
  const stored = storage.read(STORAGE_KEY);
  history = (Array.isArray(stored) ? stored : [])
    .filter(item => typeof item === 'string')
    .slice(0, 5);
  deselectPlace();
  restorePins();
  state.view = 'spoerg';
  state.askQuestion = '';
  state.cameFromList = false;
  resetVote();
  updateToolbarButtons();
  sheet.setAttribute('aria-label', TITLE);
  setAddress(question ? questionToHash(question) : '#spoerg');
  const section = buildSection();
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  openSheet();
  if (question) ask(question, { keepHash: true });
  else if (finePointer.matches || fromKeyboard) parts.input.focus({ preventScroll: true });
  if (!question && fromKeyboard && !finePointer.matches) parts.title.focus({ preventScroll: true });
};

export const openAskFromHash = () => openAsk(false, questionFromHash(location.hash) ?? '');
