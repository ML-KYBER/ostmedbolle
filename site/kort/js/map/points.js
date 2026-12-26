import { oneDecimal } from '../../../assets/js/core/text.js';
import { steder } from '../../../assets/js/places/place-data.js';

const scoreText = score => (score == null ? '' : oneDecimal(score));

const pointsFor = places => ({
  type: 'FeatureCollection',
  features: places.map((place, i) => {
    const score = place.besog[0].bmo;
    const properties = {
      i,
      b: place.bun,
      n: place.lukket ? -1 : (score ?? 0),
      s: scoreText(score),
    };
    if (place.lukket) properties.l = 1;
    if (place.folket) properties.f = 1;
    return {
      type: 'Feature',
      id: i,
      geometry: { type: 'Point', coordinates: [place.lon, place.lat] },
      properties,
    };
  }),
});

/** The reviewed places as the points the map draws. */
export const placePoints = pointsFor(steder);
