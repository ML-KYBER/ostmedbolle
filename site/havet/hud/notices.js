import { make } from '../../assets/js/core/elements.js';
import { symbolUse } from '../game/art.js';
import { CHEESE } from '../game/lines.js';
import { byId } from './elements.js';

const NAME_MS = 3600;
const NOTE_MS = 3000;

export const createNotices = () => {
  const sign = byId('skilt'),
    signTitle = byId('skilt-navn'),
    signSub = byId('skilt-under'),
    notes = byId('noter'),
    status = byId('status');
  let nameTimer = 0;

  const say = text => {
    status.textContent = text;
  };

  return {
    say,
    name(title, sub = '', cheese = 0, { low = false } = {}) {
      clearTimeout(nameTimer);
      sign.classList.toggle('lavt', low);
      signTitle.textContent = title;
      signSub.textContent = sub;
      sign.classList.remove('vis');
      sign.hidden = false;
      sign.getBoundingClientRect();
      sign.classList.add('vis');
      nameTimer = setTimeout(() => {
        sign.classList.remove('vis');
        nameTimer = setTimeout(() => (sign.hidden = true), 420);
      }, NAME_MS);
      say(`${title}. ${sub} ${cheese ? CHEESE.reward(cheese) : ''}`);
    },
    note(text, art = null, cheese = 0) {
      const line = make('p', 'note');
      if (art) line.append(symbolUse(art[0], art[1]));
      line.append(make('span', '', text));
      if (cheese) line.append(make('b', '', `+${cheese}`));
      notes.append(line);
      while (notes.childElementCount > 2) notes.firstChild.remove();
      setTimeout(() => line.classList.add('ud'), NOTE_MS);
      setTimeout(() => line.remove(), NOTE_MS + 350);
      say(cheese ? `${text}. ${CHEESE.reward(cheese)}` : text);
    },
  };
};
