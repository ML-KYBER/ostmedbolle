import { calendarOpen } from '../street/christmas.js';
import { giveFocus } from '../core/quiet-focus.js';

const ENTRIES = [
  ['Forsiden', '/'],
  ['Bollekortet', '/kort/'],
  ['Bollebørsen', '/boersen/'],
  ['Bollegalaksen', '/galaksen/'],
  ['Bolletårnet', '/taarnet/'],
  ['Bollehavet', '/havet/'],
  ...(calendarOpen() ? [['Bollejulekalenderen', '/jul/']] : []),
  ['Bolleindekset', '/indeks/'],
  ['Bolleregnskabet', '/regnskab/'],
  ['Bydelskampen', '/bydel/'],
  ['Bollesimulatoren', '/bag/'],
  ['Bollehoroskopet', '/horoskop/'],
];

const create = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
};

const isCurrent = href =>
  href === '/' ? location.pathname === '/' : location.pathname.startsWith(href);

const buildCard = () => {
  const card = create('nav', 'sm-kort');
  card.id = 'sidemenu';
  card.hidden = true;
  card.setAttribute('aria-label', 'Sider på Bolle med Ost');
  const list = create('ul', 'sm-liste');
  for (const [label, href] of ENTRIES) {
    const item = create('li');
    if (isCurrent(href)) {
      const here = create('span', 'sm-punkt sm-her', label);
      here.setAttribute('aria-current', 'page');
      here.append(create('small', null, 'Her'));
      item.append(here);
    } else {
      const link = create('a', 'sm-punkt', label);
      link.href = href;
      item.append(link);
    }
    list.append(item);
  }
  card.append(list);
  return card;
};

export const setupSiteMenu = () => {
  const root = document.querySelector('.sm');
  const button = root?.querySelector('.sm-knap');
  if (!button) return;
  const card = buildCard();
  root.append(card);
  const isOpen = () => !card.hidden;
  const close = returnFocus => {
    if (!isOpen()) return;
    card.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) giveFocus(button, usedKeyboard);
  };
  let usedKeyboard = false;
  const open = byKeyboard => {
    usedKeyboard = byKeyboard;
    card.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    if (byKeyboard) card.querySelector('a')?.focus();
  };
  button.addEventListener('click', e => (isOpen() ? close(true) : open(e.detail === 0)));
  document.addEventListener('keydown', e => {
    if (e.key === 'Tab' && isOpen()) usedKeyboard = true;
    if (e.key !== 'Escape' || !isOpen()) return;
    e.stopPropagation();
    close(true);
  });
  document.addEventListener('pointerdown', e => {
    if (isOpen() && !root.contains(e.target)) close(false);
  });
  root.addEventListener('focusout', e => {
    if (isOpen() && e.relatedTarget && !root.contains(e.relatedTarget)) close(false);
  });
};
