import { createStage } from './stage.js';

const MISSIONS = {
  fyr: () => import('./fyr/index.js'),
  ost: () => import('./ost/index.js'),
  smoer: () => import('./smoer/index.js'),
};
const NOTHING = { done: false, left: false, ms: 0, perfect: false, cheese: 0, ghost: null };

export const preload = () => Promise.all(Object.values(MISSIONS).map(load => load()));

export const playFlat = async (id, options) => {
  const { host } = options;
  const mission = await MISSIONS[id]();
  let over = false;
  let stage = null;
  let settle;
  const result = new Promise(resolve => (settle = resolve));
  const end = value => {
    if (over) return;
    over = true;
    stage?.destroy();
    settle({ ...NOTHING, ...value });
  };
  stage = await createStage(id, options);
  if (!host.isConnected) end({ left: true });
  stage.dom.back.addEventListener('click', () => end({ left: true }));
  if (!over) mission.play(stage, end);
  return result;
};
