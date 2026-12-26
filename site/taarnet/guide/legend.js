import { byId } from '../../assets/js/core/elements.js';
import { LEGEND, legendArt } from './legend-art.js';

export const createLegend = ({ onChange }) => {
  const panel = byId('forklaring');
  const button = byId('forklaring-knap');
  const list = byId('forklaring-liste');

  list.replaceChildren(
    ...LEGEND.map(([name, title, text]) => {
      const item = document.createElement('li');
      const words = document.createElement('div');
      const head = document.createElement('strong');
      const body = document.createElement('p');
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
    close: () => set(false),
  };
};
