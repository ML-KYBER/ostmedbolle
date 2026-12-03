export const state = {
  width: 0,
  height: 0,
  pixelRatio: 1,
  now: 0,
  mode: 'idle',
  game: null,
  gameId: 'fang',
  gameModule: null,
  paused: false,
  drag: null,
  inlinePanel: null,
  keyboardUsed: false,
  panelTimer: 0,
  phaseTimer: 0,
  privacyOpen: false,
  privacyByKeyboard: false,
  introPlaying: false,
  introFullscreen: false,
  themeColor: '',
};

export const heldKeys = {};

export const plate = { x: 0, y: 0, w: 140, bump: 0, shake: 0 };

export const disco = {
  on: false,
  t0: 0,
  t: 0,
  beat: 0,
  bi: -1,
  env: 0,
  by: 60,
  balls: [],
  music: null,
  specks: [],
};

export const loadedGames = {};
