import { distanceInMeters } from '../../../assets/js/places/geography.js';
import { openingStatus } from '../../../assets/js/places/opening-hours.js';
import { steder } from '../../../assets/js/places/place-data.js';
import { map } from '../map/map.js';
import { hasMap } from '../core/page.js';
import { askWorker, locate } from './route-compute.js';
import { mayBeSuggested, suggest } from './route-plan.js';
import { canJoin, inArea, route } from './route-state.js';
import { morningWhen, startTime } from './route-times.js';

const POOL_SIZE = 12;
const RADIUS = { 2: 2500, 4: 4000 };
const TOP_SCORE = 5;

const tryMiddle = () => (hasMap() ? 'Prøv med kortets midte.' : 'Prøv midt i København.');

const mapCentre = () => {
  const { lat, lng } = map.getCenter();
  return { lat, lon: lng };
};

const poolAround = origin =>
  steder
    .map((place, index) => ({
      slug: place.slug,
      index,
      place,
      score: place.besog[0]?.bmo ?? null,
      distance: distanceInMeters(origin, place),
    }))
    .filter(
      stop =>
        canJoin(stop.place) &&
        mayBeSuggested(stop.place, route.form.openOnly) &&
        stop.score != null &&
        (!route.form.topOnly || stop.score >= TOP_SCORE) &&
        stop.distance <= RADIUS[route.form.size],
    )
    .sort((a, b) => b.score - a.score || a.distance - b.distance)
    .slice(0, POOL_SIZE);

const pickRoute = (pool, metres) => {
  const attempt = when =>
    suggest({
      pool,
      size: route.form.size,
      metres,
      start: 0,
      startTime: startTime(when),
      stay: route.settings.stay,
      statusAt: openingStatus,
      openOnly: route.form.openOnly,
      skip: route.skip,
    });
  const { when } = route.settings;
  const pick = attempt(when);
  if (pick || !route.form.openOnly || when) return { pick, when, note: '' };
  const morning = morningWhen();
  return {
    pick: attempt(morning),
    when: morning,
    note: `Det meste er lukket nu, så ruten er lagt ${morning.days ? 'i morgen' : 'i dag'} kl. ${morning.minutes / 60}.`,
  };
};

const useRoute = (pick, when) => {
  route.skip.push(pick.key);
  route.stops = pick.plan.order.map(stop => stop.slug);
  route.settings.start = route.form.from === 'mig' ? 'mig' : 'forste';
  route.settings.manual = false;
  route.settings.when = when;
  route.suggestion = { stops: route.stops.join('+') };
  route.searching = false;
};

export const suggestRoute = async ({ again = false, render, changed }) => {
  if (route.searching) return;
  route.searching = true;
  route.message = '';
  render();
  const stop = message => {
    route.searching = false;
    route.message = message;
    render();
  };
  let origin;
  try {
    origin = route.form.from === 'mig' ? await locate() : mapCentre();
  } catch {
    return stop(`Din placering kunne ikke findes. ${tryMiddle()}`);
  }
  if (!inArea(origin))
    return stop(
      `Bolleruten virker kun i København. ${hasMap() ? 'Flyt kortet derhen og prøv igen.' : tryMiddle()}`,
    );
  const pool = poolAround(origin);
  if (pool.length < route.form.size)
    return stop('Der er ikke boller nok i nærheden. Prøv uden filtre eller et andet sted.');
  let result;
  try {
    result = await askWorker([origin, ...pool.map(({ place: { lat, lon } }) => ({ lat, lon }))]);
  } catch {
    return stop('Ruten kunne ikke beregnes lige nu. Prøv igen om lidt.');
  }
  pool.forEach((candidate, i) => (candidate.point = i + 1));
  if (!again) route.skip = [];
  const { pick, when, note } = pickRoute(pool, result.metres);
  if (!pick)
    return stop(
      route.skip.length
        ? 'Der er ikke flere ruter, der passer. Prøv uden filtre eller et andet sted.'
        : 'Ingen rute passer lige nu. Prøv uden filtre, eller start et andet sted.',
    );
  useRoute(pick, when);
  await changed();
  route.suggestion = { stops: route.stops.join('+') };
  if (note) route.message = route.message ? `${note} ${route.message}` : note;
  render();
};
