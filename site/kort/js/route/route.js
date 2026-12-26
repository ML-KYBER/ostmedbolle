import { shareOrCopy } from '../../../assets/js/core/share.js';
import { make } from '../../../assets/js/core/elements.js';
import { steder, stationer } from '../../../assets/js/places/place-data.js';
import { createButton, createIcon, flashCopied } from '../core/parts.js';
import { finePointer, hasMap, narrowScreen } from '../core/page.js';
import { map } from '../map/map.js';
import {
  createReturnButton,
  deselectPlace,
  openSheet,
  replaceSheetContent,
  resizeSheetAround,
  setAddress,
  sheet,
  sheetContent,
  updateToolbarButtons,
} from '../core/panel.js';
import { PLACE_SLUGS } from '../places/places.js';
import { resetVote } from '../community/vote-data.js';
import { actions, state } from '../core/state.js';
import { MAX_STOPS, STAY_CHOICES } from './route-plan.js';
import { renderRouteCard, renderRouteCompact, summaryText } from './route-card.js';
import { computeRoute } from './route-compute.js';
import { fitRoute, hideRouteOnMap, showRouteOnMap } from './route-map.js';
import { canJoin, isOnRoute, planIsCurrent, route, routeHash, saveRoute } from './route-state.js';
import { suggestRoute } from './route-suggest.js';
import { defaultWhen } from './route-times.js';
import { startFlight } from './route-fly.js';

const ROUTE_ICON = ['M5 18.5c4 0 3.5-6 7-6s3-6 7-6', 'M5 18.5h.01', 'M19 6.5h.01'];
const PLUS_ICON = ['M16.5 15v6', 'M13.5 18h6'];

let pill = null;

const endLabel = () => {
  const plan = route.plan;
  if (!plan?.endLeg) return '';
  if (route.settings.end === 'start')
    return route.origin ? 'Tilbage ved start' : 'Tilbage ved første bolle';
  const last = plan.order.at(-1).place;
  return last.st ? `Slut ved ${stationer[last.st[0]].navn}` : '';
};

const handlers = {
  openPlace: (index, fromKeyboard) => actions.openPlace(index, 'fly', fromKeyboard),
  move: (index, direction) => {
    const slug = PLACE_SLUGS[index];
    const from = route.stops.indexOf(slug);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= route.stops.length) return;
    route.stops.splice(from, 1);
    route.stops.splice(to, 0, slug);
    route.settings.manual = true;
    changed();
  },
  remove: index => {
    route.stops = route.stops.filter(slug => slug !== PLACE_SLUGS[index]);
    changed();
  },
  bestOrder: () => {
    route.settings.manual = false;
    changed();
  },
  set: values => {
    Object.assign(route.settings, values);
    changed();
  },
  form: values => {
    Object.assign(route.form, values);
    route.skip = [];
    render();
  },
  full: e => {
    resizeSheetAround(() => {
      route.full = true;
      sheet.classList.remove('kort-ind');
      sheetContent.scrollTop = 0;
    });
    if (e?.detail === 0) visibleHeading()?.focus({ preventScroll: true });
  },
  fly: e => {
    const offset = route.origin ? 1 : 0;
    startFlight(
      {
        coordinates: route.coordinates,
        stops: route.plan.order.map((stop, i) => ({
          place: stop.place,
          visit: route.plan.visits[i],
          at: route.marks[offset + i],
        })),
      },
      e?.detail === 0,
    );
  },
  suggest: () => suggestRoute({ render, changed }),
  suggestAgain: () => suggestRoute({ again: true, render, changed }),
  share: async button => {
    const url = `${location.origin}/kort/${routeHash()}`;
    const text = route.plan ? `${summaryText(route.plan)}. Tag med på Bolleruten.` : 'Bolleruten';
    if ((await shareOrCopy({ title: 'Bolleruten', text, url }, url)) === 'copied')
      flashCopied(button);
  },
  clear: () => {
    route.stops = [];
    route.suggestion = null;
    route.skip = [];
    route.settings.manual = false;
    changed();
  },
};

const model = () => ({
  stops: route.stops,
  plan: route.stops.length ? route.plan : null,
  settings: route.settings,
  stayChoices: STAY_CHOICES,
  defaultWhen: defaultWhen(),
  startLabel: route.plan && route.origin ? 'Start ved din placering' : '',
  endLabel: endLabel(),
  links: route.links,
  canFly: Boolean(
    hasMap() &&
    route.plan?.reachable &&
    route.plan.visits.length > 1 &&
    route.coordinates.length > 1 &&
    planIsCurrent(),
  ),
  message: route.message,
  form: route.form,
  searching: route.searching,
  canRetry: Boolean(route.suggestion && route.suggestion.stops === route.stops.join('+')),
});

