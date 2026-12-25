import {
  animateIn,
  animated,
  createElement,
  decoration,
  linkButton,
  sentence,
} from '../elements.js';
import { summaryRows } from '../summary.js';
import { oneDecimal } from '../text.js';

const quizResult = type => [
  animated('p', 'tekst', 'Din bolletype er', 1),
  animated('p', 'titel', type.typeNavn, 1.5, -2),
  animated('p', 'note', type.typeTekst, 2),
  sentence(2.6, 'Din bolle: ', [type.navn], `, ${type.pct} % match.`),
];

const ownFavourite = (ratings, delay) =>
  sentence(
    delay,
    `Du har bedømt ${ratings.length} ${ratings.length === 1 ? 'bolle' : 'boller'}. Din højeste: `,
    [ratings[0].sted.navn],
    `, ${oneDecimal(ratings[0].bmo)}.`,
  );

const missingBun = () => [
  animated('p', 'titel', 'Du mangler din bolle', 1, -2),
  animated(
    'p',
    'note',
    'Tag quizzen og find den bolle med ost, der passer til dig. Eller bedøm en, du selv har spist.',
    2,
  ),
];

const nextSteps = (buttons, type, ratings) => {
  if (!type?.typeNavn) buttons.append(linkButton('Find din bolle', '../kort/#find-din-bolle'));
  if (type?.slug)
    buttons.append(
      linkButton(`Bedøm ${type.navn}`, `../kort/#${type.slug}`, Boolean(!type?.typeNavn)),
    );
  else if (!ratings.length) buttons.append(linkButton('Bedøm en bolle', '../kort/', true));
};

const you = ({ quizType: type, ratings }) => {
  const content = [animated('p', 'lille', 'Og så dig', 0)];
  const buttons = animateIn(createElement('div', 'knaprad'), 4);
  if (type?.typeNavn) content.push(...quizResult(type));
  if (ratings.length) content.push(ownFavourite(ratings, type ? 3.2 : 1));
  if (!type?.typeNavn && !ratings.length) content.push(...missingBun());
  nextSteps(buttons, type, ratings);
  content.push(buttons);
  return [decoration(3, 64, 14, 32, -10, 7), ...content];
};

const summaryCard = facts => {
  const card = animateIn(createElement('div', 'kort-op'), 0, -1.5);
  const header = createElement('header');
  const logo = createElement('img');
  const title = createElement('span');
  logo.src = '../assets/bmo-logo.webp';
  logo.alt = '';
  title.append(
    createElement('b', null, 'Bolleregnskabet'),
    createElement('small', null, `${facts.firstYear} til ${facts.lastYear}`),
  );
  header.append(logo, title);
  card.append(header);
  for (const [label, value, wide] of summaryRows(facts)) {
    const cell = createElement('div', wide ? 'bred' : null);
    cell.append(createElement('small', null, label), createElement('b', null, value));
    card.append(cell);
  }
  return card;
};

const summary = (facts, actions) => {
  const card = summaryCard(facts);
  const buttons = animateIn(createElement('div', 'knaprad'), 1);
  const share = createElement('button', 'knap', 'Del billedet');
  const again = createElement('button', 'knap alt', 'Se igen');
  share.type = again.type = 'button';
  share.addEventListener('click', () => actions.share(share));
  again.addEventListener('click', () => actions.replay());
  buttons.append(share, again, linkButton('Til kortet', '/kort/', true));
  return [card, buttons];
};

export const closingSlides = [
  { name: 'Dig', background: '#FF632C', colour: '#2B1D14', build: you },
  { name: 'Opsummering', background: '#2B1D14', colour: '#FFF9EE', build: summary },
];
