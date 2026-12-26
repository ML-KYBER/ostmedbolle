import { openingSummary } from '../assets/js/places/opening-hours.js';

const REFRESH_MS = 60000;

export const statusText = open =>
  open
    ? `Børsen er åben: ${open} ${open === 1 ? 'sted' : 'steder'} handler\u00a0nu`
    : 'Børsen er\u00a0lukket';

export function showStatus(pill) {
  const text = pill.querySelector('.status-tekst');
  const update = () => {
    const { open } = openingSummary();
    pill.classList.toggle('aaben', open > 0);
    const next = statusText(open);
    if (text.textContent !== next) text.textContent = next;
  };
  update();
  setInterval(update, REFRESH_MS);
}
