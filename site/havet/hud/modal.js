import { cardOpen } from '../cards/card.js';

export const watchCards = onChange => {
  let open = false;
  new MutationObserver(() => {
    const now = cardOpen() || document.documentElement.classList.contains('blad-aaben');
    if (now === open) return;
    open = now;
    onChange(open);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => open;
};
