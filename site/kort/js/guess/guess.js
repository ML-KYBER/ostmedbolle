import { steder } from '../places/place-data.js';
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
import {
  createButton,
  createElement,
  finePointer,
  formatPrice,
  formatScore,
  launchConfetti,
  normalizeSearchText,
  readStored,
  reducedMotion,
  shareOrCopy,
  writeStored,
} from '../core/helpers.js';

const STORAGE_KEY = 'bmo-gaet';
const TITLE = 'Gæt bollen';
const MAX_SUGGESTIONS = 6;
const STATE_TEXT = { ret: 'rigtigt', taet: 'tæt på', forkert: 'forkert' };
const STATE_MARKS = { ret: '✓', taet: '≈', forkert: '✕' };

let game = null,
  answer = null,
  countdownTimer = 0,
  justAdded = false,
  pressing = false,
  closeSuggestions = null,
  escapeHandlerInstalled = false;

const candidates = candidatesOf(steder);
const candidateBySlug = new Map(candidates.map(place => [place.slug, place]));

const loadGame = () => {
  const day = dayNumber();
  if (game?.day === day) return;
  game = restoreGame(readStored(STORAGE_KEY), day, new Set(candidateBySlug.keys()));
  answer = answerFor(day, steder);
  if (game.guesses.length >= MAX_GUESSES && !game.done) finishGame(game, false);
  save();
};

const save = () => writeStored(STORAGE_KEY, game);

const comparisonsOf = () =>
  game.guesses.map(slug => compareGuess(candidateBySlug.get(slug), answer));

