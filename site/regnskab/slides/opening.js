import { make } from '../../assets/js/core/elements.js';
import { longDate, oneDecimal, wholeNumber } from '../../assets/js/core/text.js';
import { counter } from '../counters.js';
import { animateIn, animated, decoration, sentence } from '../elements.js';

const start = (facts, actions) => {
  const button = make('button', 'start-knap', 'Tryk for at starte');
  button.type = 'button';
  button.addEventListener('click', () => actions.start());
  return [
    decoration(1, -5, 9, 26, -12, 6),
    decoration(4, -8, 91, 30, 10, 8),
    decoration(5, 66, 76, 32, -8, 7),
    animated('p', 'lille', 'Bolle med Ost præsenterer', 0),
    animated('h1', 'stor', 'Bolle-', 1, -3),
    animated('p', 'stor lang', 'regnskabet', 1.4, -3),
    animated('p', 'tekst', `5 år med boller med ost, ${facts.firstYear} til ${facts.lastYear}`, 2),
    animateIn(button, 3),
    animated('p', 'note', 'Med lyd: Ti ud af ti', 3.4),
  ];
};

const beginning = ({ first, again }) => {
  const later = again ? ` Da de kom igen, fik den ${oneDecimal(again.bmo)}.` : '';
  return [
    decoration(first.bun, 60, 76, 36, 8, 7),
    animated('p', 'lille', 'Det hele startede', 0),
    animated('p', 'stor mellem', longDate(first.dato), 1, -2),
    sentence(2, 'hos ', [first.navn], `, ${first.by}.`),
    animated('p', 'note', `Bollen fik ${oneDecimal(first.bmo)}.${later}`, 3),
  ];
};

const count = facts => [
  decoration(2, 66, 14, 30, -14, 6),
  decoration(3, -6, 78, 34, 12, 8),
  animated('p', 'lille', 'Siden da er det blevet til', 0),
  counter('stor', facts.count, wholeNumber, 1, -2),
  animated('p', 'titel', 'boller med ost', 2),
  animated('p', 'note', `På ${facts.placeCount} steder i ${facts.countries} lande.`, 3),
];

const money = ({ spent, spentOnEverything, priced }) => {
  const oere = Math.round((spent % 1) * 100);
  return [
    animated('p', 'lille', 'Det har kostet', 0),
    counter(
      'stor mellem',
      Math.floor(spent),
      value => `${wholeNumber(Math.floor(value))} kr.`,
      1,
      -2,
    ),
    animated(
      'p',
      'tekst',
      `${oere ? `og ${oere} øre, ` : ''}for de ${priced.length} boller, hvor prisen er kendt.`,
      2,
    ),
    animated(
      'p',
      'note',
      `Med kaffe og noget sødt blev det til ${wholeNumber(spentOnEverything)} kr.`,
      3,
    ),
  ];
};

export const openingSlides = [
  { name: 'Start', background: '#FF632C', colour: '#2B1D14', build: start },
  {
    name: 'Begyndelsen',
    background: '#FFB43F',
    colour: '#2B1D14',
    duration: 6500,
    build: beginning,
  },
  { name: 'Antal', background: '#FF632C', colour: '#2B1D14', duration: 6000, build: count },
  { name: 'Kroner', background: '#2B1D14', colour: '#FFB43F', duration: 7000, build: money },
];
