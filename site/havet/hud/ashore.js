import { sea } from '../game/state.js';

export const GRADE = { ost: 'ost', smoer: 'smor' };

export const playAshore = async (id, { host, sixes, ...options }) => {
  const { playFlat } = await import('../flat/index.js');
  return playFlat(id, {
    host,
    ...options,
    best: id === 'smoer' ? sea().best : null,
    sixes: (sixes?.lists[GRADE[id]] ?? []).map(({ navn, by }) => ({ navn, by })),
    onEvent: options.onEvent,
  });
};
