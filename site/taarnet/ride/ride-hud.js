import { secondsText } from './ride-record.js';

const HINT_SECONDS = 4.5;

export const createHud = () => {
  const box = document.getElementById('rejse');
  const time = document.getElementById('rejse-tid');
  const hint = document.getElementById('rejse-hint');
  let shown = '';
  return {
    show: () => {
      shown = '';
      box.hidden = false;
      hint.hidden = false;
      time.textContent = `${secondsText(0)} s`;
    },
    update: seconds => {
      const text = `${secondsText(seconds)} s`;
      if (text !== shown) {
        shown = text;
        time.textContent = text;
      }
      if (seconds > HINT_SECONDS) hint.hidden = true;
    },
    hide: () => (box.hidden = true),
  };
};
