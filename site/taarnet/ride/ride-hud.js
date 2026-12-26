import { oneDecimal } from '../../assets/js/core/text.js';
import { byId } from '../../assets/js/core/elements.js';

const HINT_SECONDS = 4.5;

export const createHud = () => {
  const box = byId('rejse');
  const time = byId('rejse-tid');
  const hint = byId('rejse-hint');
  let shown = '';
  return {
    show: () => {
      shown = '';
      box.hidden = false;
      hint.hidden = false;
      time.textContent = `${oneDecimal(0)} s`;
    },
    update: seconds => {
      const text = `${oneDecimal(seconds)} s`;
      if (text !== shown) {
        shown = text;
        time.textContent = text;
      }
      if (seconds > HINT_SECONDS) hint.hidden = true;
    },
    hide: () => (box.hidden = true),
  };
};
