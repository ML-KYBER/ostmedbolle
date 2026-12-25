import { searchNiches } from '../guide/page-text.js';

const COMPACT = '(max-width: 699px), (orientation: landscape) and (max-height: 520px)';

const byId = id => document.getElementById(id);

export const createSearch = ({ niches, onChoose }) => {
  const topbar = byId('topbar'),
    form = byId('sog'),
    field = byId('sog-felt'),
    toggle = byId('sog-knap'),
    list = byId('forslag');

  const compact = () => matchMedia(COMPACT).matches;
  const isOpen = () => topbar.dataset.sog === 'aaben';

  const open = () => {
    topbar.dataset.sog = 'aaben';
    toggle.setAttribute('aria-expanded', 'true');
    field.focus();
  };

  const close = () => {
    topbar.dataset.sog = '';
    toggle.setAttribute('aria-expanded', 'false');
    list.hidden = true;
    field.value = '';
    field.blur();
  };

  const show = matches => {
    list.replaceChildren(
      ...matches.map(niche => {
        const item = document.createElement('li'),
          button = document.createElement('button'),
          area = document.createElement('span');
        button.type = 'button';
        button.dataset.slug = niche.slug;
        button.append(niche.name);
        area.textContent = niche.area;
        button.append(area);
        item.append(button);
        return item;
      }),
    );
    list.hidden = matches.length === 0;
  };

  const choose = niche => {
    if (compact()) close();
    else {
      field.value = niche.name;
      list.hidden = true;
    }
    onChoose(niche);
  };

  field.addEventListener('input', () => show(searchNiches(niches, field.value)));
  field.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') list.querySelector('button')?.focus();
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (isOpen()) return close();
    list.hidden = true;
    field.value = '';
  });
  toggle.addEventListener('pointerdown', event => event.preventDefault());
  toggle.addEventListener('click', () => (isOpen() ? close() : open()));
  form.addEventListener('focusout', event => {
    if (isOpen() && !field.value && !form.contains(event.relatedTarget)) close();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const [first] = searchNiches(niches, field.value);
    if (first) choose(first);
  });
  list.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) choose(niches.find(niche => niche.slug === button.dataset.slug));
  });
  list.addEventListener('keydown', event => {
    const buttons = [...list.querySelectorAll('button')],
      at = buttons.indexOf(document.activeElement),
      next = { ArrowDown: at + 1, ArrowUp: at - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    if (next < 0) field.focus();
    else buttons[Math.min(next, buttons.length - 1)].focus();
  });
  document.addEventListener('pointerdown', event => {
    if (form.contains(event.target)) return;
    if (isOpen()) close();
    else list.hidden = true;
  });

  return { close, isOpen, field };
};
