import { BUTTERS, CHEESES, CUTS, DOUGHS, TOPPINGS, proofText, ovenText } from './bake-options.js';
import { browning } from './bake-rules.js';

export const MADE_ORDER = ['dough', 'proofed', 'baked', 'cut', 'buttered', 'cheesed', 'topped'];

const lower = option => option.label.toLowerCase();

export const describeBun = (bake, made = 'topped') => {
  const stage = MADE_ORDER.indexOf(made);
  const parts = [`dej af ${lower(DOUGHS[bake.dough])}`];
  if (stage >= 1) parts.push(`hævet i ${proofText(bake.proof)}`);
  if (stage >= 2) parts.push(`bagt ved ${ovenText(bake.temp, bake.minutes)}`);
  if (stage >= 3) parts.push(lower(CUTS[bake.cut]));
  if (stage >= 4) parts.push(bake.butter ? `${lower(BUTTERS[bake.butter])} smør` : 'uden smør');
  if (stage >= 5) parts.push(`${lower(CHEESES[bake.cheese])} ost i ${bake.thickness} mm`);
  if (stage >= 6 && bake.topping) parts.push(lower(TOPPINGS[bake.topping]));
  return `Bollen: ${parts.join(', ')}.`;
};

export const drawnParams = (bake, made) => {
  const stage = MADE_ORDER.indexOf(made);
  return {
    doughId: DOUGHS[bake.dough].id,
    proof: stage >= 1 ? bake.proof : 0,
    amount: stage >= 2 ? browning(bake) : 0,
    cutId: stage >= 3 ? CUTS[bake.cut].id : 'hel',
    butterId: stage >= 4 ? BUTTERS[bake.butter].id : 'nej',
    cheeseId: CHEESES[bake.cheese].id,
    thickness: stage >= 5 ? bake.thickness : 0,
    toppingId: stage >= 6 ? TOPPINGS[bake.topping].id : 'ingen',
  };
};
