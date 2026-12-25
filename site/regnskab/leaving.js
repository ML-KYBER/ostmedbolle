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
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('#luk, a[href="/kort/"]');
    const from = pageCameFrom();
    if (!link || !leadsBack(link, from)) return;
    event.preventDefault();
    history.back();
  });
  addEventListener('pagehide', () => {
    try {
      sessionStorage.setItem('bmo-historie', String(Date.now()));
    } catch {}
  });
};
