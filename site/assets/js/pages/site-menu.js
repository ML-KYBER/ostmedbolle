import { giveFocus } from '../core/quiet-focus.js';
import { make } from '../core/elements.js';

const ENTRIES = [
  ['Forsiden', '/'],
  ['Bollekortet', '/kort/'],
  ['Bollebørsen', '/boersen/'],
  ['Bollegalaksen', '/galaksen/'],
  ['Bolletårnet', '/taarnet/'],
  ['Bollehavet', '/havet/'],
  ['Bolleindekset', '/indeks/'],
  ['Bolleregnskabet', '/regnskab/'],
  ['Bydelskampen', '/bydel/'],
  ['Bollesimulatoren', '/bag/'],
  ['Bollehoroskopet', '/horoskop/'],
];

const isCurrent = href =>
  href === '/' ? location.pathname === '/' : location.pathname.startsWith(href);

const buildCard = () => {
  const card = make('nav', 'sm-kort');
  card.id = 'sidemenu';
  card.hidden = true;
  card.setAttribute('aria-label', 'Sider på Bolle med Ost');
  const list = make('ul', 'sm-liste');
  for (const [label, href] of ENTRIES) {
    const item = make('li');
    if (isCurrent(href)) {
      const here = make('span', 'sm-punkt sm-her', label);
      here.setAttribute('aria-current', 'page');
      here.append(make('small', null, 'Her'));
      item.append(here);
    } else {
      const link = make('a', 'sm-punkt', label);
      link.href = href;
      item.append(link);
    }
    list.append(item);
  }
  card.append(list);
  return card;
};

/** `actions` are lines under the pages, for what a page without a footer has to offer itself. */
export const setupSiteMenu = (actions = []) => {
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
  for (const [label, act] of actions) {
    const line = make('button', 'sm-punkt', label);
    line.type = 'button';
    line.addEventListener('click', e => {
      close(false);
      act(button, e.detail === 0);
    });
    const item = make('li');
    item.append(line);
    card.firstChild.append(item);
  }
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
