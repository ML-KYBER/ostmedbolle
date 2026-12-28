import { el } from '../cards/dom.js';
import { QUAY } from '../game/lines.js';
import { isNight, setNight } from '../game/night.js';
import { SKY } from './set.js';

const CALL = 6000;

export const createSkyButton = (nav, view) => {
  const button = el('button', {
    type: 'button',
    class: 'kaj-ting kaj-himmellys',
    onclick: () => {
      button.classList.remove('kald');
      setNight(!isNight());
    },
  });
  let spokenOf = false;
  const settle = () => {
    spokenOf = false;
    setTimeout(() => button.classList.remove('kald'), CALL);
  };
  nav.append(button);
  view.put(button, SKY);
  return {
    /** While the captain speaks of it, it has to be in the picture. */
    get spokenOf() {
      return spokenOf;
    },
    refresh() {
      button.setAttribute('aria-label', isNight() ? QUAY.toDay : QUAY.toNight);
    },
    call() {
      spokenOf = true;
      button.classList.add('kald');
      document.addEventListener('dialogue:close', settle, { once: true });
    },
  };
};
