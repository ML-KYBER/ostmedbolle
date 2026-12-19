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

const modified = event =>
  event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

export const setupPageTransitions = () => {
  const home = document.querySelector('.hjem');
  document.addEventListener('click', event => {
    if (modified(event) || !event.target.closest('a[href="../kort/"]') || !cameFromMap()) return;
    event.preventDefault();
    history.back();
  });
  document.addEventListener(
    'click',
    event => {
      const link = event.target.closest('a[href]');
      if (link)
        home.style.viewTransitionName =
          !modified(event) && link.matches('[href="/"]') ? 'bmo-logo' : '';
    },
    true,
  );
  addEventListener('pageshow', event => {
    if (event.persisted) home.style.viewTransitionName = '';
  });
  addEventListener('pagehide', () => {
    try {
      sessionStorage.setItem('bmo-historie', String(Date.now()));
    } catch {}
  });
};