const render = () => {
  if (state.view !== 'rute') return;
  const focusKey = sheet.contains(document.activeElement)
    ? document.activeElement.getAttribute('aria-label') || document.activeElement.textContent
    : null;
  const scroll = sheetContent.scrollTop;
  const shown = model();
  const sections = [renderRouteCard(shown, handlers)];
  if (shown.stops.length) sections.unshift(renderRouteCompact(shown, handlers));
  if (route.cameFrom) sections.unshift(createReturnButton(route.cameFrom));
  const short = narrowScreen.matches && !route.full && shown.stops.length > 0;
  replaceSheetContent(() => sheetContent.replaceChildren(...sections), {
    mode: short ? 'kort' : '',
  });
  sheetContent.scrollTop = scroll;
  if (focusKey) {
    const again = [...sheetContent.querySelectorAll('button, a, input')].find(
      element =>
        !element.disabled &&
        (element.getAttribute('aria-label') || element.textContent) === focusKey,
    );
    (again ?? visibleHeading())?.focus({ preventScroll: true });
  }
};

const visibleHeading = () =>
  [...sheetContent.querySelectorAll('h2')].find(heading => heading.offsetParent);

const refreshMap = animate => {
  const onScreen =
    state.view === 'rute' ||
    state.view === 'flyv' ||
    (state.view === 'sted' && isOnRoute(state.activePlace));
  if (!onScreen || !route.plan || !planIsCurrent()) {
    hideRouteOnMap();
    return false;
  }
  showRouteOnMap(
    {
      coordinates: route.coordinates,
      stops: route.plan.order.map(stop => ({ index: stop.index, place: stop.place })),
      selected: state.view === 'sted' ? state.activePlace : -1,
    },
    animate,
  );
  return true;
};

const updatePill = () => {
  if (!pill) return;
  const count = route.stops.length;
  pill.hidden = !count || state.view === 'rute';
  pill.lastChild.textContent = `Din rute: ${count} ${count === 1 ? 'bolle' : 'boller'}`;
};

const refreshToggles = () => {
  for (const button of document.querySelectorAll('[data-rute]')) paintToggle(button);
};

const changed = async () => {
  saveRoute();
  updatePill();
  refreshToggles();
  if (state.view === 'rute') setAddress(routeHash());
  if (!route.plan) render();
  await computeRoute();
  render();
  if (refreshMap(true) && state.view === 'rute') fitRoute(route.coordinates);
};

const toggleText = (on, full) => {
  if (on) return 'Fjern fra ruten';
  return full ? 'Ruten er fuld' : 'Tilføj til ruten';
};

const paintToggle = button => {
  const index = +button.dataset.rute;
  const on = isOnRoute(index);
  const full = !on && route.stops.length >= MAX_STOPS;
  const text = toggleText(on, full);
  button.disabled = full;
  button.classList.toggle('paa', on);
  if (button.classList.contains('rund')) button.setAttribute('aria-label', text);
  else button.lastChild.textContent = text;
};

export const routeToggle = (index, compact) => {
  const place = steder[index];
  if (!canJoin(place)) return null;
  const button = createButton(compact ? 'del rund rute-plus' : 'ig del rute-plus');
  button.dataset.rute = index;
  button.append(createIcon(...ROUTE_ICON, ...(compact ? PLUS_ICON : [])));
  if (!compact) button.append(make('span'));
  paintToggle(button);
  button.addEventListener('click', () => {
    const own = PLACE_SLUGS[index];
    if (isOnRoute(index)) route.stops = route.stops.filter(slug => slug !== own);
    else if (route.stops.length < MAX_STOPS) route.stops.push(own);
    route.suggestion = null;
    if (pill && !pill.hidden && !finePointer.matches)
      pill.animate({ transform: ['scale(1.12)', 'none'] }, 320);
    changed();
  });
  return button;
};

export const openRoute = (fromKeyboard = false, slugs = null) => {
  if (slugs) {
    const valid = [...new Set(slugs)].filter(slug => {
      const index = PLACE_SLUGS.indexOf(slug);
      return index >= 0 && canJoin(steder[index]);
    });
    if (valid.length) {
      route.stops = valid.slice(0, MAX_STOPS);
      route.settings.manual = route.stops.length > 2;
      route.settings.start = 'forste';
      route.suggestion = null;
      saveRoute();
    }
  }
  if (state.view === 'liste' || state.view === 'mere') {
    if (state.view === 'liste') state.listScrollTop = sheetContent.scrollTop;
    route.cameFrom = state.view;
  } else if (state.view !== 'rute') route.cameFrom = null;
  if (state.view !== 'rute') route.full = false;
  state.view = 'rute';
  state.cameFromList = false;
  resetVote();
  deselectPlace();
  updateToolbarButtons();
  sheet.setAttribute('aria-label', 'Bolleruten');
  setAddress(routeHash());
  render();
  openSheet();
  if (fromKeyboard) visibleHeading()?.focus({ preventScroll: true });
  changed();
};

export const routeViewChanged = () => {
  updatePill();
  refreshMap(false);
};

export const setupRoute = () => {
  pill = createButton('rute-pille');
  pill.append(createIcon(...ROUTE_ICON), make('span'));
  pill.addEventListener('click', e => openRoute(e.detail === 0));
  document.querySelector('.top').after(pill);
  updatePill();
  if (route.stops.length) map.once('load', () => computeRoute().then(() => refreshMap(false)));
};
