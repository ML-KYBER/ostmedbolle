import { readStored, writeStored } from '../core/helpers.js';

export const RATING_API = '/api/bedom.php';
export const FALLBACK_ERROR = 'Det gik ikke. Prøv igen om lidt.';
export const pendingChallenges = {};
export const communityScores = { bySlug: null, fetchedAt: 0, minimumCount: 5 };

const encoder = new TextEncoder();

const apiError = code => Object.assign(new Error(code), { code });

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export const browserId = () => {
  let id = readStored('bmo-enhed');
  if (typeof id !== 'string' || !/^[0-9a-f]{64}$/.test(id)) {
    id = [...crypto.getRandomValues(new Uint8Array(32))]
      .map(byte => byte.toString(16).padStart(2, '0'))
      .join('');
    writeStored('bmo-enhed', id);
  }
  return id;
};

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

export const postJson = async (body, url = RATING_API) => {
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
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw apiError(data.error || 'net');
  return data;
};

export const rememberCommunityScore = (slug, entry) => {
  if (communityScores.bySlug) communityScores.bySlug[slug] = entry;
};

export const fetchCommunityScores = async () => {
  if (communityScores.bySlug && Date.now() - communityScores.fetchedAt < 60000)
    return communityScores.bySlug;
  try {
    const response = await fetch(RATING_API, { cache: 'no-store' });
    if (response.ok) {
      const data = await response.json();
      communityScores.bySlug = data.steder || {};
      communityScores.minimumCount = data.fra || communityScores.minimumCount;
      communityScores.fetchedAt = Date.now();
    }
  } catch {}
  return communityScores.bySlug || {};
};

export const startChallenge = (url = RATING_API) => {
  const task = (pendingChallenges[url] = postJson({ action: 'start' }, url).then(async start => {
    const startedAt = Date.now();
    return { challenge: start.c, nonce: await solveChallenge(start.c, start.bits), startedAt };
  }));
  task.catch(() => {
    if (pendingChallenges[url] === task) pendingChallenges[url] = null;
  });
  return task;
};

export const submitWithProof = async (body, url = RATING_API) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    const task = await (pendingChallenges[url] || startChallenge(url)).catch(() =>
      startChallenge(url),
    );
    if (Date.now() - task.startedAt > 25 * 60000) {
      pendingChallenges[url] = null;
      continue;
    }
    const delay = 4200 - (Date.now() - task.startedAt);
    if (delay > 0) await wait(delay);
    try {
      const result = await postJson({ ...body, c: task.challenge, n: task.nonce }, url);
      pendingChallenges[url] = null;
      return result;
    } catch (error) {
      if (error.code === 'tid') {
        await wait(4200 - ((Date.now() - task.startedAt) % 4200));
        continue;
      }
      pendingChallenges[url] = null;
      if (error.code !== 'token' && error.code !== 'arbejde') throw error;
    }
  }
  throw apiError('net');
};
