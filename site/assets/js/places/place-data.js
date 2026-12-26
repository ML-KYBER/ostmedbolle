import { stationer } from '../../../kort/stationer.js';
import { verifyPublication } from './publication.js';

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

const publication = await loadPublication();

export const steder = publication?.places ?? (await import('../../../kort/steder.js')).steder;
export { stationer };