const buildTile = (key, clue, delay, animate) => {
  const tile = createElement('div', `gaet-felt gaet-${clue.state}`);
  tile.setAttribute('role', 'group');
  tile.setAttribute(
    'aria-label',
    `${CLUE_LABELS[key]}: ${clue.value}, ${clue.word}, ${STATE_TEXT[clue.state]}`,
  );
  tile.append(
    createElement('small', null, CLUE_LABELS[key]),
    createElement('b', null, clue.value),
    createElement('span', 'gaet-ord', clue.arrow ? `${clue.arrow} ${clue.word}` : clue.word),
    createElement('i', 'gaet-tegn', STATE_MARKS[clue.state]),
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
  const place = candidateBySlug.get(slug),
    row = createElement('li', 'gaet-raekke'),
    name = createElement('p', 'gaet-navn'),
    tiles = createElement('div', 'gaet-felter');
  name.append(createElement('b', null, place.navn), createElement('small', null, place.by));
  CLUE_KEYS.forEach((key, i) => tiles.append(buildTile(key, comparison[key], i, animate)));
  row.append(name, tiles);
  return row;
};

const buildBoard = comparisons => {
  const board = createElement('ol', 'gaet-raekker');
  for (let i = comparisons.length - 1; i >= 0; i--)
    board.append(
      buildRow(game.guesses[i], comparisons[i], justAdded && i === comparisons.length - 1),
    );
  justAdded = false;
  return board;
};

const buildProgress = () => {
  const bar = createElement('div', 'q-bar');
  for (let i = 0; i < MAX_GUESSES; i++)
    bar.append(
      createElement(
        'i',
        i < game.guesses.length ? 'ok' : i === game.guesses.length && !game.done ? 'nu' : null,
      ),
    );
  return bar;
};

const buildForm = onPick => {
  const form = createElement('form', 'gaet-form'),
    row = createElement('div', 'gaet-input-raekke'),
    input = createElement('input', 'gaet-input'),
    list = createElement('ul', 'gaet-forslag'),
    none = createElement('p', 'gaet-ingen', 'Ingen bolle med det navn'),
    submit = createButton('ig gaet-send', 'Gæt');
  submit.type = 'submit';
  submit.disabled = true;
  Object.assign(input, {
    type: 'text',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: false,
    enterKeyHint: 'go',
    placeholder: 'Skriv navnet på en bolle',
  });
  input.setAttribute('aria-label', 'Gæt en bolle');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', 'gaet-forslag');
  input.setAttribute('aria-expanded', 'false');
  list.id = 'gaet-forslag';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Forslag');
  list.hidden = none.hidden = true;
  let matches = [],
    active = -1,
    enterPressed = false;
  const paint = () => {
    list.replaceChildren(
      ...matches.map((place, i) => {
        const option = createElement('li', 'gaet-valg');
        option.id = `gaet-valg-${i}`;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(i === active));
        option.append(createElement('b', null, place.navn), createElement('small', null, place.by));
        option.addEventListener('mousedown', e => e.preventDefault());
        option.addEventListener('click', () => onPick(place, false));
        return option;
      }),
    );
    list.hidden = !matches.length;
    none.hidden = matches.length || !input.value.trim();
    submit.disabled = !matches.length;
    input.setAttribute('aria-expanded', String(matches.length > 0));
    if (active >= 0) input.setAttribute('aria-activedescendant', `gaet-valg-${active}`);
    else input.removeAttribute('aria-activedescendant');
    list.children[active]?.scrollIntoView({ block: 'nearest' });
  };
  const update = () => {
    const text = normalizeSearchText(input.value.trim()),
      taken = new Set(game.guesses);
    active = -1;
    matches = text
      ? candidates
          .filter(place => !taken.has(place.slug) && normalizeSearchText(place.navn).includes(text))
          .sort((a, b) => {
            const aStarts = normalizeSearchText(a.navn).startsWith(text),
              bStarts = normalizeSearchText(b.navn).startsWith(text);
            return bStarts - aStarts || a.navn.localeCompare(b.navn, 'da');
          })
          .slice(0, MAX_SUGGESTIONS)
      : [];
    paint();
  };
  const closeList = () => {
    if (list.hidden) return false;
    active = -1;
    list.replaceChildren();
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    return true;
  };
  closeSuggestions = closeList;
  input.addEventListener('input', update);
  input.addEventListener('blur', () => {
    if (!pressing) closeList();
  });
  input.addEventListener('keydown', e => {
    enterPressed = e.key === 'Enter';
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (!matches.length) return;
    e.preventDefault();
    if (list.hidden) return paint();
    active = (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
    paint();
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const place = matches[Math.max(active, 0)];
    if (place) onPick(place, enterPressed || keyboardUsed());
    enterPressed = false;
  });
  row.append(input, submit);
  form.append(row, list, none);
  form.input = input;
  return form;
};

const buildAnswer = comparisons => {
  const place = answer,
    visit = place.besog[0],
    card = createElement('section', `gaet-svar${game.won ? ' vundet' : ''}`);
  const facts = createElement('ul', 'gaet-fakta');
  facts.append(
    createElement('li', null, `Score ${formatScore(visit.bmo)}`),
    createElement('li', null, `Bolle med ost: ${formatPrice(visit.pris)}`),
  );
  const buttons = createElement('div', 'tak-knapper'),
    showButton = createButton('ig', 'Se stedet'),
    shareButton = createButton('ig alt', 'Del'),
    countdown = createElement('p', 'gaet-nedtaelling');
  showButton.addEventListener('click', e =>
    actions.openPlace(steder.indexOf(place), 'fly', e.detail === 0),
  );
  shareButton.addEventListener('click', async () => {
    const text = shareText(game.day, comparisons, game.won);
    if (!(await shareOrCopy({ text }, text))) return;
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
    createElement('p', 'gaet-kicker', game.won ? 'Rigtigt! Dagens bolle er' : 'Dagens bolle var'),
    createElement('h3', 'gaet-svar-navn', place.navn),
    createElement('p', 'sub', place.by),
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

const render = (afterGuess = false, fromKeyboard = false) => {
  loadGame();
  const comparisons = comparisonsOf(),
    section = createElement('section', 'gaet'),
    top = createElement('div', 'q-top'),
    title = createElement('h2', null, TITLE);
  title.tabIndex = -1;
  top.append(
    title,
    createElement(
      'p',
      'q-trin',
      game.done ? `Dag ${game.day}` : `Gæt ${game.guesses.length + 1} af ${MAX_GUESSES}`,
    ),
  );
  section.append(createReturnButton('mere'), top, buildProgress());
  let form = null;
  if (game.done) {
    closeSuggestions = null;
    section.append(buildAnswer(comparisons));
  } else {
    section.append(
      createElement(
        'p',
        'gaet-intro',
        'Dagens bolle gemmer sig et sted i København. Du har seks gæt.',
      ),
    );
    form = buildForm(pick);
    section.append(form);
  }
  if (comparisons.length) {
    section.append(buildBoard(comparisons));
    section.append(
      createElement(
        'p',
        'fint gaet-forklaring',
        'Ordene fortæller, hvordan dagens bolle er i forhold til dit gæt.',
      ),
    );
  }
  if (game.played) section.append(createElement('p', 'fint gaet-stat', statsLine(game, game.day)));
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  if (game.done && afterGuess && game.won)
    requestAnimationFrame(() => launchConfetti(section.querySelector('.gaet-svar-navn')));
  if (form && (afterGuess ? finePointer.matches : finePointer.matches || fromKeyboard))
    form.input.focus({ preventScroll: true });
  else if (afterGuess && game.done) {
    if (fromKeyboard) {
      const answerName = section.querySelector('.gaet-svar-navn');
      answerName.tabIndex = -1;
      answerName.focus({ preventScroll: true });
    }
  } else if (fromKeyboard && !afterGuess) title.focus({ preventScroll: true });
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
          if (!document.activeElement?.matches('.gaet-input')) closeSuggestions?.();
        }, 0);
      },
      true,
    );
  addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Escape' || state.view !== 'gaet') return;
      e.stopPropagation();
      if (closeSuggestions?.()) return;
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
