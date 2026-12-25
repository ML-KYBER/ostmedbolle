import { gameButtons, gamePanel } from '../core/dom.js';
import { GAME_TEXTS } from '../core/config.js';
import { state } from '../core/state.js';
import { TOP_GAMES, fetchBoards, fetchPlace } from './highscore-data.js';
import { createTopNames } from './top-names.js';

const SVG = 'http://www.w3.org/2000/svg';
const NUMBER = new Intl.NumberFormat('da-DK');
const TABS = [
  { key: 'day', label: 'I dag', when: 'i dag' },
  { key: 'all', label: 'Altid', when: 'altid' },
];
const FLUGT_NAME = 'Bolleflugten';
const FLUGT_ICON = 'M4 19h4v-4h4v-4h4V7h4M17 4l3 3-3 3';

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const icon = (path, viewBox = '0 0 24 24') => {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
};

const gameInfo = id => {
  const row = gameButtons.find(button => button.dataset.spil === id);
  if (!row) return { name: FLUGT_NAME, icon: icon(FLUGT_ICON) };
  return {
    name: row.querySelector('b').textContent,
    icon: row.querySelector('i svg').cloneNode(true),
  };
};

const scoreUnit = (id, score) => {
  const texts = GAME_TEXTS[id];
  return texts ? (score === 1 ? texts.one : texts.many) : '';
};

export function setupHighscoreView(views) {
  const button = gamePanel.querySelector('.topliste');
  const card = gamePanel.querySelector('.card');
  if (!button || !card) return;

  const view = make('section', 'top-view');
  view.setAttribute('aria-labelledby', 'top-h');
  const bar = make('div', 'top-bar');
  const back = make('button', 'btn alt top-tilbage');
  back.type = 'button';
  back.append(icon('M15 5l-7 7 7 7'), make('span', '', 'Tilbage'));
  bar.append(back);
  const heading = make('h2', '', 'Topliste');
  heading.id = 'top-h';

  const gameRow = make('div', 'top-spil');
  gameRow.setAttribute('role', 'group');
  gameRow.setAttribute('aria-labelledby', 'top-h');
  const gameChoices = TOP_GAMES.map(id => {
    const info = gameInfo(id);
    const choice = make('button', 'top-gm');
    choice.type = 'button';
    choice.dataset.top = id;
    choice.setAttribute('aria-pressed', 'false');
    const holder = make('i');
    holder.setAttribute('aria-hidden', 'true');
    holder.append(info.icon);
    choice.append(holder, make('b', '', info.name));
    gameRow.append(choice);
    return { id, name: info.name, choice };
  });

  const tabRow = make('div', 'top-faner');
  tabRow.setAttribute('role', 'tablist');
  tabRow.setAttribute('aria-labelledby', 'top-h');
  const tabs = TABS.map(tab => {
    const el = make('button', 'top-fane', tab.label);
    el.type = 'button';
    el.id = `top-fane-${tab.key}`;
    el.setAttribute('role', 'tab');
    el.setAttribute('aria-controls', 'top-tavle');
    el.dataset.tab = tab.key;
    tabRow.append(el);
    return { ...tab, el };
  });

  const panel = make('div', 'top-tavle');
  panel.id = 'top-tavle';
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-live', 'polite');
  const list = make('div', 'top-liste');
  list.setAttribute('role', 'list');
  const message = make('p', 'top-tom');
  const own = make('p', 'top-du');
  own.hidden = true;
  panel.append(list, message, own);
  const names = createTopNames(
    () => selected,
    kind => refreshAfter(kind),
  );
  view.append(bar, heading, gameRow, tabRow, panel, names.section);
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

  const row = (rank, name, score, id) => {
    const el = make('div', 'top-raekke');
    el.setAttribute('role', 'listitem');
    const value = make('span', 'top-ss', NUMBER.format(score));
    value.append(' ', make('small', '', scoreUnit(id, score)));
    el.append(make('span', 'top-rk', `${rank}.`), make('span', 'top-nn', name), value);
    return el;
  };

  const render = () => {
    const entry = cache.get(selected);
    const info = gameChoices.find(item => item.id === selected);
    const active = TABS.find(item => item.key === tab);
    for (const item of gameChoices)
      item.choice.setAttribute('aria-pressed', String(item.id === selected));
    for (const item of tabs) {
      const on = item.key === tab;
      item.el.setAttribute('aria-selected', String(on));
      item.el.tabIndex = on ? 0 : -1;
    }
    panel.setAttribute('aria-labelledby', `top-fane-${tab}`);
    panel.setAttribute('aria-busy', String(!entry || entry.status === 'loading'));
    list.setAttribute('aria-label', `${info.name}, ${active.label}`);
    const rows = entry && entry.boards ? entry.boards[tab] : null;
    list.replaceChildren();
    if (rows) rows.forEach((item, index) => list.append(row(index + 1, item.n, item.s, selected)));
    list.hidden = !rows || !rows.length;
    message.hidden = !list.hidden;
    if (!rows)
      message.textContent =
        entry && entry.status === 'error' ? 'Listen kunne ikke hentes.' : 'Henter listen...';
    else message.textContent = rows.length ? '' : 'Ingen på listen endnu. Bliv den første.';
    const mine = entry && entry.place ? entry.place[tab] : null;
    own.hidden = !mine;
    own.textContent = mine ? `Du: ${mine.name}, nr. ${mine.rank} ${active.when}` : '';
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
      focus: gameChoices.find(item => item.id === selected).choice,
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
  document.addEventListener('spil:start', () => {
    chosen = null;
  });
}
