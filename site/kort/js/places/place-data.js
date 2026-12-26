import { oneDecimal } from '../../../assets/js/core/text.js';
import { verifyPublication } from './publication.js';
import { stationer } from '../../stationer.js';

const PUBLICATION_URL = '/api/steder.php';
const WAIT_MS = 5000;

const loadPublication = async () => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WAIT_MS);
  let text;
  try {
    const response = await fetch(PUBLICATION_URL, { signal: controller.signal });
    if (response.status !== 200) return null;
    text = await response.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
  try {
    return await verifyPublication(text, { stationCount: stationer.length });
  } catch (error) {
    console.warn(
      `Bollekortet bruger sin indbyggede liste: udgivelsen blev afvist (${error.message}).`,
    );
    return null;
  }
};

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

const publication = await loadPublication();

export const steder = publication?.places ?? (await import('../../steder.js')).steder;
export const punkter = pointsFor(steder);
export { stationer };
