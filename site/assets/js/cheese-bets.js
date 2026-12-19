import { gameButtons, gameOverEl, gamePanel, pauseMenu } from './dom.js';
import { addCheese, cheeseBank, spendCheese } from './cheese-bank.js';
import {
  BET_GAMES,
  MAX_STAKE,
  TIERS,
  rememberScore,
  stakeLimit,
  targetsFor,
} from './cheese-targets.js';

const WAIT = 10000;

let pending = null;
let bet = null;
let starting = false;
let resultLine = null;
let pauseLine = null;
let cave = null;

const cheeses = count => `${count} ${count === 1 ? 'ost' : 'oste'}`;

const makeLine = (className, parent, before) => {
  const line = document.createElement('p');
  line.className = className;
  line.hidden = true;
  parent.insertBefore(line, before);
  return line;
};

const showLines = () => {
  pauseLine.hidden = !(bet && !bet.done);
  if (!bet || !bet.done) resultLine.hidden = true;
};

export function placeBet(id, stake, tierIndex) {
  const amount = Math.min(Math.floor(stake), stakeLimit(cheeseBank()));
  const row = gameButtons.find(button => button.dataset.spil === id);
  if (!BET_GAMES.includes(id) || !row || !TIERS[tierIndex] || !(amount >= 1)) return false;
  pending = {
    id,
    stake: amount,
    factor: TIERS[tierIndex].factor,
    target: targetsFor(id)[tierIndex],
    at: Date.now(),
    done: false,
  };
  starting = true;
  row.click();
  starting = false;
  return true;
}

export const dropPending = () => {
  pending = null;
};

const begin = id => {
  bet = null;
  const wanted = pending;
  pending = null;
  if (!wanted || wanted.id !== id || Date.now() - wanted.at > WAIT) return;
  if (wanted.stake > MAX_STAKE || !spendCheese(wanted.stake)) return;
  bet = wanted;
};

const settle = (id, score) => {
  if (!bet || bet.done || bet.id !== id) return;
  bet.done = true;
  const payout = bet.stake * bet.factor;
  if (score > bet.target) {
    addCheese(payout, 'sats');
    resultLine.textContent = `Du nåede ${score} og slog målet på ${bet.target}. Du vinder ${cheeses(payout)}.`;
  } else {
    resultLine.textContent = `Du nåede ${score}. Målet var over ${bet.target}, så indsatsen er væk.`;
  }
  resultLine.hidden = false;
  pauseLine.hidden = true;
};

const showCave = () => {
  const gained = cheeseBank() - cave.from;
  resultLine.textContent = `Du samlede ${cheeses(gained)}.`;
  resultLine.hidden = gained < 1;
};

export function setupBets() {
  resultLine = makeLine(
    'sats-svar',
    gameOverEl.querySelector('.card'),
    gameOverEl.querySelector('.best'),
  );
  pauseLine = makeLine(
    'sats-pause',
    pauseMenu.querySelector('.card'),
    pauseMenu.querySelector('.actions'),
  );
  pauseLine.textContent = 'Afslutter du nu, er indsatsen tabt.';
  gamePanel.addEventListener(
    'click',
    event => {
      if (!starting && event.target.closest('.gm')) pending = null;
    },
    true,
  );
  document.addEventListener('spil:start', event => {
    resultLine.hidden = true;
    begin(event.detail.id);
    cave = event.detail.id === 'flugt' ? { from: cheeseBank(), over: false } : null;
    showLines();
  });
  document.addEventListener('spil:slut', event => {
    const { id, score } = event.detail;
    if (id === 'flugt' && cave) {
      cave.over = true;
      showCave();
    }
    if (!BET_GAMES.includes(id)) return;
    settle(id, score);
    rememberScore(id, score);
  });
  document.addEventListener('ost:skift', () => {
    if (cave && cave.over) showCave();
  });
  document.addEventListener('spil:forlad', () => {
    bet = null;
    cave = null;
    resultLine.hidden = true;
    showLines();
  });
}
