const byId = id => document.getElementById(id);

export const parts = {
  root: document.documentElement,
  themeColour: document.querySelector('meta[name="theme-color"]'),
  story: byId('story'),
  slides: byId('slides'),
  bars: byId('bars'),
  music: byId('musik'),
  soundButton: byId('lyd'),
  pauseButton: byId('pause'),
  closeLink: byId('luk'),
  previousButton: byId('venstre'),
  nextButton: byId('hoejre'),
};
