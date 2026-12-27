import { state } from '../front/state.js';
import {
  boardList,
  boardTabs,
  nameInput,
  saveButton,
  savedMessage,
  scoreForm,
} from '../front/dom.js';
import { submitRun } from '../games/run.js';
import { scoreApi } from './api.js';
import { keepNameCharacters, sameName, typedName, validName } from './name-rules.js';
import {
  dropUnusedKey,
  keepKey,
  makeKey,
  ownNames,
  rememberName,
  showKey,
  storedKey,
} from './name-key.js';
import { NAME_TEXT, renderNameTools, setupNameTools } from './name-tools.js';

export const board = { tab: 'day', data: null, err: false, mine: null };

let codeUnseen = false;

/** An answer that comes after the next game has begun belongs to a card that is gone. */
const stillShown = run => state.run === run;

const emptyText = rows => {
  if (rows) return 'Ingen på listen endnu. Bliv den første.';
  return board.err ? 'Listen kunne ikke hentes.' : 'Henter listen...';
};

function renderBoard() {
  boardTabs.forEach(tab =>
    tab.setAttribute('aria-selected', String(tab.dataset.tab === board.tab)),
  );
  const rows = board.data && board.data[board.tab];
  boardList.replaceChildren();
  if (!rows || !rows.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = emptyText(rows);
    boardList.append(li);
    return;
  }
  rows.forEach((entry, i) => {
    const li = document.createElement('li');
    if (board.mine && sameName(entry.n, board.mine.n) && entry.s === board.mine.s)
      li.className = 'me';
    for (const [className, text] of [
      ['rk', `${i + 1}.`],
      ['nn', entry.n],
      ['ss', String(entry.s)],
    ]) {
      const span = document.createElement('span');
      span.className = className;
      span.textContent = text;
      li.append(span);
    }
    boardList.append(li);
  });
}

export function loadBoard() {
  const { run } = state;
  board.err = false;
  renderBoard();
  scoreApi()
    .then(data => {
      if (!board.mine && stillShown(run)) {
        board.data = data;
        renderBoard();
      }
    })
    .catch(() => {
      if (!stillShown(run)) return;
      board.err = true;
      renderBoard();
    });
}

const CANNOT_SAVE = [
  'score',
  'hurtig',
  'pause',
  'token',
  'offline',
  'sen',
  'pauser',
  'lang',
  'version',
];

const NAME_PROBLEMS = {
  optaget: NAME_TEXT.taken,
  name: NAME_TEXT.refused,
  graense: NAME_TEXT.limit,
  kode: NAME_TEXT.code,
};

const SAVE_PROBLEMS = {
  rate: NAME_TEXT.rate,
  score: 'Den score tror serveren ikke på.',
  hurtig: 'Den score tror serveren ikke på.',
  pause: 'Den score tror serveren ikke på.',
  token: 'Spillet er for gammelt til listen. Spil igen.',
  offline: 'Spillet startede uden forbindelse, så scoren kan ikke gemmes.',
  sen: 'Forbindelsen var for langsom til listen. Spil igen.',
  pauser: 'For mange pauser til listen. Spil igen.',
  lang: 'Spillet blev for langt til listen. Spil igen.',
  version: 'Spillet er opdateret. Genindlæs siden.',
};

const NOT_SAVED = 'Scoren kunne ikke gemmes. Prøv igen.';

const showSaved = text => {
  savedMessage.textContent = text;
  savedMessage.hidden = false;
};

function showFirstSave(key, rank) {
  const code = document.createElement('strong');
  code.className = 'nm-kode';
  code.textContent = showKey(key);
  const keep = document.createElement('span');
  keep.className = 'nm-kode-ud';
  keep.append(code, '.');
  savedMessage.replaceChildren(
    'Gemt. Navnet er dit. Din navnekode: ',
    keep,
    ' Skriv den ned, så du kan få navnet igen på en ny telefon.',
    ...(rank ? [` Du er nr. ${rank} i dag.`] : []),
  );
  savedMessage.hidden = false;
}

const nameFailed = text => {
  showSaved(text);
  nameInput.setAttribute('aria-invalid', 'true');
  nameInput.focus();
  nameInput.select();
};

const scoreSaved = (data, run, { name, key, known }) => {
  const shown = validName(data.navn) ? data.navn : name;
  rememberName(key, shown);
  run.token = null;
  if (!stillShown(run)) {
    codeUnseen = !known;
    return;
  }
  codeUnseen = false;
  board.mine = { n: shown, s: data.score };
  board.data = data;
  board.tab = 'day';
  scoreForm.hidden = true;
  if (known) showSaved(data.rank ? `Gemt. Du er nr. ${data.rank} i dag.` : 'Gemt.');
  else showFirstSave(key, data.rank);
  renderBoard();
  renderNameTools();
};

const scoreRefused = ({ code }) => {
  if (CANNOT_SAVE.includes(code)) scoreForm.hidden = true;
  const nameProblem = NAME_PROBLEMS[code];
  if (nameProblem) return nameFailed(nameProblem);
  showSaved(SAVE_PROBLEMS[code] || NOT_SAVED);
};

/** A first save whose answer was lost has used the game up, and the name is there under our key. */
async function findLostSave(run, { name, key }) {
  const { navne } = await scoreApi({ action: 'navne', game: run.id, kode: key });
  if (!navne.some(own => sameName(own, name))) throw new Error('fejl');
  const boards = await scoreApi();
  return { ...boards, score: run.game.score };
}

function saveFailed(error, run, save) {
  if (error.code && save.fresh) dropUnusedKey();
  if (error.code !== 'token' || save.known || save.fresh) {
    if (stillShown(run)) scoreRefused(error);
    return;
  }
  return findLostSave(run, save).then(
    data => scoreSaved(data, run, save),
    () => stillShown(run) && scoreRefused(error),
  );
}

function submitScore() {
  const name = typedName(nameInput.value);
  if (!validName(name)) return nameFailed(NAME_TEXT.format);
  if (!state.run) return;
  const run = state.run;
  const kept = storedKey();
  const known = Boolean(kept) && ownNames().length > 0 && !codeUnseen;
  const save = { name, key: kept, fresh: !kept, known };
  try {
    save.key ??= makeKey();
  } catch {
    return showSaved(NOT_SAVED);
  }
  if (save.fresh) keepKey(save.key);
  saveButton.disabled = true;
  submitRun(run, name, save.key)
    .then(data => scoreSaved(data, run, save))
    .catch(error => saveFailed(error, run, save))
    .finally(() => {
      if (stillShown(run)) saveButton.disabled = false;
    });
}

export function setupLeaderboard() {
  setupNameTools(scoreApi);
  nameInput.addEventListener('input', () => {
    const value = keepNameCharacters(nameInput.value);
    if (value !== nameInput.value) nameInput.value = value;
    nameInput.removeAttribute('aria-invalid');
  });
  scoreForm.addEventListener('submit', e => {
    e.preventDefault();
    submitScore();
  });
  boardTabs.forEach(tab =>
    tab.addEventListener('click', () => {
      board.tab = tab.dataset.tab;
      renderBoard();
    }),
  );
}
