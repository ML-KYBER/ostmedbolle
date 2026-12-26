import { gameButtons, gamePanel, playButton } from '../front/dom.js';
import { make } from '../core/elements.js';
import { createCardViews } from '../front/card-views.js';
import { closePanel } from '../front/menus.js';
import { setupHighscoreView } from '../scores/highscore-view.js';
import { clamp } from '../core/numbers.js';
import { cheeseBank } from './bank.js';
import { addBetButton, cheeseSlice, makeBetView } from './bet-parts.js';
import { dropPending, placeBet } from './bets.js';
import { BET_GAMES, START_STAKE, TIERS, stakeLimit, targetsFor } from './targets.js';
import { cheeses } from './words.js';

const NO_CHEESE =
  'Ingen ost endnu. Den hænger over gaden, og der er mere i Afgrunden bag Skyggeborgen.';

const gameRow = id => gameButtons.find(row => row.dataset.spil === id);
const gameName = id => gameRow(id).querySelector('b').textContent;

const createBankLine = () => {
  const line = make('p', 'sats-bank');
  const count = make('span', '');
  return {
    line,
    show(bank) {
      line.classList.toggle('tom', bank <= 0);
      if (bank > 0) {
        count.textContent = `Din ost: ${bank}`;
        if (count.parentNode !== line) line.replaceChildren(cheeseSlice(), count);
        return;
      }
      const way = make('a', 'btn alt sats-vej', 'Vis vej');
      way.href = '#bolleflugten';
      line.replaceChildren(make('span', 'sats-tom', NO_CHEESE), way);
    },
  };
};

export function setupMenu() {
  const card = gamePanel.querySelector('.card');
  const list = card.querySelector('ol');
  const bankLine = createBankLine();
  card.querySelector('.spil-rod').prepend(bankLine.line);
  const betButtons = gameButtons
    .filter(row => BET_GAMES.includes(row.dataset.spil))
    .map(addBetButton);

  const { view, heading, minus, count, plus, choices, options, outcome, go } = makeBetView();
  card.append(view);
  const views = createCardViews(gamePanel, card, list, 'spil-h');
  views.add('sats', view, 'sats-h');
  setupHighscoreView(views);

  let game = null;
  let stake = 1;
  let tier = 0;

  const refreshBank = () => {
    const bank = cheeseBank();
    bankLine.show(bank);
    for (const button of betButtons) {
      button.hidden = bank < 1;
      button.setAttribute('aria-label', `Sats ost på ${gameName(button.dataset.spil)}`);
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
    const targets = game ? targetsFor(game) : [];
    options.forEach((option, index) => {
      option.input.checked = index === tier;
      option.target.textContent = `over ${targets[index] ?? ''}`;
    });
    outcome.textContent = `Vinder du, får du ${cheeses(stake * TIERS[tier].factor)}.`;
    go.disabled = max < 1;
  };

  const openBet = (id, byKeyboard, from) => {
    game = id;
    stake = START_STAKE;
    tier = 0;
    heading.textContent = `Sats på ${gameName(id)}`;
    refreshView();
    views.open('sats', { from, byKeyboard, focus: options[0].input });
  };

  gamePanel.addEventListener('click', event => {
    const button = event.target.closest('button.sats');
    if (button) openBet(button.dataset.spil, event.detail === 0, button);
    else if (event.target.closest('.sats-tilbage')) views.close(event.detail === 0);
    else if (event.target.closest('.sats-spil')) placeBet(game, stake, tier);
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
  gamePanel.addEventListener('close', dropPending);
  document.addEventListener('cheese:change', () => {
    if (!gamePanel.open) return;
    refreshBank();
    if (views.is('sats')) refreshView();
  });

  return function refresh() {
    dropPending();
    views.reset();
    refreshBank();
  };
}
