import { make } from '../../../assets/js/core/elements.js';
import { query } from '../core/page.js';
import { sheet } from '../core/panel.js';
import { prepareSunLines } from '../sun/sun-line.js';
import { actions } from '../core/state.js';
import { showSunny } from './place-list.js';
import { createUnvisitedSwitch } from './unvisited-switch.js';

const createNote = () => {
  const note = make('p', 'uden-kort-besked');
  note.append(
    make('b', null, 'Kortet kræver WebGL 2'),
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
