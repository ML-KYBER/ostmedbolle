import { capitalise, joinWithAnd, oneDecimal, wholeNumber } from '../assets/js/core/text.js';
import { WEEKDAYS } from '../assets/js/core/day.js';

// Each row is a label, a value and whether it takes the whole width of the card.
export const summaryRows = facts => [
  ['Boller med ost', wholeNumber(facts.count)],
  ['Kroner', `${wholeNumber(Math.floor(facts.spent))} kr.`],
  ['Bollebydelen', facts.towns[0][0]],
  ['Bolledagen', capitalise(WEEKDAYS[facts.favouriteDay])],
  ['Yndlingsosten', facts.cheeses[0][0], true],
  [
    'Den bedste bolle',
    `${joinWithAnd(facts.best.map(visit => visit.navn))}, ${oneDecimal(facts.top)}`,
    true,
  ],
  ...(facts.quizType?.typeNavn ? [['Din bolletype', facts.quizType.typeNavn, true]] : []),
];
