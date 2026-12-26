import { root } from '../front/dom.js';

const waiting = new Set();
const moving = () => root.classList.contains('husintro');

export const whenStill = act => () => {
  if (moving()) waiting.add(act);
  else act();
};

export const stillTown = () => new Promise(resolve => whenStill(resolve)());

export const comeToRest = () => {
  const acts = [...waiting];
  waiting.clear();
  for (const act of acts) act();
};
