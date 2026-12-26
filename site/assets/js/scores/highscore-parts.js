import { gameButtons } from '../front/dom.js';
import { make, makeSvg } from '../core/elements.js';
import { TOP_GAMES } from './highscore-data.js';

const FLUGT_NAME = 'Bolleflugten';
const FLUGT_ICON = 'M4 19h4v-4h4v-4h4V7h4M17 4l3 3-3 3';

const icon = path => {
  const svg = makeSvg('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  });
  svg.append(makeSvg('path', { d: path }));
  return svg;
};

const gameInfo = id => {
  const row = gameButtons.find(button => button.dataset.spil === id);
  if (!row) return { name: FLUGT_NAME, picture: icon(FLUGT_ICON) };
  return {
    name: row.querySelector('b').textContent,
    picture: row.querySelector('i svg').cloneNode(true),
  };
};

export const makeBackButton = () => {
  const back = make('button', 'btn alt top-tilbage');
  back.type = 'button';
  back.append(icon('M15 5l-7 7 7 7'), make('span', '', 'Tilbage'));
  return back;
};

export const makeGameChoices = () => {
  const gameRow = make('div', 'top-spil');
  gameRow.setAttribute('role', 'group');
  gameRow.setAttribute('aria-labelledby', 'top-h');
  const choices = TOP_GAMES.map(id => {
    const { name, picture } = gameInfo(id);
    const choice = make('button', 'top-gm');
    choice.type = 'button';
    choice.dataset.top = id;
    choice.setAttribute('aria-pressed', 'false');
    const holder = make('i');
    holder.setAttribute('aria-hidden', 'true');
    holder.append(picture);
    choice.append(holder, make('b', '', name));
    gameRow.append(choice);
    return { id, name, choice };
  });
  return { gameRow, choices };
};

export const makeTabs = list => {
  const tabRow = make('div', 'top-faner');
  tabRow.setAttribute('role', 'tablist');
  tabRow.setAttribute('aria-labelledby', 'top-h');
  const tabs = list.map(tab => {
    const el = make('button', 'top-fane', tab.label);
    el.type = 'button';
    el.id = `top-fane-${tab.key}`;
    el.setAttribute('role', 'tab');
    el.setAttribute('aria-controls', 'top-tavle');
    el.dataset.tab = tab.key;
    tabRow.append(el);
    return { ...tab, el };
  });
  return { tabRow, tabs };
};

export const makeBoard = () => {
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
  return { panel, list, message, own };
};
