import { SCORE_API } from './config.js';
import { state } from './state.js';
import { boardList, boardTabs, nameInput, saveButton, savedMessage, scoreForm } from './dom.js';
import { storage } from './utils.js';
import { submitRun } from './game-run.js';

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
    if (board.mine && entry.n === board.mine.n && entry.s === board.mine.s) li.className = 'me';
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

const cleanName = value =>
  value
    .toUpperCase()
    .replace(/[^A-ZÆØÅ]/g, '')
    .slice(0, 3);

const showSaved = text => {
  savedMessage.textContent = text;
  savedMessage.hidden = false;
};

export function setupLeaderboard() {
  nameInput.addEventListener('input', () => {
    const value = cleanName(nameInput.value);
    if (value !== nameInput.value) nameInput.value = value;
  });
  scoreForm.addEventListener('submit', e => {
    e.preventDefault();
    const name = cleanName(nameInput.value);
    if (name.length !== 3) {
      showSaved('Skriv tre bogstaver.');
      nameInput.focus();
      return;
    }
    if (!state.game) return;
    const run = state.game;
    saveButton.disabled = true;
    submitRun(run, name)
      .then(data => {
        storage.set('bmo-navn', name);
        run.token = null;
        board.mine = { n: name, s: data.score };
        board.data = data;
        board.tab = 'day';
        scoreForm.hidden = true;
        showSaved(data.rank ? `Gemt. Du er nr. ${data.rank} i dag.` : 'Gemt.');
        renderBoard();
      })
      .catch(err => {
        if (CANNOT_SAVE.includes(err.code)) scoreForm.hidden = true;
        showSaved(
          {
            name: 'De bogstaver går ikke. Prøv nogle andre.',
            rate: 'Rolig nu. Prøv igen om lidt.',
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
