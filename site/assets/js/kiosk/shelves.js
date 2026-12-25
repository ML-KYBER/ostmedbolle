import { cheeses } from '../cheese/words.js';
import { make, makeSvg } from '../core/elements.js';
import { HATS, SEA_HATS, earnedHats } from './hats.js';
import { cheeseSlice, hatOnShelf } from './pictures.js';

const SHELF_VIEW = '11 -47 118 90';
const SEA_VIEW = '4 -48 132 176';
const STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

const makeHat = (hat, viewBox) => {
  const button = make('button', 'kiosk-hat');
  button.type = 'button';
  button.dataset.hat = hat.id;
  const state = make('span', 'kiosk-stand');
  button.append(hatOnShelf(hat.id, viewBox), make('span', 'kiosk-navn', hat.name), state);
  return { button, state };
};

const makeHook = hat => {
  const hook = make('span', 'kiosk-krog');
  const peg = makeSvg('svg', { viewBox: '0 0 40 40', 'aria-hidden': 'true' });
  peg.append(
    makeSvg('circle', { cx: '20', cy: '8', r: '5' }),
    makeSvg('path', { d: 'M20 13v13a7 7 0 0 0 14 0v-3' }),
  );
  hook.append(
    peg,
    make('span', 'kiosk-skjult', `${hat.name}. `),
    make('span', '', `Findes ved ${hat.from}`),
  );
  return hook;
};

const standing = (hat, isWorn, isOwned) => {
  if (isWorn) return 'på';
  return isOwned ? 'din' : cheeses(hat.price);
};

const paintHat = ({ button, state }, hat, { picked, worn, have }) => {
  const isOwned = have.includes(hat.id);
  const isWorn = worn === hat.id;
  button.setAttribute('aria-pressed', String(picked === hat.id));
  button.classList.toggle('valgt', picked === hat.id);
  button.setAttribute('aria-label', `${hat.name}, ${standing(hat, isWorn, isOwned)}`);
  if (isWorn) state.textContent = 'På';
  else if (isOwned) state.textContent = 'Din';
  else if (!state.firstElementChild)
    state.append(make('span', '', String(hat.price)), cheeseSlice('kiosk-lille-ost'));
};

const listen = (shelf, pick) => {
  shelf.addEventListener('click', event => {
    const button = event.target.closest('.kiosk-hat');
    if (button) pick(button.dataset.hat);
  });
  shelf.addEventListener('keydown', event => {
    const step = STEPS[event.key];
    if (!step) return;
    const list = [...shelf.querySelectorAll('.kiosk-hat')];
    const at = list.indexOf(document.activeElement);
    if (at < 0) return;
    event.preventDefault();
    list[(at + step + list.length) % list.length].focus({ preventScroll: true });
  });
};

const makeSeaPart = () => {
  const part = make('div', 'kiosk-hav');
  const shelf = make('ul', 'kiosk-hylde');
  shelf.setAttribute('aria-label', 'Fra havet');
  part.append(make('h3', 'kiosk-hav-h', 'Fra havet'), shelf);
  part.hidden = true;
  return { part, shelf };
};

export function createShelves(shelf, pick) {
  const hats = new Map();
  const sea = makeSeaPart();
  let seaShown = '';

  const hang = (hat, viewBox) => {
    const made = makeHat(hat, viewBox);
    hats.set(hat.id, made);
    return made.button;
  };
  const place = (row, content) => {
    const item = make('li');
    item.append(content);
    row.append(item);
  };

  for (const hat of HATS) place(shelf, hang(hat, SHELF_VIEW));
  shelf.after(sea.part);
  listen(shelf, pick);
  listen(sea.shelf, pick);

  return {
    stockSea() {
      const earned = earnedHats();
      const mark = earned.join();
      if (mark === seaShown) return;
      seaShown = mark;
      sea.part.hidden = !earned.length;
      sea.shelf.replaceChildren();
      if (!earned.length) return;
      for (const hat of SEA_HATS) {
        if (earned.includes(hat.id)) place(sea.shelf, hang(hat, SEA_VIEW));
        else {
          place(sea.shelf, makeHook(hat));
          hats.delete(hat.id);
        }
      }
    },
    paint(look) {
      for (const hat of [...HATS, ...SEA_HATS])
        if (hats.has(hat.id)) paintHat(hats.get(hat.id), hat, look);
    },
    focus: id => hats.get(id).button.focus({ preventScroll: true }),
  };
}
