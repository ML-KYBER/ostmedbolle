import { linkedNiche } from './deep-link.js';
import { cheeseText, dateText, gradeText, priceText } from './page-text.js';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#2b1d14';

const byId = id => document.getElementById(id);

const draw = (tag, attrs, ...children) => {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
};

const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

const towerDrawing = niches => {
  const lined = { stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' },
    svg = draw('svg', {
      viewBox: '0 0 220 400',
      role: 'img',
      'aria-label': 'Tegning af Bolletårnet med en rampe op langs væggen',
    }),
    turns = 7,
    ramp = [];
  for (let turn = 0; turn < turns; turn++) {
    const y = 360 - turn * 46;
    ramp.push(`M38 ${y}L182 ${y - 23}L38 ${y - 46}`);
  }
  svg.append(
    draw('rect', { x: 30, y: 40, width: 160, height: 330, fill: '#fff9ee', ...lined }),
    draw('rect', { x: 22, y: 28, width: 176, height: 16, rx: 3, fill: '#c0663a', ...lined }),
    draw('path', {
      d: ramp.join(''),
      fill: 'none',
      stroke: '#e2b878',
      'stroke-width': 9,
      'stroke-linecap': 'round',
    }),
    draw('path', { d: ramp.join(''), fill: 'none', ...lined, 'stroke-width': 2 }),
    draw('path', { d: 'M96 370v-30a14 14 0 0 1 28 0v30z', fill: '#7a4a2a', ...lined }),
  );
  const count = Math.min(niches.length, 14);
  for (let i = 0; i < count; i++) {
    const turn = Math.floor(i / 2),
      y = 346 - turn * 46 - (i % 2 ? 22 : 0),
      x = i % 2 ? 150 : 70;
    svg.append(
      draw('ellipse', { cx: x, cy: y, rx: 9, ry: 7, fill: '#a05a2d', ...lined, 'stroke-width': 2 }),
    );
  }
  return svg;
};

const linkOf = (label, href, external) => {
  const link = element('a', 'knap lille', label);
  link.href = href;
  if (external) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  return link;
};

const cardOf = niche => {
  const item = element('li', 'fald-kort'),
    facts = element('p', 'fald-fakta');
  item.id = `n-${niche.slug}`;
  item.tabIndex = -1;
  const price = priceText(niche.price).replace(/\.?$/, '.');
  facts.textContent = `Bolle ${gradeText(niche.bun)}, smør ${gradeText(niche.butter)}, ost ${gradeText(niche.cheese)}. Ost: ${cheeseText(niche)}. Pris: ${price} Besøgt ${dateText(niche.date)}.`;
  const heading = element('h3', '', niche.name),
    where = element('p', 'fald-sted', `${niche.area}, BMO-score ${gradeText(niche.total)}`),
    links = element('p', 'links');
  if (niche.closed) where.append(element('span', 'lukket-maerke', 'Lukket'));
  links.append(
    linkOf('Se på kortet', `/kort/#${niche.slug}`),
    linkOf('Se i galaksen', `/galaksen/#${niche.slug}`),
  );
  if (niche.link) links.append(linkOf('Anmeldelsen', niche.link, true));
  item.append(heading, where, facts, links);
  return item;
};

const fill = niches => {
  if (byId('fald-liste').childElementCount) return;
  byId('fald-taarn').append(towerDrawing(niches));
  byId('fald-liste').append(...niches.map(cardOf));
};

export const showFallback = niches => {
  for (const id of ['taarn', 'bund', 'sidekant', 'alle']) if (byId(id)) byId(id).hidden = true;
  document.body.classList.add('uden-webgl-krop');
  fill(niches);
  byId('uden-webgl').hidden = false;
  byId('sog').hidden = true;
  const linked = linkedNiche(niches);
  if (linked) {
    const card = byId(`n-${linked.slug}`);
    card.scrollIntoView();
    card.focus({ preventScroll: true });
  }
};

export const showPlacesUnderMessage = niches => {
  fill(niches);
  document.body.classList.add('uden-webgl-krop', 'tabt-liste');
  byId('uden-webgl').hidden = false;
};

export const hidePlacesUnderMessage = () => {
  document.body.classList.remove('uden-webgl-krop', 'tabt-liste');
  byId('uden-webgl').hidden = true;
};
