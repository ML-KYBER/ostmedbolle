import { state } from '../front/state.js';

export const SCORE_API = 'api/score.php';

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
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'fejl');
    error.code = data.error;
    throw error;
  }
  return data;
}
