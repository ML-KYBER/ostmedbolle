import { FILM, CHART, PLACE_TEXT } from '../game/lines.js';
import { PLACES, placeOf } from '../game/places.js';
import { isFound, isTold, sea, tell } from '../game/state.js';
import { openCard } from './card.js';
import { PAPER, paper, pencilRing, spot } from './chart-paper.js';
import { makeSvg } from '../../assets/js/core/elements.js';
import { button, calm, drawing, el } from './dom.js';

const stateOf = id => {
  if (isFound(id)) return 'fundet';
  return sea().glimpsed.includes(id) ? 'skimtet' : 'blyant';
};

const shown = () => PLACES.filter(place => place.id !== 'ukendt' || isFound('ukendt'));
const nameOf = place => (isFound(place.id) ? place.name : PLACE_TEXT[place.id].teaser);
const percent = (value, whole) => `${((value / whole) * 100).toFixed(2)}%`;

const at = (node, point) => {
  node.style.left = percent(point.x, PAPER.width);
  node.style.top = percent(point.y, PAPER.height);
  return node;
};

const drawRoute = (route, from, to) => {
  const start = spot(from);
  const end = spot(to);
  const lift = Math.min(70, Math.hypot(end.x - start.x, end.y - start.y) / 4);
  route.setAttribute(
    'd',
    `M${start.x},${start.y}Q${(start.x + end.x) / 2 + lift},${(start.y + end.y) / 2} ${end.x},${end.y}`,
  );
  const length = route.getTotalLength();
  route.style.setProperty('--laengde', length);
  route.classList.remove('tegnes');
  route.getBoundingClientRect();
  route.classList.add('tegnes');
};

const courseLabel = (place, found) => {
  if (place.id === 'havn') return CHART.home;
  return found ? CHART.goTo(place.name) : CHART.goToUnknown;
};

const showChoice = (choice, place, { canCarry, close, onCourse, onCarry }) => {
  const found = isFound(place.id);
  const go = button(
    courseLabel(place, found),
    () => {
      close();
      onCourse?.(place);
    },
    'kn-ost',
  );
  const actions = el('div', { class: 'raekke' }, go);
  if (canCarry && found)
    actions.append(
      button(CHART.carried, () => {
        close();
        onCarry?.(place);
      }),
    );
  choice.replaceChildren(
    el('p', { class: 'kort-valg-navn' }, nameOf(place) || place.name),
    found ? el('p', { class: 'kort-valg-under' }, PLACE_TEXT[place.id].sub) : '',
    actions,
  );
  choice.hidden = false;
  return go;
};

const markFor = (place, status, inked) =>
  el(
    'button',
    {
      type: 'button',
      class: `kort-sted er-${status}${inked} sted-${place.id}`,
      'aria-label': nameOf(place) || place.name,
    },
    status === 'blyant' ? el('span', { class: 'tegning' }) : drawing('ting', `kort-${place.id}`),
    status === 'fundet'
      ? el('span', { class: 'kort-navn' }, place.name)
      : el('span', { class: 'kort-gaet' }, PLACE_TEXT[place.id].teaser),
  );

const rowFor = (place, status) =>
  el(
    'button',
    { type: 'button', class: `kort-raekke er-${status}` },
    el('span', { class: 'kort-raekke-navn' }, nameOf(place) || place.name),
    el(
      'span',
      { class: 'kort-raekke-under' },
      status === 'fundet' ? PLACE_TEXT[place.id].sub : CHART.unknown,
    ),
  );

const boatMarker = boat => {
  const marker = el(
    'span',
    { class: 'kort-baad' },
    drawing('ting', 'kort-jolle'),
    el('span', { class: 'kort-her' }, CHART.you),
  );
  marker.style.setProperty('--vend', `${-(((boat?.heading ?? 0) * 180) / Math.PI)}deg`);
  return at(marker, boat ? spot(boat) : { x: 392, y: 640 });
};

export function openChart({ boat = null, goal = null, canCarry = false, onCourse, onCarry } = {}) {
  const from = boat ?? placeOf('havn');
  const fresh = shown().filter(
    place =>
      !['havn', 'fyr'].includes(place.id) && isFound(place.id) && !isTold(`kort-${place.id}`),
  );
  fresh.forEach(place => tell(`kort-${place.id}`));

  return openCard({
    title: CHART.title,
    className: 'blad-kort',
    build: (body, close) => {
      const sheet = paper();
      const route = makeSvg('path', { class: 'kort-rute' });
      const map = el('div', { class: 'kort-flade' });
      const choice = el('div', { class: 'kort-valg', 'aria-live': 'polite', hidden: true });
      const buttons = new Map();
      sheet.append(route);

      const pick = (place, focus) => {
        drawRoute(route, from, place);
        for (const [id, list] of buttons)
          list.forEach(node => node.setAttribute('aria-pressed', String(id === place.id)));
        const go = showChoice(choice, place, { canCarry, close, onCourse, onCarry });
        if (focus) go.focus({ preventScroll: true });
        choice.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
      };

      const register = (place, node) => {
        node.setAttribute('aria-pressed', 'false');
        node.addEventListener('click', event => pick(place, event.detail === 0));
        buttons.set(place.id, [...(buttons.get(place.id) ?? []), node]);
        return node;
      };

      const list = el('ul', { class: 'kort-liste' });
      for (const place of shown()) {
        const status = stateOf(place.id);
        const point = spot(place);
        const inked = fresh.includes(place) ? ' ny' : '';
        if (status === 'blyant') sheet.append(pencilRing(point.x, point.y - 4, 40));
        if (fresh.includes(place)) {
          const ring = pencilRing(point.x, point.y - 4, 40);
          ring.classList.add('viskes');
          sheet.append(ring);
        }
        map.append(register(place, at(markFor(place, status, inked), point)));
        list.append(el('li', {}, register(place, rowFor(place, status))));
      }

      const marker = boatMarker(boat);
      if (goal?.x !== undefined && goal?.x !== null) {
        const point = spot(goal);
        sheet.append(
          makeSvg('circle', { cx: point.x, cy: point.y - 4, r: 48, class: 'kort-maal' }),
        );
      }

      const end = el('span', { class: 'kort-slut' }, CHART.end);
      const cartouche = el('span', { class: 'kort-kartouche', 'aria-hidden': 'true' }, FILM.title);
      map.prepend(sheet);
      map.append(marker, end, cartouche);
      body.append(
        el('div', { class: 'kort-venstre' }, map),
        el('div', { class: 'kort-side' }, choice, list),
      );
    },
  });
}
