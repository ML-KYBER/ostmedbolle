import { sheet } from '../core/panel.js';
import { showSunny } from './place-list.js';
import { prepareSunLines } from '../sun/sun-line.js';
import { createUnvisitedSwitch } from './unvisited-switch.js';
import { actions } from '../core/state.js';
import { createElement, query } from '../core/helpers.js';

const createNote = () => {
  const note = createElement('p', 'uden-kort-besked');
  note.append(
    createElement('b', null, 'Kortet kræver WebGL 2'),
    'Din browser kan ikke tegne det. Her står alle stederne i stedet.',
  );
  return note;
};

const completeList = list => {
  const { choice, prepare } = createUnvisitedSwitch();
  list.prepend(createNote());
  list.lastChild.before(choice);
  prepare();
};

const showSunnyList = async () => {
  await prepareSunLines();
  showSunny();
};

export const setupListPage = () => {
  const main = query('#kort');
  main.removeAttribute('aria-label');
  main.append(sheet);
  sheet.setAttribute('role', 'region');
  sheet.removeAttribute('aria-modal');
  actions.listBuilt = completeList;
  actions.openSun = showSunnyList;
};
