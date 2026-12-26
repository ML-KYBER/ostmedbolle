import { make } from '../../../assets/js/core/elements.js';
import { createBunImage, createButton } from '../core/parts.js';
import { visitText } from './route-card.js';

export const buildBar = (trip, actions) => {
  const bar = make('section', 'flyv-bar');
  bar.setAttribute('aria-label', 'Flyv ruten');
  const picture = make('span', 'flyv-bolle');
  picture.setAttribute('aria-hidden', 'true');
  const text = make('div', 'flyv-tekst');
  text.setAttribute('role', 'status');
  const title = make('b');
  const line = make('small');
  text.append(title, line);
  const buttons = make('div', 'flyv-knapper');
  const barButton = (label, onClick, className = 'ig del alt') => {
    const button = createButton(className, label);
    button.addEventListener('click', onClick);
    return button;
  };
  const next = barButton('Næste', () => actions.skip(trip), 'ig del');
  const stop = barButton('Stop', () => actions.end(true));
  const again = barButton('Igen', () => actions.begin(trip), 'ig del');
  const close = barButton('Luk', () => actions.end(true));
  again.hidden = close.hidden = true;
  buttons.append(next, stop, again, close);
  bar.append(picture, text, buttons);
  trip.ui = { bar, picture, title, line, next, stop, again, close };
  document.body.append(bar);
};

export const showStop = (trip, stopIndex, onTheWay = false) => {
  const { place, visit } = trip.data.stops[stopIndex];
  trip.ui.picture.replaceChildren(createBunImage(place.bun, 44, 32));
  trip.ui.title.textContent = `${onTheWay ? 'Mod stop' : 'Stop'} ${stopIndex + 1} af ${trip.data.stops.length}: ${place.navn}`;
  trip.ui.line.textContent = visitText(visit);
};

export const showEnd = trip => {
  const { ui } = trip;
  const hadFocus = ui.bar.contains(document.activeElement);
  ui.picture.replaceChildren();
  ui.title.textContent = 'Ruten er fløjet';
  ui.line.textContent = `Alle ${trip.data.stops.length} boller er besøgt.`;
  ui.next.hidden = ui.stop.hidden = true;
  ui.again.hidden = ui.close.hidden = false;
  if (hadFocus) ui.again.focus({ preventScroll: true });
};

export const showControls = trip => {
  const { ui } = trip;
  ui.next.hidden = ui.stop.hidden = false;
  ui.again.hidden = ui.close.hidden = true;
};
