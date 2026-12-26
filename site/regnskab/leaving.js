import { isPlainClick } from '../assets/js/core/clicks.js';
import { tabStorage } from '../assets/js/core/storage.js';

const pageCameFrom = () => {
  try {
    const from = new URL(document.referrer);
    return from.origin === location.origin && history.length > 1 ? from.pathname : '';
  } catch {
    return '';
  }
};

const leadsBack = (link, from) => {
  if (link.id === 'luk') return Boolean(from);
  return from.startsWith('/kort') || (from.startsWith('/indeks') && link.closest('.knapper'));
};

// Closing goes back in history when that is where the visitor came from.
export const setupLeaving = () => {
  document.addEventListener('click', event => {
    if (!isPlainClick(event)) return;
    const link = event.target.closest('#luk, a[href="/kort/"]');
    const from = pageCameFrom();
    if (!link || !leadsBack(link, from)) return;
    event.preventDefault();
    history.back();
  });
  addEventListener('pagehide', () => {
    tabStorage.set('bmo-historie', String(Date.now()));
  });
};
