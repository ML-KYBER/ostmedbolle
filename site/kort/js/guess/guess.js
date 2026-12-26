import { make } from '../../../assets/js/core/elements.js';
import { shareOrCopy } from '../../../assets/js/core/share.js';
import { storage } from '../../../assets/js/core/storage.js';
import { oneDecimal } from '../../../assets/js/core/text.js';
import { steder } from '../../../assets/js/places/place-data.js';
import { finePointer, reducedMotion } from '../core/page.js';
import { formatPrice, normalizeSearchText } from '../core/words.js';
import { createButton, createProgressBar } from '../core/parts.js';
import { launchConfetti } from '../core/confetti.js';
import {
  createReturnButton,
  deselectPlace,
  flyToPlace,
  keyboardUsed,
  openSheet,
  replaceSheetContent,
  setAddress,
  sheet,
  sheetContent,
  updateToolbarButtons,
} from '../core/panel.js';
import { resetVote } from '../community/vote-data.js';
import { actions, state } from '../core/state.js';
import {
  CLUE_KEYS,
  CLUE_LABELS,
  MAX_GUESSES,
  answerFor,
  candidatesOf,
  compareGuess,
  dayNumber,
  finishGame,
  formatCountdown,
  restoreGame,
  secondsToMidnight,
  shareText,
  statsLine,
} from './guess-logic.js';
import { createGuessForm } from './guess-form.js';

const STORAGE_KEY = 'bmo-gaet';
const TITLE = 'Gæt bollen';
const MAX_SUGGESTIONS = 6;
const STATE_TEXT = { ret: 'rigtigt', taet: 'tæt på', forkert: 'forkert' };
const STATE_MARKS = { ret: '✓', taet: '≈', forkert: '✕' };

let game = null;
let answer = null;
let countdownTimer = 0;
let justAdded = false;
let pressing = false;
let form = null;
let escapeHandlerInstalled = false;

const candidates = candidatesOf(steder);
const candidateBySlug = new Map(candidates.map(place => [place.slug, place]));

const loadGame = () => {
  const day = dayNumber();
  if (game?.day === day) return;
  game = restoreGame(storage.read(STORAGE_KEY), day, new Set(candidateBySlug.keys()));
  answer = answerFor(day, steder);
  if (game.guesses.length >= MAX_GUESSES && !game.done) finishGame(game, false);
  save();
};

const save = () => storage.write(STORAGE_KEY, game);

const comparisonsOf = () =>
  game.guesses.map(slug => compareGuess(candidateBySlug.get(slug), answer));

const buildTile = (key, clue, delay, animate) => {
  const tile = make('div', `gaet-felt gaet-${clue.state}`);
  tile.setAttribute('role', 'group');
  tile.setAttribute(
    'aria-label',
    `${CLUE_LABELS[key]}: ${clue.value}, ${clue.word}, ${STATE_TEXT[clue.state]}`,
  );
  tile.append(
    make('small', null, CLUE_LABELS[key]),
    make('b', null, clue.value),
    make('span', 'gaet-ord', clue.arrow ? `${clue.arrow} ${clue.word}` : clue.word),
    make('i', 'gaet-tegn', STATE_MARKS[clue.state]),
  );
  if (animate && !reducedMotion.matches)
    tile.animate(
      { opacity: [0, 1], transform: ['rotateX(90deg) scale(0.9)', 'none'] },
      {
        duration: 380,
        delay: 80 + delay * 110,
        easing: 'cubic-bezier(.3,1.2,.5,1)',
        fill: 'backwards',
      },
    );
  return tile;
};

const buildRow = (slug, comparison, animate) => {
  const place = candidateBySlug.get(slug);
  const row = make('li', 'gaet-raekke');
  const name = make('p', 'gaet-navn');
  const tiles = make('div', 'gaet-felter');
  name.append(make('b', null, place.navn), make('small', null, place.by));
  CLUE_KEYS.forEach((key, i) => tiles.append(buildTile(key, comparison[key], i, animate)));
  row.append(name, tiles);
  return row;
};

const buildBoard = comparisons => {
  const board = make('ol', 'gaet-raekker');
  for (let i = comparisons.length - 1; i >= 0; i--)
    board.append(
      buildRow(game.guesses[i], comparisons[i], justAdded && i === comparisons.length - 1),
    );
  justAdded = false;
  return board;
};

const suggestionsFor = text => {
  const taken = new Set(game.guesses);
  return candidates
    .filter(place => !taken.has(place.slug) && normalizeSearchText(place.navn).includes(text))
    .sort((a, b) => {
      const aStarts = normalizeSearchText(a.navn).startsWith(text);
      const bStarts = normalizeSearchText(b.navn).startsWith(text);
      return bStarts - aStarts || a.navn.localeCompare(b.navn, 'da');
    })
    .slice(0, MAX_SUGGESTIONS);
};

