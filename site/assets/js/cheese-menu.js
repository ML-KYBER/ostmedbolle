import { gameButtons, gamePanel, playButton } from './dom.js';
import { closePanel } from './menus.js';
import { reducedMotion } from './config.js';
import { clamp } from './utils.js';
import { cheeseBank } from './cheese-bank.js';
import { BET_GAMES, START_STAKE, TIERS, stakeLimit, targetsFor } from './cheese-targets.js';
import { dropPending, placeBet } from './cheese-bets.js';

const SVG = 'http://www.w3.org/2000/svg';
const EASE = 'cubic-bezier(.22,1,.36,1)';

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const draw = (viewBox, paths, className) => {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
};

const cheeseIcon = () => {
  const svg = draw('0 0 48 48', [], 'sats-ost');
  const use = document.createElementNS(SVG, 'use');
  const sheet = document.querySelector('.gade use')?.getAttribute('href')?.split('#')[0];
  use.setAttribute('href', `${sheet || 'assets/gade.svg'}#ostskive`);
  svg.append(use);
  return svg;
};

const cheeses = count => `${count} ${count === 1 ? 'ost' : 'oste'}`;

export function setupMenu() {
  const card = gamePanel.querySelector('.card');
  const heading = gamePanel.querySelector('#spil-h');
  const list = card.querySelector('ol');

  const bankLine = make('p', 'sats-bank');
  heading.after(bankLine);

  const rowButtons = gameButtons
    .filter(row => BET_GAMES.includes(row.dataset.spil))
    .map(row => {
      const button = make('button', 'btn sats', 'Sats');
      button.type = 'button';
      button.dataset.spil = row.dataset.spil;
      button.hidden = true;
      row.after(button);
      return button;
    });

  const view = make('section', 'sats-view');
  view.setAttribute('aria-labelledby', 'sats-h');
  const viewHeading = make('h2', '', '');
  viewHeading.id = 'sats-h';
  const stakeRow = make('div', 'sats-indsats');
  const stakeLabel = make('span', 'sats-etiket', 'Indsats');
  stakeLabel.id = 'sats-indsats-h';
  const minus = make('button', 'sats-trin');
  minus.type = 'button';
  minus.setAttribute('aria-label', 'En ost mindre');
  minus.append(draw('0 0 24 24', ['M6 12h12'], 'sats-tegn'));
  const count = make('output', 'sats-antal');
  count.setAttribute('aria-labelledby', stakeLabel.id);
  const plus = make('button', 'sats-trin');
  plus.type = 'button';
  plus.setAttribute('aria-label', 'En ost mere');
  plus.append(draw('0 0 24 24', ['M12 6v12M6 12h12'], 'sats-tegn'));
  const stakeValue = make('span', 'sats-vaerdi');
  stakeValue.append(cheeseIcon(), count);
  stakeRow.append(stakeLabel, minus, stakeValue, plus);

  const choices = make('div', 'sats-valg');
  choices.setAttribute('role', 'radiogroup');
  choices.setAttribute('aria-label', 'Mål');
  const options = TIERS.map((tier, index) => {
    const label = make('label', 'sats-mulighed');
    const input = make('input');
    input.type = 'radio';
    input.name = 'sats-mal';
    input.value = String(index);
    const tick = draw('0 0 24 24', ['M5 12.5l4.5 4.5L19 7.5'], 'sats-hak');
    const name = make('b', 'sats-navn', tier.name);
    const target = make('span', 'sats-mal');
    const factor = make('span', 'sats-faktor', `giver ${tier.factor}x`);
    label.append(input, tick, name, target, factor);
    choices.append(label);
    return { input, target };
  });

  const outcome = make('p', 'sats-linje');
  outcome.setAttribute('aria-live', 'polite');
  const actions = make('div', 'actions');
  const go = make('button', 'btn sats-spil', 'Sats og spil');
  go.type = 'button';
  const back = make('button', 'btn alt sats-tilbage', 'Tilbage');
  back.type = 'button';
  actions.append(go, back);
  const note = make(
    'p',
    'sats-note',
    'Målene følger dine seneste spil. Forlader du spillet, er indsatsen tabt. Kun ost, ingen penge.',
  );
  view.append(viewHeading, stakeRow, choices, outcome, actions, note);
  card.append(view);

  let game = null;
  let stake = 1;
  let tier = 0;

  const refreshBank = () => {
    const bank = cheeseBank();
    bankLine.replaceChildren();
    if (bank > 0) {
      bankLine.classList.remove('tom');
      bankLine.append(cheeseIcon(), make('span', '', `Din ost: ${bank}`));
    } else {
      bankLine.classList.add('tom');
      const way = make('a', 'btn alt sats-vej', 'Vis vej');
      way.href = '#bolleflugten';
      bankLine.append(
        make(
          'span',
          'sats-tom',
          'Ingen ost endnu. Den hænger over gaden, og der er mere i Afgrunden bag Skyggeborgen.',
        ),
        way,
      );
    }
    for (const button of rowButtons) {
      button.hidden = bank < 1;
      const name = gameButtons
        .find(row => row.dataset.spil === button.dataset.spil)
        .querySelector('b');
      button.setAttribute('aria-label', `Sats ost på ${name.textContent}`);
    }
  };

  const refreshView = () => {
    const max = stakeLimit(cheeseBank());
    stake = clamp(stake, 1, Math.max(1, max));
    count.textContent = String(stake);
    const focused = document.activeElement;
    minus.disabled = stake <= 1;
    plus.disabled = stake >= max;
    if (focused === minus && minus.disabled && !plus.disabled) plus.focus({ preventScroll: true });
    if (focused === plus && plus.disabled && !minus.disabled) minus.focus({ preventScroll: true });
    const targets = game ? targetsFor(game.id) : [];
    options.forEach((option, index) => {
      option.input.checked = index === tier;
      option.target.textContent = `over ${targets[index] ?? ''}`;
    });
    outcome.textContent = `Vinder du, får du ${cheeses(stake * TIERS[tier].factor)}.`;
    go.disabled = max < 1;
  };

  const onBetView = () => gamePanel.classList.contains('paa-sats');

  const swap = on => {
    const before = card.offsetHeight;
    gamePanel.classList.toggle('paa-sats', on);
    gamePanel.classList.add('fra-sats');
    gamePanel.setAttribute('aria-labelledby', on ? 'sats-h' : 'spil-h');
    card.scrollTop = 0;
    if (reducedMotion) return;
    const after = card.offsetHeight;
    if (Math.abs(after - before) > 0.5)
      card.animate(
        { height: [`${before}px`, `${after}px`], overflow: ['hidden', 'hidden'] },
        { duration: 550, easing: EASE },
      );
    (on ? view : list).animate(
      { opacity: [0, 1], translate: ['0 .6rem', '0 0'] },
      { duration: 400, delay: 120, easing: EASE, fill: 'backwards' },
    );
  };

  const openBet = (id, byKeyboard, from) => {
    const row = gameButtons.find(button => button.dataset.spil === id);
    game = { id, from };
    stake = START_STAKE;
    tier = 0;
    viewHeading.textContent = `Sats på ${row.querySelector('b').textContent}`;
    refreshView();
    swap(true);
    if (byKeyboard) options[0].input.focus({ preventScroll: true, focusVisible: true });
    else if (gamePanel.contains(document.activeElement)) document.activeElement.blur();
  };

  const closeBet = byKeyboard => {
    if (!onBetView()) return;
    swap(false);
    if (byKeyboard) game?.from?.focus({ preventScroll: true, focusVisible: true });
    else if (gamePanel.contains(document.activeElement)) document.activeElement.blur();
  };

  gamePanel.addEventListener('click', event => {
    const button = event.target.closest('button.sats');
    if (button) openBet(button.dataset.spil, event.detail === 0, button);
    else if (event.target.closest('.sats-tilbage')) closeBet(event.detail === 0);
    else if (event.target.closest('.sats-spil')) placeBet(game.id, stake, tier);
    else if (event.target.closest('.sats-vej')) closePanel(gamePanel, playButton, true);
  });
  minus.addEventListener('click', () => {
    stake--;
    refreshView();
  });
  plus.addEventListener('click', () => {
    stake++;
    refreshView();
  });
  choices.addEventListener('change', event => {
    tier = +event.target.value;
    refreshView();
  });
  gamePanel.addEventListener(
    'cancel',
    event => {
      if (!onBetView()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeBet(document.activeElement?.matches(':focus-visible') === true);
    },
    true,
  );
  gamePanel.addEventListener('close', () => {
    gamePanel.classList.remove('paa-sats', 'fra-sats');
    gamePanel.setAttribute('aria-labelledby', 'spil-h');
    dropPending();
  });
  document.addEventListener('ost:skift', () => {
    if (!gamePanel.open) return;
    refreshBank();
    if (onBetView()) refreshView();
  });

  return function refresh() {
    dropPending();
    gamePanel.classList.remove('paa-sats', 'fra-sats');
    gamePanel.setAttribute('aria-labelledby', 'spil-h');
    refreshBank();
  };
}
