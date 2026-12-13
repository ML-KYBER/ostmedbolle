import { copenhagenToday } from '../../jul/doors.js';
import { setupGade } from './gade.js';

const doorSticker = () => {
  const { month, day } = copenhagenToday();
  if (month !== 12) return '';
  return day >= 25 ? 'Alle låger er åbne' : `Låge ${day} er åben`;
};

const addSticker = () => {
  const text = doorSticker();
  const card = document.querySelector('.uk.syl');
  if (!text || !card) return;
  const sticker = document.createElement('i');
  sticker.className = 'laage';
  sticker.setAttribute('aria-hidden', 'true');
  sticker.textContent = text;
  card.append(sticker);
};

export function setupUnivers() {
  const section = document.querySelector('.gade');
  if (!section) return;
  addSticker();
  setupGade(section);
}
