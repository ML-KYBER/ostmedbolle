import { hash } from 'node:crypto';

/** Speaks to one endpoint the way the page does. A header set to null is left out. */
export const createClient = (address, endpoint) => {
  const send = async (method, body, headers = {}) => {
    const all = { 'Content-Type': 'application/json', Origin: address, ...headers };
    const response = await fetch(`${address}/api/${endpoint}`, {
      method,
      headers: Object.fromEntries(Object.entries(all).filter(([, value]) => value !== null)),
      body: typeof body === 'object' ? JSON.stringify(body) : body,
    });
    const text = await response.text();
    try {
      return { status: response.status, data: JSON.parse(text) };
    } catch {
      return { status: response.status, data: text };
    }
  };
  return {
    send,
    get: () => send('GET', undefined, { 'Content-Type': null, Origin: null }),
    post: (body, headers) => send('POST', body, headers),
  };
};

const leadingZeroBits = bytes => {
  const first = bytes.findIndex(byte => byte);
  return first * 8 + Math.clz32(bytes[first]) - 24;
};

/** The proof of work: the number that gives a hash with enough zeros in front. */
export const solve = (challenge, bits) => {
  let nonce = 0;
  while (leadingZeroBits(hash('sha256', `${challenge}:${nonce}`, 'buffer')) < bits) nonce++;
  return nonce;
};
