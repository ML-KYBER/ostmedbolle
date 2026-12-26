import { isPlainClick } from '../assets/js/core/clicks.js';
import { tabStorage } from '../assets/js/core/storage.js';

const cameFromMap = () => {
  try {
    const from = new URL(document.referrer);
    return (
      from.origin === location.origin && from.pathname.startsWith('/kort') && history.length > 1
    );
  } catch {
    return false;
  }
};

export const setupPageTransitions = () => {
  const home = document.querySelector('.hjem');
  document.addEventListener('click', event => {
    if (!isPlainClick(event) || !event.target.closest('a[href="../kort/"]') || !cameFromMap())
      return;
    event.preventDefault();
    history.back();
  });
  document.addEventListener(
    'click',
    event => {
      const link = event.target.closest('a[href]');
      if (link)
        home.style.viewTransitionName =
          isPlainClick(event) && link.matches('[href="/"]') ? 'bmo-logo' : '';
    },
    true,
  );
  addEventListener('pageshow', event => {
    if (event.persisted) home.style.viewTransitionName = '';
  });
  addEventListener('pagehide', () => {
    tabStorage.set('bmo-historie', String(Date.now()));
  });
};
