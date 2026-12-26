import { shareOrCopy } from '../assets/js/core/share.js';
import { shareText } from './horoskop-logic.js';

const SHARE_URL = 'https://ostmedbolle.dk/horoskop/';
const MESSAGE_MS = 2500;

export const setupShare = (button, message, currentReading) => {
  let timer = 0;
  button.addEventListener('click', async () => {
    const text = shareText(currentReading(), SHARE_URL);
    const sent = await shareOrCopy({ title: 'Bollehoroskopet', text, url: SHARE_URL }, text);
    if (sent === 'failed') message.textContent = 'Kunne ikke kopiere. Prøv igen.';
    if (sent !== 'copied') return;
    message.textContent = 'Kopieret. Send det videre.';
    clearTimeout(timer);
    timer = setTimeout(() => (message.textContent = ''), MESSAGE_MS);
  });
};
