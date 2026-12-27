import { readAnswer } from '../core/answer.js';
import { state } from '../front/state.js';

export const SCORE_API = 'api/score.php';

const FITS = {
  submit: data => Array.isArray(data.day) && Array.isArray(data.all) && Number.isFinite(data.score),
  navne: data => Array.isArray(data.navne) && data.navne.length > 0,
  slip: data => data.ok === true,
};

const fits = (action, data) => data && (FITS[action]?.(data) ?? true);

const ask = (body, keepalive) => {
  if (!body) return fetch(`${SCORE_API}?g=${state.gameId}`, { cache: 'no-store' });
  return fetch(SCORE_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive,
  });
};

export async function scoreApi(body, keepalive = false) {
  const response = await ask(body, keepalive);
  const data = await readAnswer(response);
  if (!response.ok || !fits(body?.action, data)) {
    const error = new Error(data?.error || 'fejl');
    error.code = data?.error;
    throw error;
  }
  return data;
}
