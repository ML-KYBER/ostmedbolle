const byId = id => document.getElementById(id);

const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

export const drawSvg = (tag, attributes, ...children) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
};

const linkTo = ([label, href]) => {
  const link = element('a', 'knap lille', label);
  link.href = href;
  if (link.origin !== location.origin) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  return link;
};

export const createPlaceCard = ({ slug, name, where, closed, facts, links }, heading = 'h3') => {
  const card = element('li', 'fald-kort'),
    place = element('p', 'fald-sted', where),
    row = element('p', 'links');
  card.id = `n-${slug}`;
  card.tabIndex = -1;
  if (closed) place.append(element('span', 'lukket-maerke', 'Lukket'));
  row.append(...links.map(linkTo));
  card.append(element(heading, '', name), place, element('p', 'fald-fakta', facts), row);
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
