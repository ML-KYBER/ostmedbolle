import { storage } from '../../../assets/js/core/storage.js';
import { oneDecimal } from '../../../assets/js/core/text.js';
import { steder } from '../../../assets/js/places/place-data.js';
import { COPENHAGEN_CENTRE, distanceInMeters } from '../../../assets/js/places/geography.js';
import { track } from '../../../assets/js/privacy/consent.js';
import { normalizeSearchText } from '../core/words.js';
import { reducedMotion } from '../core/page.js';
import { map } from '../map/map.js';
import { UNVISITED_ZOOM } from '../map/style.js';
import { communityScores, fetchCommunityScores } from '../community/scores.js';
import { candidateBunNumber } from '../community/vote-data.js';
import { PLACE_SLUGS } from './places.js';
import { actions, state } from '../core/state.js';

const STORAGE_KEY = 'bmo-kort-lag';
const LAYER = 'flere';
const OWN_MAP_VIEWS = ['tid', 'flyv', 'spoerg'];
const SAME_SPOT = 15;
const SAME_STREET = 90;
const NEARBY = 4000;
const CLOSE_UP = 13.3;

export const unvisited = { on: storage.read(STORAGE_KEY) === LAYER, places: [] };

const listeners = new Set();
let loading = null;
let listed = null;
let lit = new Set();
let isSearching = false;

export const onUnvisitedChange = listener => listeners.add(listener);

const isReviewed = place => {
  const name = normalizeSearchText(place.navn);
  return steder.some(other => {
    const distance = distanceInMeters(place, other);
    const otherName = normalizeSearchText(other.navn);
    return (
      other.slug === place.slug ||
      distance < SAME_SPOT ||
      (distance < SAME_STREET && (name.startsWith(otherName) || otherName.startsWith(name)))
    );
  });
};

export const brandOf = place => steder.find(({ slug }) => slug === place.maerke) ?? null;

export const loadUnvisited = () =>
  (loading ??= import('../../flere.js').then(
    ({ flere }) => {
      unvisited.places = flere
        .filter(place => !isReviewed(place))
        .map((place, id) => ({
          ...place,
          id,
          kandidat: PLACE_SLUGS.includes(place.kandidat) ? null : place.kandidat,
          bun: brandOf(place)?.bun ?? candidateBunNumber(place.kandidat ?? place.slug),
        }));
      return unvisited.places;
    },
    error => {
      loading = null;
      throw error;
    },
  ));

export const communityScoreOf = place => communityScores.bySlug?.[place.slug]?.[1] ?? null;

const featureOf = place => {
  const score = communityScoreOf(place);
  const properties = {
    i: place.id,
    b: place.bun,
    s: score == null ? '' : oneDecimal(score),
    n: score ?? 0,
  };
  if (lit.has(place.slug)) properties.l = 1;
  return {
    type: 'Feature',
    id: place.id,
    geometry: { type: 'Point', coordinates: [place.lon, place.lat] },
    properties,
  };
};

const isOnMap = place => place === state.unvisited || (listed ? listed.has(place) : unvisited.on);

export const drawUnvisited = () => {
  const source = map.getSource(LAYER);
  if (!source) return;
  const active = state.unvisited?.id ?? -1;
  source.setData({
    type: 'FeatureCollection',
    features: unvisited.places.filter(isOnMap).map(featureOf),
  });
  map.setFilter('flere', ['!=', ['get', 'i'], active]);
  map.setFilter('flere-valgt', ['==', ['get', 'i'], active]);
  map.setLayerZoomRange('flere', isSearching ? 0 : UNVISITED_ZOOM, 24);
};

export const selectUnvisited = place => {
  if (state.unvisited === place) return;
  state.unvisited = place;
  drawUnvisited();
};

export const listUnvisited = (places, searching) => {
  if (!listed && !places && isSearching === searching) return;
  listed = places && new Set(places);
  isSearching = searching;
  drawUnvisited();
};

export const lightUnvisited = sunny => {
  const next = new Set(unvisited.places.flatMap(({ slug }) => (sunny.has(slug) ? [slug] : [])));
  if (next.size !== lit.size || [...next].some(slug => !lit.has(slug))) {
    lit = next;
    if (unvisited.places.some(isOnMap)) drawUnvisited();
  }
  return unvisited.on ? lit.size : 0;
};

const comeClose = () => {
  const { lng, lat } = map.getCenter();
  const here = { lon: lng, lat };
  const bounds = map.getBounds();
  const isVisible = unvisited.places.some(place => bounds.contains([place.lon, place.lat]));
  if (isVisible && map.getZoom() >= UNVISITED_ZOOM) return;
  const isNear = unvisited.places.some(place => distanceInMeters(place, here) < NEARBY);
  const centre = isNear ? here : COPENHAGEN_CENTRE;
  map.flyTo({
    center: [centre.lon, centre.lat],
    zoom: Math.max(isNear ? map.getZoom() : 0, CLOSE_UP),
    duration: reducedMotion.matches ? 0 : 1600,
  });
};

const refresh = () => {
  drawUnvisited();
  for (const listener of listeners) listener();
};

const loadAndShow = async () => {
  await loadUnvisited();
  refresh();
  await fetchCommunityScores();
  refresh();
};

export const showUnvisited = async on => {
  unvisited.on = on;
  if (!on) {
    storage.remove(STORAGE_KEY);
    return refresh();
  }
  await loadUnvisited();
  storage.write(STORAGE_KEY, LAYER);
  track('flere');
  comeClose();
  await loadAndShow();
};

export const setupUnvisited = () => {
  const previous = actions.routeViewChanged;
  actions.routeViewChanged = () => {
    previous?.();
    if (map.getLayer('flere'))
      map.setLayoutProperty(
        'flere',
        'visibility',
        OWN_MAP_VIEWS.includes(state.view) ? 'none' : 'visible',
      );
  };
  map.on('click', 'flere', e => {
    const above = { layers: ['boller', 'bunker', 'valgt', 'spoeg'] };
    if (!map.queryRenderedFeatures(e.point, above).length)
      actions.openUnvisited(unvisited.places[e.features[0].properties.i]);
  });
  if (unvisited.on) map.once('load', () => loadAndShow().catch(() => {}));
};
