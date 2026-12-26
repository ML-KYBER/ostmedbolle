import { steder } from '../../../assets/js/places/place-data.js';
import { distanceInMeters } from '../../../assets/js/places/geography.js';
import { query, reducedMotion } from '../core/page.js';
import { shownTime, sunClock } from '../sun/sun-clock.js';
import { sunnySlugs } from '../sun/door-sun.js';
import { actions, state } from '../core/state.js';
import { PLACES_BY_SCORE } from './places.js';
import { visiblePlaces } from './place-list.js';

const NEARBY_METRES = 3000;
const WELL_RATED = 4.5;

let lastPick = -1;

const createPool = () => {
  const visible = visiblePlaces();
  let pool = (visible.length ? visible : PLACES_BY_SCORE).filter(
    i => !steder[i].lukket && i !== lastPick,
  );
  if (state.userPosition) {
    const nearby = pool.filter(
      i => distanceInMeters(state.userPosition, steder[i]) < NEARBY_METRES,
    );
    if (nearby.length) pool = nearby;
  }
  if (sunClock.on) {
    const lit = sunnySlugs(shownTime());
    const inSun = pool.filter(i => lit.has(steder[i].slug));
    if (inSun.length) pool = inSun;
  }
  const wellRated = pool.filter(i => steder[i].besog[0].bmo >= WELL_RATED);
  return wellRated.length > 2 ? wellRated : pool;
};

export const setupRandomPick = () => {
  query('#held').addEventListener('click', e => {
    const pool = createPool();
    if (!pool.length) return;
    lastPick = pool[Math.floor(Math.random() * pool.length)];
    if (!reducedMotion.matches)
      e.currentTarget.querySelector('svg').animate(
        {
          transform: [
            'rotate(0deg) scale(1)',
            'rotate(200deg) scale(1.25)',
            'rotate(360deg) scale(1)',
          ],
        },
        { duration: 650, easing: 'cubic-bezier(.3,1.3,.5,1)' },
      );
    actions.openPlace(lastPick, 'fly');
  });
};
