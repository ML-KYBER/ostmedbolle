import http from 'node:http';

const COOKIE = 'studio=';

const asJson = text => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const answerOf = (response, text) => {
  const line = (response.headers['set-cookie'] ?? []).find(item => item.startsWith(COOKIE));
  return {
    status: response.statusCode,
    headers: response.headers,
    text,
    json: asJson(text),
    line,
    cookie: line ? line.slice(COOKIE.length).split(';')[0] : null,
  };
};

const headersFor = (origin, method, headers, cookie) => {
  const all = { 'User-Agent': 'bollekort-build/1.0', 'Sec-Fetch-Site': 'same-origin', ...headers };
  if (method === 'POST' && !('Origin' in headers)) all.Origin = origin;
  if (method === 'POST' && !('Content-Type' in headers)) all['Content-Type'] = 'application/json';
  if (cookie) all.Cookie = `${COOKIE}${cookie}`;
  return Object.fromEntries(Object.entries(all).filter(([, value]) => value !== null));
};

const payloadOf = (method, body) => {
  if (method !== 'POST' || body === undefined) return undefined;
  return typeof body === 'string' ? body : JSON.stringify(body);
};

/**
 * Calls Studio's API from outside the browser, with every header under the caller's control.
 * A header set to null is left out, `via` sends the request to another address of the same server.
 */
export const createStudioClient = port => {
  const origin = `http://localhost:${port}`;
  const request = (query, { method = 'GET', body, headers = {}, cookie, via } = {}) =>
    new Promise((resolve, reject) => {
      const to = {
        host: via?.host ?? '127.0.0.1',
        port: via?.port ?? port,
        path: `/api.php?${query}`,
        method,
        headers: headersFor(origin, method, headers, cookie),
      };
      const outgoing = http.request(to, response => {
        const parts = [];
        response.on('data', chunk => parts.push(chunk));
        response.on('end', () => resolve(answerOf(response, Buffer.concat(parts).toString())));
      });
      outgoing.on('error', reject);
      const payload = payloadOf(method, body);
      if (payload !== undefined) outgoing.write(payload);
      outgoing.end();
    });
  return {
    request,
    get: (handling, cookie, headers) => request(`h=${handling}`, { cookie, headers }),
    post: (handling, body, cookie, headers) =>
      request(`h=${handling}`, { method: 'POST', body: body ?? {}, cookie, headers }),
  };
};

/** Calls the API as the signed in member of a suite, a body makes it a change. */
export const answerAsMember = async (server, handling, query = '', body = null) => {
  const init = { headers: { 'Sec-Fetch-Site': 'same-origin', Cookie: `${COOKIE}${server.token}` } };
  if (body) {
    init.method = 'POST';
    init.headers.Origin = server.base;
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const reply = await fetch(`${server.base}/api.php?h=${handling}${query}`, init);
  return { status: reply.status, body: await reply.json() };
};

export const callAsMember = async (...call) => (await answerAsMember(...call)).body;
