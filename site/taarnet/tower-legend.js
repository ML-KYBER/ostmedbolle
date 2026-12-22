import { LEGEND, legendArt } from './legend-art.js';

const byId = id => document.getElementById(id);

export const createLegend = ({ onChange }) => {
  const panel = byId('forklaring'),
    button = byId('forklaring-knap'),
    list = byId('forklaring-liste');

  list.replaceChildren(
    ...LEGEND.map(([name, title, text]) => {
      const item = document.createElement('li'),
        words = document.createElement('div'),
        head = document.createElement('strong'),
        body = document.createElement('p');
      head.textContent = title;
      body.textContent = text;
      words.append(head, body);
      item.append(legendArt(name), words);
      return item;
    }),
  );

  const set = open => {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    onChange(open);
  };

  panel.addEventListener('keydown', event => {
    if (event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End')
      event.stopPropagation();
  });
  button.addEventListener('click', () => set(panel.hidden));
  byId('forklaring-luk').addEventListener('click', () => {
    set(false);
    button.focus({ preventScroll: true });
  });

  return {
    element: panel,
    get isOpen() {
      return !panel.hidden;
    },
    open: () => set(true),
    close: () => set(false),
  };
};
