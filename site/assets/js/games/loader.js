import { loadedGames } from '../front/state.js';
import { loadSim } from './run.js';

const fetchView = id => (id === 'flugt' ? import('../flugt/view.js') : import(`./views/${id}.js`));

export const loadGame = async id => {
  if (loadedGames[id]) return;
  const [{ gameView }] = await Promise.all([fetchView(id), loadSim(id)]);
  loadedGames[id] = gameView;
};
