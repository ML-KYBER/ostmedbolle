import { cheeseBank } from '../cheese/bank.js';
import { reducedMotion } from '../front/config.js';
import { make } from '../core/elements.js';
import { cheeseSlice } from './pictures.js';

const TICK_MS = 70;
const STEPS = 6;

export function createBankLine(line) {
  const count = make('span', '');
  let shown = null;
  let holding = false;
  let ticking = 0;
  line.replaceChildren(cheeseSlice('sats-ost'), count);

  const show = value => {
    shown = value;
    count.textContent = `Din ost: ${value}`;
  };

  return {
    refresh(bank) {
      if (!holding && shown !== bank) show(bank);
    },
    reset() {
      clearInterval(ticking);
      holding = false;
      show(cheeseBank());
    },
    hold() {
      holding = true;
    },
    letGo() {
      holding = false;
    },
    settle(animate, from) {
      clearInterval(ticking);
      const target = cheeseBank();
      if (!animate || reducedMotion || from === target) {
        holding = false;
        return show(target);
      }
      let step = 0;
      ticking = setInterval(() => {
        step += 1;
        if (step >= STEPS) {
          clearInterval(ticking);
          holding = false;
          return show(cheeseBank());
        }
        show(Math.round(from + ((cheeseBank() - from) * step) / STEPS));
      }, TICK_MS);
    },
  };
}
