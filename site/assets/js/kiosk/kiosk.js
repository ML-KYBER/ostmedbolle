import { reducedMotion } from '../core/config.js';
import { leaveCard } from '../doors/dive.js';
import { query } from '../core/dom.js';
import { cheeseBank } from '../cheese/bank.js';
import { track } from '../privacy/consent.js';
import {
  HATS,
  SEA_HATS,
  buyHat,
  cheeses,
  earnedHats,
  goalLine,
  hatById,
  nextHat,
  ownedHats,
  wearHat,
  wornHat,
} from './hats.js';

const SVG = 'http://www.w3.org/2000/svg';
const CLOSE_MS = 320;
const TICK_MS = 70;
const STEALABLE = 'krone';

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const svgEl = (tag, attrs) => {
  const el = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  return el;
};

const sheet = () =>
  document.querySelector('.bollenaut use')?.getAttribute('href')?.split('#')[0] ||
  'assets/gade.svg';

const symbol = (name, attrs, className) => {
  const svg = svgEl('svg', { ...attrs, 'aria-hidden': 'true' });
  if (className) svg.setAttribute('class', className);
  svg.append(svgEl('use', { href: `${sheet()}#${name}` }));
  return svg;
};

const hatSymbol = id => `${sheet()}#hat-${id}`;

const dressStreet = () => {
  const body = query('.bollenaut .krop');
  if (!body) return;
  body.querySelector('.hat')?.remove();
  const id = wornHat();
  if (!id || !hatById(id)) return;
  body.append(
    svgEl('use', {
      class: 'hat',
      href: hatSymbol(id),
      x: '0',
      y: '-70',
      width: '140',
      height: '220',
    }),
  );
};

