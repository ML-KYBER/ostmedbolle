import { SCORE_API } from '../core/config.js';
import { state } from '../core/state.js';
import {
  boardList,
  boardTabs,
  nameInput,
  saveButton,
  savedMessage,
  scoreForm,
} from '../core/dom.js';
import { submitRun } from '../games/run.js';
import { keepNameCharacters, sameName, typedName, validName } from './name-rules.js';
import { makeKey, rememberName, showKey, storedKey } from './name-key.js';
import { NAME_TEXT, renderNameTools, setupNameTools } from './name-tools.js';

export const board = { tab: 'day', data: null, err: false, mine: null };

export async function scoreApi(body, keepalive = false) {
  const response = await fetch(
    body ? SCORE_API : `${SCORE_API}?g=${state.gameId}`,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          keepalive,
        }
      : { cache: 'no-store' },
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'fejl');
    error.code = data.error;
    throw error;
  }
  return data;
}

function renderBoard() {
  boardTabs.forEach(tab =>
    tab.setAttribute('aria-selected', String(tab.dataset.tab === board.tab)),
  );
  const rows = board.data && board.data[board.tab];
  boardList.replaceChildren();
  if (!rows || !rows.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = rows
      ? 'Ingen på listen endnu. Bliv den første.'
      : board.err
        ? 'Listen kunne ikke hentes.'
        : 'Henter listen...';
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
  board.err = false;
  renderBoard();
  scoreApi()
    .then(data => {
      if (!board.mine) {
        board.data = data;
        renderBoard();
      }
    })
    .catch(() => {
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

export function setupLeaderboard() {
  setupNameTools(scoreApi);
  nameInput.addEventListener('input', () => {
    const value = keepNameCharacters(nameInput.value);
    if (value !== nameInput.value) nameInput.value = value;
    nameInput.removeAttribute('aria-invalid');
  });
  scoreForm.addEventListener('submit', e => {
    e.preventDefault();
    const name = typedName(nameInput.value);
    if (!validName(name)) return nameFailed(NAME_TEXT.format);
    if (!state.game) return;
    const run = state.game;
    const known = storedKey();
    let key;
    try {
      key = known || makeKey();
    } catch (err) {
      return showSaved('Scoren kunne ikke gemmes. Prøv igen.');
    }
    saveButton.disabled = true;
    submitRun(run, name, key)
      .then(data => {
        const shown = validName(data.navn) ? data.navn : name;
        rememberName(key, shown);
        run.token = null;
        board.mine = { n: shown, s: data.score };
        board.data = data;
        board.tab = 'day';
        scoreForm.hidden = true;
        if (known) showSaved(data.rank ? `Gemt. Du er nr. ${data.rank} i dag.` : 'Gemt.');
        else showFirstSave(key, data.rank);
        renderBoard();
        renderNameTools();
      })
      .catch(err => {
        if (CANNOT_SAVE.includes(err.code)) scoreForm.hidden = true;
        const nameProblem = {
          optaget: NAME_TEXT.taken,
          name: NAME_TEXT.refused,
          graense: NAME_TEXT.limit,
          kode: NAME_TEXT.code,
        }[err.code];
        if (nameProblem) return nameFailed(nameProblem);
        showSaved(
          {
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
          }[err.code] || 'Scoren kunne ikke gemmes. Prøv igen.',
        );
      })
      .finally(() => {
        saveButton.disabled = false;
      });
  });
  boardTabs.forEach(tab =>
    tab.addEventListener('click', () => {
      board.tab = tab.dataset.tab;
      renderBoard();
    }),
  );
}
