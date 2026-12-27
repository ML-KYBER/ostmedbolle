import { addStylesheet, makeHtml, makeSvg } from '../core/elements.js';

const COOKIE =
  'M20.4 12.6A8.5 8.5 0 1 1 11.4 3.6a3 3 0 0 0 3.4 3.4 3 3 0 0 0 3.6 3.6 2.4 2.4 0 0 0 2 2z';
const CRUMBS = [
  [8.8, 10.2],
  [14.6, 14.6],
  [9.4, 15.6],
];

export const consentWords = {
  heading: 'Må vi tælle med?',
  body: 'Vi vil gerne vide, hvor mange der kigger forbi, hvor de kommer fra, og hvad de bruger på siden, for eksempel kortet og spillene. Det bliver kun til tal, som kun holdet bag siden kan læse, og ingen andre får dem. Du kan altid ændre dit valg under Cookies og statistik.',
  yes: 'Ja tak',
  no: 'Nej tak',
  more: 'Læs mere',
  href: '/#cookies',
};

let styled = null;

function cookieIcon() {
  const svg = makeSvg('svg', { viewBox: '0 0 24 24' });
  svg.append(makeSvg('path', { d: COOKIE }));
  for (const [cx, cy] of CRUMBS)
    svg.append(makeSvg('circle', { cx, cy, r: 1, fill: 'currentColor', stroke: 'none' }));
  return svg;
}

export function loadStyle() {
  styled ??= addStylesheet('/assets/css/privacy/consent.css').catch(() => {});
  return styled;
}

const answerButton = (answer, label) =>
  makeHtml('button', { type: 'button', class: 'samtykke-valg', 'data-valg': answer }, label);

export function createConsentCard(page) {
  const card = makeHtml('section', {
    class: 'samtykke',
    'aria-labelledby': 'samtykke-titel',
    'data-side': page ?? '',
    tabindex: '-1',
    hidden: '',
  });
  const status = makeHtml('p', { class: 'samtykke-status', role: 'status', hidden: '' });
  const buttons = makeHtml('div', { class: 'samtykke-knapper' });
  buttons.append(answerButton('ja', consentWords.yes), answerButton('nej', consentWords.no));
  const more = makeHtml(
    'a',
    { class: 'samtykke-mere', href: consentWords.href },
    consentWords.more,
  );
  const closer = makeHtml(
    'button',
    { type: 'button', class: 'samtykke-luk', 'aria-label': 'Luk', hidden: '' },
    '×',
  );
  const foot = makeHtml('div', { class: 'samtykke-fod' });
  foot.append(more);
  const sheet = makeHtml('div', { class: 'samtykke-kort' });
  sheet.append(
    makeHtml('h2', { id: 'samtykke-titel' }, consentWords.heading),
    makeHtml('p', { class: 'samtykke-tekst' }, consentWords.body),
    status,
    foot,
    buttons,
  );
  const badge = makeHtml('i', { class: 'samtykke-maerke', 'aria-hidden': 'true' });
  badge.append(cookieIcon());
  card.append(sheet, badge, closer);
  return { card, status, buttons, more, closer };
}