export function setupKiosk() {
  const card = query('#kiosk');
  const opener = query('.h-kiosk');
  if (!card || !opener) return;
  const heading = query('#kiosk-h');
  const bankLine = card.querySelector('.kiosk-ost');
  const figure = card.querySelector('.kiosk-figur');
  const shelf = card.querySelector('.kiosk-hylde');
  const action = card.querySelector('.kiosk-knap');
  const way = card.querySelector('.kiosk-vej');
  const said = card.querySelector('.kiosk-sagt');
  const shut = card.querySelector('.shut');

  const row = make('div', 'kiosk-raekke');
  const steal = make('button', 'btn kiosk-stjael', 'Stjæl');
  steal.type = 'button';
  steal.hidden = true;
  action.replaceWith(row);
  row.append(action, steal);

  let picked = HATS[0].id;
  let keyboardUse = false;
  let closeTimer = 0;
  let tween = 0;
  let holding = false;
  let shownBank = null;

  const wearing = svgEl('svg', { viewBox: '0 -70 140 232', class: 'kiosk-bolle' });
  const bodyUse = (name, x, y, w, h) =>
    svgEl('use', { href: `${sheet()}#${name}`, x, y, width: w, height: h });
  wearing.append(
    bodyUse('ben', '37.8', '109.5', '34', '50'),
    bodyUse('ben', '68.6', '109.5', '34', '50'),
    bodyUse('bollenaut', '0', '0', '140', '150'),
  );
  const tryOn = new Map(
    [...HATS, ...SEA_HATS].map(({ id }) => [
      id,
      svgEl('use', {
        class: 'hat',
        href: hatSymbol(id),
        x: '0',
        y: '-70',
        width: '140',
        height: '220',
      }),
    ]),
  );
  wearing.append(...tryOn.values());
  figure.append(wearing);

  const buttons = new Map();
  for (const hat of HATS) {
    const item = make('li');
    const button = make('button', 'kiosk-hat');
    button.type = 'button';
    button.dataset.hat = hat.id;
    const state = make('span', 'kiosk-stand');
    button.append(
      svgEl('svg', { viewBox: '11 -47 118 90', class: 'kiosk-hylde-hat', 'aria-hidden': 'true' }),
      make('span', 'kiosk-navn', hat.name),
      state,
    );
    button.firstChild.append(
      svgEl('use', { href: hatSymbol(hat.id), x: '0', y: '-70', width: '140', height: '220' }),
    );
    item.append(button);
    shelf.append(item);
    buttons.set(hat.id, { button, state });
  }

  const sea = make('div', 'kiosk-hav');
  const seaHeading = make('h3', 'kiosk-hav-h', 'Fra havet');
  const seaShelf = make('ul', 'kiosk-hylde');
  seaShelf.setAttribute('aria-label', 'Fra havet');
  sea.append(seaHeading, seaShelf);
  sea.hidden = true;
  shelf.after(sea);
  let seaShown = '';

  const stockSea = () => {
    const earned = earnedHats();
    const mark = earned.join();
    if (mark === seaShown) return;
    seaShown = mark;
    sea.hidden = !earned.length;
    seaShelf.replaceChildren();
    if (!earned.length) return;
    for (const hat of SEA_HATS) {
      const item = make('li');
      if (earned.includes(hat.id)) {
        const button = make('button', 'kiosk-hat');
        button.type = 'button';
        button.dataset.hat = hat.id;
        const state = make('span', 'kiosk-stand');
        const picture = svgEl('svg', {
          viewBox: '4 -48 132 176',
          class: 'kiosk-hylde-hat',
          'aria-hidden': 'true',
        });
        picture.append(
          svgEl('use', { href: hatSymbol(hat.id), x: '0', y: '-70', width: '140', height: '220' }),
        );
        button.append(picture, make('span', 'kiosk-navn', hat.name), state);
        item.append(button);
        buttons.set(hat.id, { button, state });
      } else {
        const hook = make('span', 'kiosk-krog');
        const peg = svgEl('svg', { viewBox: '0 0 40 40', 'aria-hidden': 'true' });
        peg.append(
          svgEl('circle', { cx: '20', cy: '8', r: '5' }),
          svgEl('path', { d: 'M20 13v13a7 7 0 0 0 14 0v-3' }),
        );
        hook.append(
          peg,
          make('span', 'kiosk-skjult', `${hat.name}. `),
          make('span', '', `Findes ved ${hat.from}`),
        );
        item.append(hook);
        buttons.delete(hat.id);
      }
      seaShelf.append(item);
    }
  };

  const owned = () => [...ownedHats(), ...earnedHats()];

  const bankCount = make('span', '');
  bankLine.replaceChildren(symbol('ostskive', { viewBox: '0 0 48 48' }, 'sats-ost'), bankCount);

  const showBank = value => {
    shownBank = value;
    bankCount.textContent = `Din ost: ${value}`;
  };

  const settleBank = (animate, from) => {
    clearInterval(tween);
    const target = cheeseBank();
    if (!animate || reducedMotion || from === target) {
      holding = false;
      return showBank(target);
    }
    let step = 0;
    const steps = 6;
    tween = setInterval(() => {
      step += 1;
      if (step >= steps) {
        clearInterval(tween);
        holding = false;
        return showBank(cheeseBank());
      }
      showBank(Math.round(from + ((cheeseBank() - from) * step) / steps));
    }, TICK_MS);
  };

  const render = () => {
    stockSea();
    const have = owned();
    const worn = wornHat();
    const bank = cheeseBank();
    if (!holding && shownBank !== bank) showBank(bank);
    for (const hat of [...HATS, ...SEA_HATS]) {
      if (!buttons.has(hat.id)) continue;
      const { button, state } = buttons.get(hat.id);
      const isOwned = have.includes(hat.id);
      const isWorn = worn === hat.id;
      button.setAttribute('aria-pressed', String(picked === hat.id));
      button.classList.toggle('valgt', picked === hat.id);
      button.setAttribute(
        'aria-label',
        `${hat.name}, ${isWorn ? 'på' : isOwned ? 'din' : cheeses(hat.price)}`,
      );
      if (isWorn) state.textContent = 'På';
      else if (isOwned) state.textContent = 'Din';
      else if (!state.firstElementChild)
        state.append(
          make('span', '', String(hat.price)),
          symbol('ostskive', { viewBox: '0 0 48 48' }, 'kiosk-lille-ost'),
        );
    }
    for (const [id, use] of tryOn) use.style.visibility = id === picked ? '' : 'hidden';
    const hat = hatById(picked);
    const isOwned = have.includes(picked);
    const wasFocus = document.activeElement === action;
    action.disabled = false;
    action.classList.remove('kan-ikke');
    if (worn === picked) action.textContent = 'Tag af';
    else if (isOwned) action.textContent = 'Tag på';
    else if (bank >= hat.price) action.textContent = `Køb for ${hat.price} oste`;
    else {
      action.textContent = `Du mangler ${cheeses(hat.price - bank)}`;
      action.disabled = true;
      action.classList.add('kan-ikke');
      if (wasFocus) buttons.get(picked).button.focus({ preventScroll: true });
    }
    const canSteal = picked === STEALABLE && !isOwned && worn !== picked && bank < hat.price;
    steal.hidden = !canSteal;
    row.classList.toggle('to', canSteal);
    const next = nextHat();
    way.replaceChildren(make('span', '', goalLine(bank)));
    if (next?.price > bank)
      way.append(make('span', 'kiosk-stille', 'Ost finder du på gaden og i Bolleflugten.'));
    if (canSteal) way.lastChild.textContent = 'Bliver du snuppet, koster det al din ost.';
  };

  const startPick = () => {
    const worn = wornHat();
    picked = worn || nextHat()?.id || HATS[0].id;
  };

  const open = byKeyboard => {
    clearTimeout(closeTimer);
    keyboardUse = byKeyboard;
    startPick();
    clearInterval(tween);
    holding = false;
    showBank(cheeseBank());
    render();
    said.textContent = '';
    card.classList.remove('ud');
    card.hidden = false;
    opener.setAttribute('aria-expanded', 'true');
    heading.focus({ preventScroll: true });
    track('kiosk');
    document.dispatchEvent(new CustomEvent('kiosk:aaben'));
  };

  const close = (instant, film = true) => {
    if (card.hidden || card.classList.contains('ud')) return;
    opener.setAttribute('aria-expanded', 'false');
    if (card.contains(document.activeElement) && !instant) {
      if (keyboardUse) opener.focus({ preventScroll: true });
      else document.activeElement.blur();
    }
    const finish = () => {
      card.hidden = true;
      card.classList.remove('ud');
      document.dispatchEvent(new CustomEvent('kiosk:lukket'));
    };
    if (reducedMotion || instant) return finish();
    if (film && leaveCard(opener, finish)) return;
    card.classList.add('ud');
    closeTimer = setTimeout(finish, CLOSE_MS);
  };

  const land = () => {
    wearing.classList.remove('lander');
    void wearing.getBoundingClientRect();
    wearing.classList.add('lander');
  };

  const press = () => {
    const hat = hatById(picked);
    if (!hat) return;
    const have = owned().includes(picked);
    if (wornHat() === picked) return void wearHat(null);
    if (have) return void wearHat(picked);
    const from = cheeseBank();
    holding = true;
    const bought = buyHat(picked);
    if (!bought) {
      holding = false;
      return render();
    }
    said.textContent = '';
    requestAnimationFrame(() => (said.textContent = `${hat.name} er din.`));
    settleBank(true, from);
    if (!reducedMotion) land();
  };

  const takeCrown = () => {
    if (steal.hidden || card.hidden || card.classList.contains('ud')) return;
    keyboardUse = false;
    close(false, false);
    document.dispatchEvent(new CustomEvent('kiosk:tyveri'));
  };

  opener.addEventListener('click', event => {
    if (!card.hidden) return;
    open(!event.detail);
  });
  shut.addEventListener('click', () => close(false));
  action.addEventListener('click', press);
  steal.addEventListener('click', takeCrown);
  for (const row of [shelf, seaShelf]) {
    row.addEventListener('click', event => {
      const button = event.target.closest('.kiosk-hat');
      if (!button) return;
      picked = button.dataset.hat;
      render();
    });
    row.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      const list = [...row.querySelectorAll('.kiosk-hat')];
      const at = list.indexOf(document.activeElement);
      if (at < 0) return;
      event.preventDefault();
      list[(at + step + list.length) % list.length].focus({ preventScroll: true });
    });
  }
  card.addEventListener('pointerdown', event => event.stopPropagation());
  card.addEventListener('click', event => {
    if (event.target !== card) return;
    event.stopPropagation();
    close(false);
  });
  card.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') close(false);
  });
  addEventListener(
    'keydown',
    event => {
      if (event.key === 'Tab' && !card.hidden) keyboardUse = true;
    },
    true,
  );
  document.addEventListener('ost:skift', event => {
    if (card.hidden) return;
    if (event.detail?.source !== 'hat') settleBank(false);
    render();
  });
  document.addEventListener('hat:skift', () => {
    dressStreet();
    if (!card.hidden) render();
  });
  dressStreet();
}
