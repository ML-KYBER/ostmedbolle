import { readAnswer } from './answer.js';
import { wait } from './timing.js';

export const FALLBACK_ERROR = 'Det gik ikke. Prøv igen om lidt.';
export const pendingChallenges = {};

// The server turns away an answer that comes within four seconds or after half an hour.
const YOUNGEST_MS = 4200;
const OLDEST_MS = 25 * 60000;

const encoder = new TextEncoder();

const apiError = code => Object.assign(new Error(code), { code });

const leadingZeroBits = hash => {
  let bits = 0;
  for (const byte of hash) {
    if (byte) return bits + Math.clz32(byte) - 24;
    bits += 8;
  }
  return bits;
};

const solveChallenge = async (challenge, bits) => {
  for (let nonce = 0; nonce < 4294967296; nonce += 256) {
    const hashes = await Promise.all(
      Array.from({ length: 256 }, (_, i) =>
        crypto.subtle.digest('SHA-256', encoder.encode(`${challenge}:${nonce + i}`)),
      ),
    );
    const index = hashes.findIndex(hash => leadingZeroBits(new Uint8Array(hash)) >= bits);
    if (index >= 0) return nonce + index;
    await wait(0);
  }
  throw apiError('arbejde');
};

/** `fits` says whether an answer holds what was asked for. One that does not counts as no answer. */
export const postJson = async (body, url, fits = () => true) => {
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw apiError('net');
  }
  const data = await readAnswer(response);
  if (!response.ok || !data || !fits(data)) throw apiError(data?.error || 'net');
  return data;
};

const isChallenge = start => typeof start.c === 'string' && Number.isInteger(start.bits);

export const startChallenge = url => {
  const asked = postJson({ action: 'start' }, url, isChallenge);
  const task = (pendingChallenges[url] = asked.then(async start => {
    const startedAt = Date.now();
    return { challenge: start.c, nonce: await solveChallenge(start.c, start.bits), startedAt };
  }));
  task.catch(() => {
    if (pendingChallenges[url] === task) pendingChallenges[url] = null;
  });
  return task;
};

export const submitWithProof = async (body, url, fits) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    const task = await (pendingChallenges[url] || startChallenge(url)).catch(() =>
      startChallenge(url),
    );
    if (Date.now() - task.startedAt > OLDEST_MS) {
      pendingChallenges[url] = null;
      continue;
    }
    const delay = YOUNGEST_MS - (Date.now() - task.startedAt);
    if (delay > 0) await wait(delay);
    try {
      const result = await postJson({ ...body, c: task.challenge, n: task.nonce }, url, fits);
      pendingChallenges[url] = null;
      return result;
    } catch (error) {
      if (error.code === 'tid') {
        await wait(YOUNGEST_MS - ((Date.now() - task.startedAt) % YOUNGEST_MS));
        continue;
      }
      pendingChallenges[url] = null;
      if (error.code !== 'token' && error.code !== 'arbejde') throw error;
    }
  }
  throw apiError('net');
};
