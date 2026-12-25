import { visitText } from './route-card.js';
import { createBunImage, createButton, createElement } from '../core/helpers.js';

export const buildBar = (trip, actions) => {
  const bar = createElement('section', 'flyv-bar');
  bar.setAttribute('aria-label', 'Flyv ruten');
  const picture = createElement('span', 'flyv-bolle');
  picture.setAttribute('aria-hidden', 'true');
  const text = createElement('div', 'flyv-tekst');
  text.setAttribute('role', 'status');
  const title = createElement('b');
  const line = createElement('small');
  text.append(title, line);
  const buttons = createElement('div', 'flyv-knapper');
  const make = (label, onClick, className = 'ig del alt') => {
    const button = createButton(className, label);
    button.addEventListener('click', onClick);
    return button;
  };
  const next = make('Næste', () => actions.skip(trip), 'ig del');
  const stop = make('Stop', () => actions.end(true));
  const again = make('Igen', () => actions.begin(trip), 'ig del');
  const close = make('Luk', () => actions.end(true));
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
