import { make } from '../../assets/js/core/elements.js';
import { symbolUse } from '../game/art.js';
import { byId } from './elements.js';

const SIXES = [
  ['ost', 'seks-ost'],
  ['smoer', 'seks-smor'],
  ['hvede', 'seks-bolle'],
];

export const createCounter = () => {
  const bank = byId('ost-tal'),
    chip = byId('ost-chip'),
    sixes = byId('sekstaller');
  let shownBank = null,
    counting = 0;

  const settle = target => {
    cancelAnimationFrame(counting);
    if (shownBank === null || shownBank === target) {
      shownBank = target;
      bank.textContent = String(target);
      return;
    }
    const from = shownBank,
      start = performance.now(),
      long = Math.min(900, 220 + Math.abs(target - from) * 26);
    const tick = now => {
      const share = Math.min(1, (now - start) / long);
      shownBank = Math.round(from + (target - from) * share);
      bank.textContent = String(shownBank);
      if (share < 1) counting = requestAnimationFrame(tick);
    };
    counting = requestAnimationFrame(tick);
  };

  return {
    setBank(value) {
      settle(value);
      chip.setAttribute('aria-label', `${value} oste. Opslagstavlen`);
    },
    setSixes(have) {
      if (sixes.childElementCount !== SIXES.length)
        sixes.replaceChildren(
          ...SIXES.map(([id, drawing]) => {
            const spot = make('i', 'seks');
            spot.dataset.sted = id;
            spot.append(symbolUse('ting', drawing));
            return spot;
          }),
        );
      for (const spot of sixes.children)
        spot.classList.toggle('har', have.includes(spot.dataset.sted));
    },
    pop(count) {
      const pop = make('b', 'pop', `+${count}`);
      chip.append(pop);
      pop.addEventListener('animationend', () => pop.remove());
      setTimeout(() => pop.remove(), 1200);
      chip.classList.remove('hop');
      chip.getBoundingClientRect();
      chip.classList.add('hop');
    },
  };
};
