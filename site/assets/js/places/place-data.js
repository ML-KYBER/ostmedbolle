import { stationer } from '../../../kort/stationer.js';
import { udgivelse } from '../../../kort/udgivelse.js';
import { verifyPublication } from './publication.js';

const PUBLICATION_URL = '/api/steder.php';
const ANSWER_MS = 1000;
const READ_MS = 4000;

const loadPublication = async () => {
  const controller = new AbortController();
  const giveUp = () => controller.abort();
  let timer = setTimeout(giveUp, ANSWER_MS);
  let text;
  try {
    const response = await fetch(PUBLICATION_URL, { signal: controller.signal });
    if (response.status !== 200) return null;
    // From here on it is the visitor's line that takes the time, and a slow one may.
    clearTimeout(timer);
    timer = setTimeout(giveUp, READ_MS);
    text = await response.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
  try {
    return await verifyPublication(text, {
      oldest: udgivelse,
      stationCount: stationer.length,
    });
  } catch (error) {
    console.warn(
      `Bollekortet bruger sin indbyggede liste: udgivelsen blev afvist (${error.message}).`,
    );
    return null;
  }
};

const publication = await loadPublication();

export const steder = publication?.places ?? (await import('../../../kort/steder.js')).steder;
export { stationer };
