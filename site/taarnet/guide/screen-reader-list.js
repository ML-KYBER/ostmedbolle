import { byId } from '../../assets/js/core/elements.js';
import { summaryOf } from './page-text.js';

export const buildScreenReaderList = (niches, onChoose) => {
  const section = byId('alle');
  const list = document.createElement('ol');
  list.append(
    ...niches.map(niche => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.textContent = summaryOf(niche);
      button.addEventListener('click', () => onChoose(niche));
      item.append(button);
      return item;
    }),
  );
  section.replaceChildren(list);
  return {
    announce: niche => {
      byId('status').textContent = niche ? summaryOf(niche) : '';
    },
  };
};
