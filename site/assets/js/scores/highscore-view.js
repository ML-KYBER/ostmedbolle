import { gamePanel } from '../front/dom.js';
import { GAME_TEXTS } from '../games/texts.js';
import { make } from '../core/elements.js';
import { state } from '../front/state.js';
import { TOP_GAMES, fetchBoards, fetchPlace } from './highscore-data.js';
import { makeBackButton, makeBoard, makeGameChoices, makeTabs } from './highscore-parts.js';
import { createTopNames } from './top-names.js';

const NUMBER = new Intl.NumberFormat('da-DK');
const TABS = [
  { key: 'day', label: 'I dag', when: 'i dag' },
  { key: 'all', label: 'Altid', when: 'altid' },
];

const scoreUnit = (id, score) => {
  const texts = GAME_TEXTS[id];
  if (!texts) return '';
  return score === 1 ? texts.one : texts.many;
};

const makeRow = (rank, name, score, id) => {
  const el = make('div', 'top-raekke');
  el.setAttribute('role', 'listitem');
  const value = make('span', 'top-ss', NUMBER.format(score));
  value.append(' ', make('small', '', scoreUnit(id, score)));
  el.append(make('span', 'top-rk', `${rank}.`), make('span', 'top-nn', name), value);
  return el;
};

const boardMessage = (rows, failed) => {
  if (rows) return rows.length ? '' : 'Ingen på listen endnu. Bliv den første.';
  return failed ? 'Listen kunne ikke hentes.' : 'Henter listen...';
};

export function setupHighscoreView(views) {
  const button = gamePanel.querySelector('.topliste');
  const card = gamePanel.querySelector('.card');
  if (!button || !card) return;

  const view = make('section', 'top-view');
  view.setAttribute('aria-labelledby', 'top-h');
  const bar = make('div', 'top-bar');
  const back = makeBackButton();
  bar.append(back);
  const heading = make('h2', '', 'Topliste');
  heading.id = 'top-h';
  const { gameRow, choices } = makeGameChoices();
  const { tabRow, tabs } = makeTabs(TABS);
  const board = makeBoard();
  const names = createTopNames(
    () => selected,
    kind => refreshAfter(kind),
  );
  view.append(bar, heading, gameRow, tabRow, board.panel, names.section);
  card.append(view);
  views.add('top', view, 'top-h');

  let cache = new Map();
  let chosen = null;
  let selected = 'fang';
  let tab = 'day';

  const clearCache = () => {
    for (const entry of cache.values()) entry.controller.abort();
    cache = new Map();
  };

  const markChosen = () => {
    for (const { id, choice } of choices)
      choice.setAttribute('aria-pressed', String(id === selected));
    for (const { key, el } of tabs) {
      const on = key === tab;
      el.setAttribute('aria-selected', String(on));
      el.tabIndex = on ? 0 : -1;
    }
  };

  const renderRows = rows => {
    const { list, message } = board;
    list.replaceChildren();
    if (rows)
      rows.forEach((entry, index) => list.append(makeRow(index + 1, entry.n, entry.s, selected)));
    list.hidden = !rows || !rows.length;
    message.hidden = !list.hidden;
  };

  const render = () => {
    const entry = cache.get(selected);
    const { panel, list, message, own } = board;
    const { name } = choices.find(item => item.id === selected);
    const { label, when } = TABS.find(item => item.key === tab);
    markChosen();
    panel.setAttribute('aria-labelledby', `top-fane-${tab}`);
    panel.setAttribute('aria-busy', String(!entry || entry.status === 'loading'));
    list.setAttribute('aria-label', `${name}, ${label}`);
    const rows = entry?.boards ? entry.boards[tab] : null;
    renderRows(rows);
    message.textContent = boardMessage(rows, entry?.status === 'error');
    const mine = entry?.place ? entry.place[tab] : null;
    own.hidden = !mine;
    own.textContent = mine ? `Du: ${mine.name}, nr. ${mine.rank} ${when}` : '';
  };

  const load = id => {
    const known = cache.get(id);
    if (known && known.status !== 'error') return;
    const controller = new AbortController();
    const entry = { status: 'loading', boards: null, place: null, controller };
    cache.set(id, entry);
    const refresh = () => {
      if (cache.get(id) === entry && selected === id) render();
    };
    fetchBoards(id, controller.signal)
      .then(boards => {
        entry.boards = boards;
        entry.status = 'ok';
      })
      .catch(() => {
        entry.status = 'error';
      })
      .then(refresh);
    fetchPlace(id, controller.signal).then(place => {
      entry.place = place;
      refresh();
    });
  };

  const refreshAfter = kind => {
    if (kind === 'released') {
      clearCache();
      load(selected);
      render();
      return;
    }
    for (const [id, entry] of [...cache]) {
      if (id !== selected) {
        entry.controller.abort();
        cache.delete(id);
      }
    }
    const entry = cache.get(selected);
    if (entry)
      fetchPlace(selected, entry.controller.signal).then(place => {
        entry.place = place;
        if (cache.get(selected) === entry) render();
      });
  };

  const choose = id => {
    selected = id;
    chosen = id;
    load(id);
    render();
  };

  const pickTab = (key, focus) => {
    tab = key;
    render();
    if (focus) tabs.find(item => item.key === key).el.focus({ preventScroll: true });
  };

  const openView = byKeyboard => {
    clearCache();
    selected = chosen || (TOP_GAMES.includes(state.gameId) ? state.gameId : 'fang');
    tab = 'day';
    names.render();
    load(selected);
    render();
    views.open('top', {
      from: button,
      byKeyboard,
      focus: choices.find(item => item.id === selected).choice,
    });
  };

  button.addEventListener('click', event => openView(event.detail === 0));
  back.addEventListener('click', event => views.close(event.detail === 0));
  gameRow.addEventListener('click', event => {
    const target = event.target.closest('.top-gm');
    if (target) choose(target.dataset.top);
  });
  tabRow.addEventListener('click', event => {
    const target = event.target.closest('.top-fane');
    if (target) pickTab(target.dataset.tab, false);
  });
  tabRow.addEventListener('keydown', event => {
    const at = tabs.findIndex(item => item.key === tab);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[
      event.key
    ];
    if (next === undefined) return;
    event.preventDefault();
    pickTab(tabs[(next + tabs.length) % tabs.length].key, true);
  });
  gamePanel.addEventListener('close', clearCache);
  document.addEventListener('game:start', () => {
    chosen = null;
  });
}
