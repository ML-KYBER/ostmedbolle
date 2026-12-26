import { make } from '../core/elements.js';

const byId = id => document.getElementById(id);

const linkTo = ([label, href]) => {
  const link = make('a', 'knap lille', label);
  link.href = href;
  if (link.origin !== location.origin) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  return link;
};

export const createPlaceCard = ({ slug, name, where, closed, facts, links }, heading = 'h3') => {
  const card = make('li', 'fald-kort'),
    place = make('p', 'fald-sted', where),
    row = make('p', 'links');
  card.id = `n-${slug}`;
  card.tabIndex = -1;
  if (closed) place.append(make('span', 'lukket-maerke', 'Lukket'));
  row.append(...links.map(linkTo));
  card.append(make(heading, '', name), place, make('p', 'fald-fakta', facts), row);
  return card;
};

export const showListPage = (hidden, slug) => {
  const list = byId('uden-webgl');
  for (const id of hidden) byId(id).hidden = true;
  document.body.classList.add('uden-webgl-krop');
  list.append(document.querySelector('.fod'));
  list.setAttribute('role', 'main');
  list.hidden = false;
  const card = slug && byId(`n-${slug}`);
  if (!card) return;
  card.scrollIntoView();
  card.focus({ preventScroll: true });
};

export const showListUnderMessage = on => {
  for (const name of ['uden-webgl-krop', 'tabt-liste']) document.body.classList.toggle(name, on);
  byId('uden-webgl').hidden = !on;
};
