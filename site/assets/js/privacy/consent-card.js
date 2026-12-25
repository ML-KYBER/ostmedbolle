const SVG_NS = 'http://www.w3.org/2000/svg';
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

function setAll(element, attributes) {
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

function el(tag, attributes, text = '') {
  const element = setAll(document.createElement(tag), attributes);
  if (text) element.textContent = text;
  return element;
}

const drawing = (tag, attributes) => setAll(document.createElementNS(SVG_NS, tag), attributes);

function cookieIcon() {
  const svg = drawing('svg', { viewBox: '0 0 24 24' });
  svg.append(drawing('path', { d: COOKIE }));
  for (const [cx, cy] of CRUMBS)
    svg.append(drawing('circle', { cx, cy, r: 1, fill: 'currentColor', stroke: 'none' }));
  return svg;
}

export function loadStyle() {
  styled ??= new Promise(resolve => {
    const link = el('link', { rel: 'stylesheet', href: '/assets/css/samtykke.css?v=3' });
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
    document.head.append(link);
  });
  return styled;
}

const answerButton = (valg, label) =>
  el('button', { type: 'button', class: 'samtykke-valg', 'data-valg': valg }, label);

export function createConsentCard(page) {
  const card = el('section', {
    class: 'samtykke',
    'aria-labelledby': 'samtykke-titel',
    'data-side': page ?? '',
    tabindex: '-1',
    hidden: '',
  });
  const status = el('p', { class: 'samtykke-status', hidden: '' });
  const buttons = el('div', { class: 'samtykke-knapper' });
  buttons.append(answerButton('ja', consentWords.yes), answerButton('nej', consentWords.no));
  const more = el('a', { class: 'samtykke-mere', href: consentWords.href }, consentWords.more);
  const closer = el(
    'button',
    { type: 'button', class: 'samtykke-luk', 'aria-label': 'Luk', hidden: '' },
    '×',
  );
  const foot = el('div', { class: 'samtykke-fod' });
  foot.append(more);
  const sheet = el('div', { class: 'samtykke-kort' });
  sheet.append(
    el('h2', { id: 'samtykke-titel' }, consentWords.heading),
    el('p', { class: 'samtykke-tekst' }, consentWords.body),
    status,
    foot,
    buttons,
  );
  const badge = el('i', { class: 'samtykke-maerke', 'aria-hidden': 'true' });
  badge.append(cookieIcon());
  card.append(sheet, badge, closer);
  return { card, status, buttons, more, closer };
}
