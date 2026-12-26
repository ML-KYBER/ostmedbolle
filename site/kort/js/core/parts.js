/** The small parts the map's cards are put together from. */

import { make, makeSvg } from '../../../assets/js/core/elements.js';
import { oneDecimal } from '../../../assets/js/core/text.js';
import { isAppleDevice } from './page.js';

export const BACK_ICON = 'M14.5 6 8.5 12l6 6';
export const FORWARD_ICON = 'M9.5 6l6 6-6 6';
export const SEARCH_ICON = ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M15.5 15.5 20 20'];
export const SHARE_ICON = ['M12 3.5v11', 'M8 7.5l4-4 4 4', 'M8.5 10.5H6v9.5h12v-9.5h-2.5'];
export const RESTART_ICON = ['M4 12a8 8 0 1 0 2.4-5.7', 'M4 4v4.5h4.5'];
export const TRAIN_ICON =
  'M8 4h8a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM5 11h14M8.5 20.5 10 17M15.5 20.5 14 17';

export const createButton = (className, text) => {
  const button = make('button', className, text);
  button.type = 'button';
  return button;
};

export const createIcon = (...paths) => {
  const icon = makeSvg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  for (const d of paths) icon.append(makeSvg('path', { d }));
  return icon;
};

export const createBunImage = (bunNumber, width, height) => {
  const image = make('img');
  image.src = `../assets/bun-${bunNumber}.svg`;
  image.alt = '';
  image.width = width;
  image.height = height;
  return image;
};

export const createProgressBar = (total, done, active = done) => {
  const bar = make('div', 'q-bar');
  for (let i = 0; i < total; i++) {
    const stepClass = i === active ? 'nu' : null;
    bar.append(make('i', i < done ? 'ok' : stepClass));
  }
  return bar;
};

export const createExternalLink = (className, text, href) => {
  const link = make('a', className, text);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
};

export const createPrivacyNote = text => {
  const note = make('p', 'fint', text);
  const link = make('a', null, 'Læs mere');
  link.href = '/#privatliv';
  link.target = '_top';
  note.append(link);
  return note;
};

export const fullSetScoreParts = score => [
  make('strong', null, oneDecimal(score)),
  make('small', null, 'med kaffe og sødt'),
];

export const directionsUrl = (lat, lon) =>
  isAppleDevice
    ? `https://maps.apple.com/?daddr=${lat},${lon}`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;

export const flashCopied = button => {
  button.classList.add('ok');
  setTimeout(() => button.classList.remove('ok'), 1800);
};
