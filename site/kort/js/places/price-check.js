import { median } from '../../../assets/js/core/numbers.js';
import { oneDecimal } from '../../../assets/js/core/text.js';
import { steder } from './place-data.js';
import { priceVerdict, pricedVisits } from '../../../indeks/visits.js';
import { senesteMaaned } from '../../../indeks/data.js';
import { areaOf, distanceInMeters } from './places.js';
import { actions } from '../core/state.js';
import {
  createButton,
  createElement,
  createSvgElement,
  formatDistance,
  formatPrice,
  reducedMotion,
} from '../core/helpers.js';

const LOW = 15;
const HIGH = 100;
const WIDTH = 300;
const HEIGHT = 104;
const BASE = 84;
const TOP = 18;
const NEARBY_METRES = 2000;

let visits = null;
const allVisits = () => (visits ??= pricedVisits(steder));

const shortNumber = value => {
  if (Number.isInteger(value)) return value;
  return Number.isInteger(value * 2) ? oneDecimal(value) : Math.round(value);
};

const priceText = value => `${shortNumber(value)} kr.`;

const bold = text => createElement('b', null, text);

const monthText = month =>
  new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1),
  ).toLocaleDateString('da-DK', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const summary = result => {
  const { n, price, below, above, verdictText } = result;
  const line = createElement('p', 'pris-dom');
  if (!below || !above)
    line.append(
      'Ingen af de ',
      bold(String(n)),
      ` boller, Bolle med Ost har betalt for, var ${below ? 'dyrere' : 'billigere'} end ${formatPrice(price)} ${verdictText}`,
    );
  else
    line.append(
      `Af ${n} boller, Bolle med Ost har betalt for, var `,
      bold(`${result.cheaperPct}\u00a0%`),
      ' billigere og ',
      bold(`${result.dearerPct}\u00a0%`),
      ` dyrere end ${formatPrice(price)} ${verdictText}`,
    );
  return line;
};

const note = result => {
  const line = createElement('p', 'pris-dom');
  const text = [`Tallene er usikre med ± ${result.margin} procentpoint.`];
  if (result.month < senesteMaaned)
    text.push(`Alle priser er regnet om til prisniveauet i ${monthText(result.month)}.`);
  line.append(createElement('small', null, text.join(' ')));
  return line;
};

const sideOf = (value, price) => {
  if (value === price) return 'her';
  return value < price ? 'under' : 'over';
};

const chart = result => {
  const { price, prices } = result;
  const slots = HIGH - LOW + 1;
  const slot = WIDTH / slots;
  const counts = new Array(slots).fill(0);
  const x = value => (Math.min(HIGH, Math.max(LOW, value)) - LOW + 0.5) * slot;
  const rounded = Math.round(price);
  for (const p of prices) counts[Math.min(HIGH, Math.max(LOW, Math.round(p))) - LOW]++;
  const tallest = Math.max(...counts);
  const barHeight = count => Math.max(2, (count / tallest) * (BASE - TOP - 4));
  const svg = createSvgElement('svg', {
    class: 'pris-graf',
    viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
    role: 'img',
    'aria-label': `Alle ${prices.length} priser fra ${priceText(Math.min(...prices))} til ${priceText(Math.max(...prices))}, med ${formatPrice(price)} markeret`,
  });
  counts.forEach((count, i) => {
    if (!count) return;
    const value = LOW + i;
    const height = barHeight(count);
    const left = i * slot + 0.5;
    const width = slot - 1;
    const top = BASE - height;
    const radius = Math.min(1.2, width / 2);
    svg.append(
      createSvgElement('path', {
        class: `soejle ${sideOf(value, rounded)}`,
        d: `M${left} ${BASE}V${top + radius}Q${left} ${top} ${left + radius} ${top}H${left + width - radius}Q${left + width} ${top} ${left + width} ${top + radius}V${BASE}Z`,
      }),
    );
  });
  svg.append(createSvgElement('line', { class: 'gitter', x1: 0, x2: WIDTH, y1: BASE, y2: BASE }));
  for (const tick of [20, 40, 60, 80, 100]) {
    const label = createSvgElement('text', {
      class: 'akse',
      x: Math.min(WIDTH, x(tick)),
      y: HEIGHT - 4,
      'text-anchor': tick === HIGH ? 'end' : 'middle',
    });
    label.textContent = `${tick} kr.`;
    svg.append(label);
  }
  const mark = x(price);
  const label = createSvgElement('text', {
    class: 'her-tekst',
    x: Math.min(WIDTH - 22, Math.max(22, mark)),
    y: 11,
    'text-anchor': 'middle',
  });
  label.textContent = formatPrice(price);
  svg.append(
    createSvgElement('line', {
      class: 'her-linje',
      x1: mark,
      x2: mark,
      y1: 15,
      y2: Math.max(16, BASE - barHeight(counts[rounded - LOW] ?? 0) - 3),
    }),
    label,
  );
  return svg;
};

const legend = () => {
  const list = createElement('ul', 'pris-forklaring');
  for (const [className, text] of [
    ['under', 'Billigere'],
    ['her', 'Samme pris'],
    ['over', 'Dyrere'],
  ]) {
    const item = createElement('li');
    item.append(createElement('i', className), text);
    list.append(item);
  }
  return list;
};

const typicalPrices = (area, all) => {
  const list = createElement('dl', 'pris-tal');
  const cell = (label, value) => {
    const row = createElement('div');
    row.append(createElement('dt', null, label), createElement('dd', null, priceText(value)));
    list.append(row);
  };
  cell('Alle steder', median(all.map(v => v.pris)));
  const local = all.filter(v => v.omr === area).map(v => v.pris);
  if (area && local.length >= 3) cell(area, median(local));
  return [createElement('h3', null, 'Typisk pris'), list];
};

const differenceText = difference => {
  if (difference < 0) return `${-difference} kr. billigere`;
  return difference > 0 ? `${difference} kr. dyrere` : 'Samme pris';
};

const nearbyList = (index, price) => {
  const place = steder[index];
  const near = steder
    .map((other, i) => ({
      i,
      other,
      price: other.besog[0].pris,
      metres: distanceInMeters(place, other),
    }))
    .filter(
      item =>
        item.i !== index &&
        item.price != null &&
        !item.other.lukket &&
        item.metres <= NEARBY_METRES,
    )
    .sort((a, b) => a.metres - b.metres)
    .slice(0, 3);
  if (!near.length) return [];
  const list = createElement('ul', 'pris-naer');
  for (const item of near) {
    const row = createElement('li');
    const left = createElement('div');
    const right = createElement('div');
    const name = createButton('pris-sted', item.other.navn);
    name.addEventListener('click', e => actions.openPlace(item.i, true, e.detail === 0));
    left.append(name, createElement('small', null, formatDistance(item.metres)));
    right.append(
      createElement('b', null, formatPrice(item.price)),
      createElement('small', null, differenceText(Math.round(item.price - price))),
    );
    row.append(left, right);
    list.append(row);
  }
  return [createElement('h3', null, 'I nærheden'), list];
};

const panelContent = (index, price) => {
  const all = allVisits();
  const result = priceVerdict(price, all, { month: steder[index].besog[0].dato.slice(0, 7) });
  const area = areaOf(steder[index]);
  const overview = createElement('div', 'pris-del');
  const compare = createElement('div', 'pris-del');
  overview.append(summary(result), note(result), chart(result), legend());
  compare.append(...typicalPrices(area, all), ...nearbyList(index, price));
  const more = createElement('a', 'pris-mere', 'Mere i Bolleindekset');
  more.href = `/indeks/?pris=${Math.round(price)}#tjek`;
  more.target = '_top';
  compare.append(more);
  const inner = createElement('div', 'pris-tjek-ind');
  inner.append(overview, compare);
  return [inner];
};

const slide = (panel, open) => {
  for (const running of panel.getAnimations()) running.cancel();
  panel.hidden = false;
  const frames = [
    { height: '0px', opacity: 0 },
    { height: `${panel.offsetHeight}px`, opacity: 1 },
  ];
  panel.style.overflow = 'clip';
  const run = panel.animate(open ? frames : frames.reverse(), {
    duration: 280,
    easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
  });
  run.onfinish = () => {
    panel.style.overflow = '';
    if (!open) panel.hidden = true;
  };
};

export const priceCheck = (index, price) => {
  const button = createButton('ig alt pris-knap', 'Tjek prisen');
  const panel = createElement('div', 'pris-tjek');
  panel.id = 'pris-tjek';
  panel.hidden = true;
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', panel.id);
  const toggle = (open, animate) => {
    if (open && !panel.childElementCount) panel.append(...panelContent(index, price));
    button.setAttribute('aria-expanded', String(open));
    if (animate && !reducedMotion.matches) slide(panel, open);
    else panel.hidden = !open;
  };
  button.addEventListener('click', () => toggle(panel.hidden, true));
  return { button, panel, open: () => toggle(true, false) };
};
