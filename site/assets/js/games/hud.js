import { comboEl, livesEl, statEl } from '../front/dom.js';
import { state } from '../front/state.js';

export function setLives(count) {
  const slots = Math.max(3, count);
  while (livesEl.children.length < slots) livesEl.append(document.createElement('i'));
  while (livesEl.children.length > slots) livesEl.lastElementChild.remove();
  [...livesEl.children].forEach((el, i) => el.classList.toggle('lost', i >= count));
  livesEl.setAttribute('aria-label', `${count} liv tilbage`);
}

export function shakeLives() {
  livesEl.classList.remove('hit');
  void livesEl.offsetWidth;
  livesEl.classList.add('hit');
}

export function showStat(text, warn) {
  statEl.hidden = !text;
  statEl.textContent = text || '';
  statEl.classList.toggle('warn', !!warn);
}

export function updateCombo() {
  comboEl.hidden = !(state.gameId === 'fang' && state.game?.game?.streak >= 10);
}
