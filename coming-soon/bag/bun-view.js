import { browning } from './bake-rules.js';
import { BUTTERS, CHEESES, CUTS, DOUGHS, TOPPINGS } from './bake-options.js';

export const modelParams = (choices, { amount, proof, thickness }) => ({
  doughId: DOUGHS[choices.dough].id,
  proof,
  amount,
  cutId: CUTS[choices.cut].id,
  butterId: BUTTERS[choices.butter].id,
  cheeseId: CHEESES[choices.cheese].id,
  thickness,
  toppingId: TOPPINGS[choices.topping].id,
});

export const targetValues = choices => ({
  amount: browning(choices),
  proof: choices.proof,
  thickness: choices.thickness,
});

export const describeBun = choices =>
  `Bolle: ${DOUGHS[choices.dough].label.toLowerCase()}, ${CUTS[choices.cut].label.toLowerCase()}, ` +
  `${choices.butter ? `${BUTTERS[choices.butter].label.toLowerCase()} smør` : 'uden smør'}, ` +
  `${CHEESES[choices.cheese].label.toLowerCase()} ost` +
  `${choices.topping ? ` og ${TOPPINGS[choices.topping].label.toLowerCase()}` : ''}`;