const buildAnswer = comparisons => {
  const place = answer;
  const visit = place.besog[0];
  const card = make('section', `gaet-svar${game.won ? ' vundet' : ''}`);
  const facts = make('ul', 'gaet-fakta');
  facts.append(
    make('li', null, `Score ${oneDecimal(visit.bmo)}`),
    make('li', null, `Bolle med ost: ${formatPrice(visit.pris)}`),
  );
  const buttons = make('div', 'tak-knapper');
  const showButton = createButton('ig', 'Se stedet');
  const shareButton = createButton('ig alt', 'Del');
  const countdown = make('p', 'gaet-nedtaelling');
  showButton.addEventListener('click', e =>
    actions.openPlace(steder.indexOf(place), 'fly', e.detail === 0),
  );
  shareButton.addEventListener('click', async () => {
    const text = shareText(game.day, comparisons, game.won);
    if ((await shareOrCopy({ text }, text)) !== 'copied') return;
    shareButton.textContent = 'Kopieret';
    setTimeout(() => {
      shareButton.textContent = 'Del';
    }, 1800);
  });
  buttons.append(showButton, shareButton);
  const updateCountdown = () => {
    countdown.textContent = formatCountdown(secondsToMidnight());
    if (dayNumber() !== game.day) render();
  };
  updateCountdown();
  clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    if (state.view !== 'gaet' || !countdown.isConnected) clearInterval(countdownTimer);
    else updateCountdown();
  }, 20000);
  card.append(
    make('p', 'gaet-kicker', game.won ? 'Rigtigt! Dagens bolle er' : 'Dagens bolle var'),
    make('h3', 'gaet-svar-navn', place.navn),
    make('p', 'sub', place.by),
    facts,
    buttons,
    countdown,
  );
  return card;
};

const finish = won => {
  finishGame(game, won);
  save();
};

const pick = (place, viaKeyboard) => {
  const shownDay = game.day;
  loadGame();
  if (game.day !== shownDay) return render();
  if (game.done || game.guesses.includes(place.slug) || !candidateBySlug.has(place.slug)) return;
  game.guesses.push(place.slug);
  justAdded = true;
  if (place.slug === answer.slug) finish(true);
  else if (game.guesses.length >= MAX_GUESSES) finish(false);
  else save();
  render(true, viaKeyboard);
  if (game.done) flyToPlace(answer, 'fly');
};

const buildHeader = title => {
  const top = make('div', 'q-top');
  const step = game.done ? `Dag ${game.day}` : `Gæt ${game.guesses.length + 1} af ${MAX_GUESSES}`;
  title.tabIndex = -1;
  top.append(title, make('p', 'q-trin', step));
  return top;
};

const buildGuessing = () => {
  form = createGuessForm({ suggestionsFor, isPressing: () => pressing, onPick: pick });
  return [
    make('p', 'gaet-intro', 'Dagens bolle gemmer sig et sted i København. Du har seks gæt.'),
    form.element,
  ];
};

const focusAfterRender = (section, title, afterGuess, fromKeyboard) => {
  if (form && (finePointer.matches || (fromKeyboard && !afterGuess))) {
    form.input.focus({ preventScroll: true });
    return;
  }
  if (!fromKeyboard) return;
  if (!afterGuess) title.focus({ preventScroll: true });
  else if (game.done) {
    const answerName = section.querySelector('.gaet-svar-navn');
    answerName.tabIndex = -1;
    answerName.focus({ preventScroll: true });
  }
};

const render = (afterGuess = false, fromKeyboard = false) => {
  loadGame();
  form = null;
  const comparisons = comparisonsOf();
  const section = make('section', 'gaet');
  const title = make('h2', null, TITLE);
  section.append(
    createReturnButton('mere'),
    buildHeader(title),
    createProgressBar(MAX_GUESSES, game.guesses.length, game.done ? -1 : game.guesses.length),
    ...(game.done ? [buildAnswer(comparisons)] : buildGuessing()),
  );
  if (comparisons.length)
    section.append(
      buildBoard(comparisons),
      make(
        'p',
        'fint gaet-forklaring',
        'Ordene fortæller, hvordan dagens bolle er i forhold til dit gæt.',
      ),
    );
  if (game.played) section.append(make('p', 'fint gaet-stat', statsLine(game, game.day)));
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  if (game.done && afterGuess && game.won)
    requestAnimationFrame(() => launchConfetti(section.querySelector('.gaet-svar-navn')));
  focusAfterRender(section, title, afterGuess, fromKeyboard);
};

const installEscapeHandler = () => {
  if (escapeHandlerInstalled) return;
  escapeHandlerInstalled = true;
  addEventListener('pointerdown', () => (pressing = true), true);
  for (const type of ['pointerup', 'pointercancel'])
    addEventListener(
      type,
      () => {
        pressing = false;
        setTimeout(() => {
          if (!document.activeElement?.matches('.gaet-input')) form?.closeSuggestions();
        }, 0);
      },
      true,
    );
  addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Escape' || state.view !== 'gaet') return;
      e.stopPropagation();
      if (form?.closeSuggestions()) return;
      actions.openMore(keyboardUsed());
    },
    true,
  );
};

export const openGuess = fromKeyboard => {
  if (state.view === 'liste') state.listScrollTop = sheetContent.scrollTop;
  installEscapeHandler();
  deselectPlace();
  state.view = 'gaet';
  state.cameFromList = false;
  resetVote();
  updateToolbarButtons();
  sheet.setAttribute('aria-label', TITLE);
  setAddress('#gaet-bollen');
  render(false, fromKeyboard);
  openSheet();
  if (game.done) flyToPlace(answer, 'fly');
};
