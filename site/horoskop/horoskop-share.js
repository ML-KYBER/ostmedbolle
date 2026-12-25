import { shareText } from './horoskop-logic.js';

const SHARE_URL = 'https://ostmedbolle.dk/horoskop/';
const MESSAGE_MS = 2500;

// The share sheet where there is one, otherwise the clipboard.
export const setupShare = (button, message, currentReading) => {
  let timer = 0;
  button.addEventListener('click', async () => {
    const text = shareText(currentReading(), SHARE_URL);
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Bollehoroskopet', text, url: SHARE_URL });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      message.textContent = 'Kopieret. Send det videre.';
      clearTimeout(timer);
      timer = setTimeout(() => (message.textContent = ''), MESSAGE_MS);
    } catch {
      message.textContent = 'Kunne ikke kopiere. Prøv igen.';
    }
  });
};
