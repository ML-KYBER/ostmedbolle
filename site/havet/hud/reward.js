import { symbolUse } from '../game/art.js';
import { byId, make } from '../../assets/js/core/elements.js';
import { hatById } from '../../assets/js/kiosk/hats.js';
import { CHEESE, LAND, MISSION_TITLES } from '../game/lines.js';

const SIX = { ost: 'seks-ost', smoer: 'seks-smor', hvede: 'seks-bolle' };
const LONG = 6500;

const wearing = hat => {
  const picture = symbolUse('gade', 'bollenaut', 'praemie-hat');
  const worn = symbolUse('gade', `hat-${hat}`).firstChild;
  picture.setAttribute('viewBox', '-2 -58 144 206');
  picture.append(worn);
  for (const [node, y, height] of [
    [picture.firstChild, 0, 150],
    [worn, -70, 220],
  ]) {
    node.setAttribute('y', String(y));
    node.setAttribute('width', '140');
    node.setAttribute('height', String(height));
  }
  return picture;
};

export const createReward = ({ sound }) => {
  const box = byId('praemie');
  let timer = 0;
  let settle = null;

  const close = () => {
    clearTimeout(timer);
    if (box.hidden) return;
    box.classList.remove('vis');
    setTimeout(() => (box.hidden = true), 260);
    settle?.();
    settle = null;
  };

  return {
    get open() {
      return !box.hidden;
    },
    close,
    show(id, { cheese, hat, perfect }) {
      close();
      const prize = hat && hatById(hat);
      const line = make('div', 'praemie-ting');
      if (SIX[id]) line.append(symbolUse('ting', SIX[id], 'praemie-seks'));
      if (prize) {
        line.append(wearing(hat));
      }
      const next = make('button', 'knap', LAND.onwards);
      next.type = 'button';
      next.addEventListener('click', close);
      box.replaceChildren(
        ...[
          make('h2', '', MISSION_TITLES[id]),
          perfect ? make('p', 'praemie-flot', LAND.well) : null,
          line.childElementCount ? line : null,
          prize ? make('p', 'praemie-navn', prize.name) : null,
          cheese ? make('p', 'praemie-ost', CHEESE.reward(cheese)) : null,
          next,
        ].filter(Boolean),
      );
      box.hidden = false;
      box.getBoundingClientRect();
      box.classList.add('vis');
      sound.play(SIX[id] ? 'six-won' : 'place-done');
      timer = setTimeout(close, LONG);
      return new Promise(resolve => (settle = resolve));
    },
  };
};
