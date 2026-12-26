import { steder } from '../../../assets/js/places/place-data.js';
import { distanceInMeters } from '../../../assets/js/places/geography.js';
import { map } from '../map/map.js';
import { sheet } from '../core/panel.js';
import { reducedMotion } from '../core/page.js';
import { state } from '../core/state.js';
import { doorOf, rebuiltQuarters } from './door-sun.js';

const OVERVIEW = 14;
const CLOSE_UP = 15.3;
const NEARBY = 2500;

export const barGivesWay = matchMedia('(max-width: 48rem)');

const mapCentre = () => {
  const { lng, lat } = map.getCenter();
  return { lon: lng, lat };
};

const placesWithDoor = () => steder.filter(({ slug }) => doorOf(slug));

const nearestDoor = point => {
  let nearest = null;
  for (const { slug } of placesWithDoor()) {
    const door = doorOf(slug);
    const distance = distanceInMeters(point, door);
    if (!nearest || distance < nearest.distance) nearest = { ...door, distance };
  }
  return nearest;
};

export const moveAbove = (bar, { lon, lat }, zoom = CLOSE_UP) => {
  const beside = barGivesWay.matches || !state.view ? 0 : sheet.getBoundingClientRect().right;
  map.flyTo({
    center: [lon, lat],
    zoom,
    offset: [beside / 2, -(bar.offsetHeight + 60) / 2],
    padding: { top: 0, bottom: 0, left: 0, right: 0 },
    duration: reducedMotion.matches ? 0 : 1600,
  });
};

export const isFarAway = () => nearestDoor(mapCentre()).distance > NEARBY;

export const goToCity = (bar, city) => moveAbove(bar, nearestDoor(city));

export const zoomIn = bar => moveAbove(bar, isFarAway() ? nearestDoor(mapCentre()) : mapCentre());

export const comeClose = bar => {
  const nearest = nearestDoor(mapCentre());
  const bounds = map.getBounds();
  const isNear = nearest.distance < NEARBY;
  if (isNear && map.getZoom() >= OVERVIEW) return;
  if (isNear || placesWithDoor().some(({ lon, lat }) => bounds.contains([lon, lat])))
    moveAbove(bar, nearest);
};

export const isRebuilt = () =>
  map.getZoom() > 14.5 &&
  rebuiltQuarters().some(quarter => distanceInMeters(mapCentre(), quarter) < quarter.radius);
