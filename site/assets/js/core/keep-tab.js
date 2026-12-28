const STOPS = 'a[href], button:not(:disabled), input:not(:disabled), summary';

/** While the dialog shows, Tab goes round inside it and never to what lies behind. */
export const keepTabIn = dialog =>
  addEventListener('keydown', event => {
    if (event.key !== 'Tab' || dialog.hidden) return;
    const stops = [...dialog.querySelectorAll(STOPS)].filter(stop => stop.getClientRects().length);
    if (!stops.length) return;
    event.preventDefault();
    const at = stops.indexOf(document.activeElement);
    const next = event.shiftKey ? at - 1 : at + 1;
    stops.at(at < 0 && event.shiftKey ? -1 : next % stops.length).focus();
  });
