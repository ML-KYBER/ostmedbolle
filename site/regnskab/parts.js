import { byId } from '../assets/js/core/elements.js';

export const parts = {
  root: document.documentElement,
  themeColour: document.querySelector('meta[name="theme-color"]'),
  story: byId('story'),
  slides: byId('slides'),
  bars: byId('bars'),
  spoken: byId('oplaest'),
  music: byId('musik'),
  soundButton: byId('lyd'),
  pauseButton: byId('pause'),
  closeLink: byId('luk'),
  previousButton: byId('venstre'),
  nextButton: byId('hoejre'),
};
