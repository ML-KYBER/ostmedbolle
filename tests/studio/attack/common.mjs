import crypto from 'node:crypto';
import http from 'node:http';
import { studioAdmin } from '../../support/studio-server.mjs';
import { createStudioSuite } from '../../support/studio-suite.mjs';
import { freePort } from '../../support/server.mjs';
import { createStudioSite } from '../../support/studio-site.mjs';

export const port = await freePort();

export const origin = `http://localhost:${port}`;

export const table = new Map();

export const suite = createStudioSuite();

/** Counts a check for the group that its name starts with, for the table at the end. */
export const check = (name, condition, detail) => {
  const group = name.split(':')[0];
  const row = table.get(group) ?? { ok: 0, fail: 0 };
  row[condition ? 'ok' : 'fail'] += 1;
  table.set(group, row);
  return suite.check(name, condition, detail);
};

export const site = createStudioSite('studio-attack', { STUDIO_PORT: String(port) });

export const { data, sql, phpRaw } = site;

export const baseEnv = site.env;

export const admin = (args, env = baseEnv) => studioAdmin(env, args);

export const phpRun = (code, args = []) => site.php(code, args);

export const clearLimits = () => sql('DELETE FROM forsoeg');

export const { mint } = site;

export const memberA = mint('Test A');

export const memberB = mint('Test B');

export const memberStale = mint('Test A');

export const A = memberA.cookie;

export const B = memberB.cookie;

export const stale = memberStale.cookie;

export const secrets = new Set([A, B, stale]);

export const ed = crypto.generateKeyPairSync('ed25519');

export const ml = crypto.generateKeyPairSync('ml-dsa-87');

export const serverLog = [];

export const answers = [];

export function raw(target, { method = 'GET', headers = {}, body } = {}) {
  return new Promise(resolve => {
    const clean = Object.fromEntries(Object.entries(headers).filter(([, v]) => v !== null));
    const begun = process.hrtime.bigint();
    const req = http.request(
      { host: '127.0.0.1', port, path: target, method, headers: clean },
      res => {
        const parts = [];
        res.on('data', part => parts.push(part));
        res.on('end', () => {
          const ms = Number(process.hrtime.bigint() - begun) / 1e6;
          const text = Buffer.concat(parts).toString();
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          const answer = {
            target,
            method,
            status: res.statusCode,
            headers: res.headers,
            text,
            json,
            ms,
          };
          answers.push(answer);
          resolve(answer);
        });
      },
    );
    req.on('error', error => {
      const answer = {
        target,
        status: 0,
        headers: {},
        text: `${method} ${error.code}`,
        json: null,
        ms: 0,
      };
      answers.push(answer);
      resolve(answer);
    });
    if (body !== undefined) req.write(body);
    req.end();
  });
}

export function request(query, { method = 'GET', body, rawBody, cookie, headers = {} } = {}) {
  const head = { 'User-Agent': 'bollekort-build/1.0', 'Sec-Fetch-Site': 'same-origin' };
  if (method === 'POST') {
    head.Origin = origin;
    head['Content-Type'] = 'application/json';
  }
  if (cookie) head.Cookie = `studio=${cookie}`;
  const payload = rawBody ?? (body === undefined ? undefined : JSON.stringify(body));
  return raw(`/api.php?${query}`, { method, headers: { ...head, ...headers }, body: payload });
}

export const get = (h, query = '', cookie = A, headers) =>
  request(`h=${h}${query ? '&' + query : ''}`, { cookie, headers });

export const post = (h, body, cookie = A, headers) =>
  request(`h=${h}`, { method: 'POST', body, cookie, headers });

export const refused = (r, status, code, field) =>
  r.status === status &&
  r.json?.ok === false &&
  r.json.fejl === code &&
  (field === undefined || r.json.felt === field);

export const brief = r => `${r.status} ${r.text.slice(0, 160)}`;

export const routes = [];

export const shared = {};

export const invite = name =>
  /#invit=([A-Za-z0-9_-]{43})\n/.exec(admin(['inviter', name]).stdout)?.[1];

export const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

export const leafHash = text =>
  crypto
    .createHash('sha256')
    .update(Buffer.concat([Buffer.from([0]), Buffer.from(text)]))
    .digest();

export const merkle = hashes => {
  if (hashes.length === 0) return crypto.createHash('sha256').digest();
  if (hashes.length === 1) return hashes[0];
  let k = 1;
  while (k * 2 < hashes.length) k *= 2;
  return crypto
    .createHash('sha256')
    .update(Buffer.concat([Buffer.from([1]), merkle(hashes.slice(0, k)), merkle(hashes.slice(k))]))
    .digest();
};

export const iso = t => new Date(t * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');

export const publish = async () => {
  const start = await post('udgiv-start', {});
  const { nr, tid, noegle, log, blade } = start.json ?? {};
  const rod = merkle((blade ?? []).map(leafHash)).toString('hex');
  const message = Buffer.from(['bmo-studio/v1/udgivet', nr, iso(tid), noegle, rod, log].join('\n'));
  const body = {
    nr,
    rod,
    ed: crypto.sign(null, message, ed.privateKey).toString('base64url'),
    ml: crypto.sign(null, message, ml.privateKey).toString('base64url'),
  };
  return { start, body, slut: await post('udgiv-slut', body), message };
};

export const box = () =>
  Buffer.concat([Buffer.from([1, 1]), crypto.randomBytes(80)]).toString('base64url');
