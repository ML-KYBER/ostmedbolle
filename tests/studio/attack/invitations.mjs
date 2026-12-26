import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SoftAuthenticator } from '../../support/studio/authenticator.mjs';
import { clearLimits } from '../../support/studio/server.mjs';
import {
  baseEnv,
  brief,
  check,
  data,
  get,
  median,
  origin,
  post,
  refused,
  secrets,
  shared,
  sql,
} from './common.mjs';

export async function guessedInvites() {
  const headerSets = new Set();
  for (let round = 0; round < 15; round++) {
    clearLimits(baseEnv);
    for (const kind of round % 2
      ? ['expired', 'used', 'unknown']
      : ['unknown', 'used', 'expired']) {
      const r = await post('invit-se', { kode: shared.kinds[kind]() }, null);
      shared.times[kind].push(r.ms);
      shared.bodies.add(`${r.status} ${r.text}`);
      headerSets.add(
        Object.keys(r.headers)
          .filter(k => k !== 'date')
          .sort()
          .join(','),
      );
    }
  }
  check(
    'invite: unknown, used and expired give the same status and body',
    shared.bodies.size === 1 && [...shared.bodies][0] === '404 {"ok":false,"fejl":"mangler"}',
    [...shared.bodies],
  );
  check('invite: and the same headers', headerSets.size === 1, [...headerSets]);
  const medians = Object.fromEntries(
    Object.entries(shared.times).map(([k, l]) => [k, Math.round(median(l) * 10) / 10]),
  );
  const spreadMs = Math.max(...Object.values(medians)) - Math.min(...Object.values(medians));
  check(
    'invite: unknown, used and expired answer alike in time (medians within 15 ms)',
    spreadMs < 15,
    medians,
  );
  clearLimits(baseEnv);
  for (const kode of [
    'x',
    'a'.repeat(1000),
    5,
    null,
    ['a'],
    { a: 1 },
    '../../etc/passwd',
    "' OR 1=1 --",
  ]) {
    const r = await post('invit-se', { kode }, null);
    check(
      `invite: kode ${JSON.stringify(kode).slice(0, 20)} answers like an unknown one`,
      r.status === 404 && r.text === '{"ok":false,"fejl":"mangler"}',
      brief(r),
    );
    if (r.status === 429) clearLimits(baseEnv);
  }
  clearLimits(baseEnv);

  shared.authenticator = new SoftAuthenticator({ alg: -8, origin });
  const forged = crypto.randomBytes(32).toString('base64url');
  const startReg = await post('opret-start', { kode: shared.freshCode }, forged);
  const answer = shared.authenticator.register(startReg.json?.valg);
  if (answer.clientExtensionResults?.prf) delete answer.clientExtensionResults.prf.results;
  const reg = await post('opret-slut', { kode: shared.freshCode, svar: answer, prf: true }, forged);
  const setCookie = [reg.headers['set-cookie'] ?? []].flat().join('\n');
  const issued = /studio=([A-Za-z0-9_-]+)/.exec(setCookie)?.[1];
  if (issued) secrets.add(issued);
  check('cookie: registration sets a session', reg.status === 200 && Boolean(issued), brief(reg));
  check('cookie: HttpOnly', /;\s*HttpOnly/i.test(setCookie));
  check('cookie: SameSite=Strict', /;\s*SameSite=Strict/i.test(setCookie));
  check('cookie: Path=/', /;\s*Path=\//i.test(setCookie));
  check('cookie: no Domain', !/;\s*Domain=/i.test(setCookie));
  check('cookie: Max-Age at most 12 hours', Number(/Max-Age=(\d+)/i.exec(setCookie)?.[1]) <= 43200);
  check('fixation: the forged cookie is not the one issued', issued !== forged);
  check(
    'fixation: the forged cookie is still no session',
    refused(await get('hjem', '', forged), 401, 'ind'),
  );
  const reuse = await post('opret-slut', { kode: shared.freshCode, svar: answer, prf: true }, null);
  check(
    'replay: the same registration again is refused',
    reuse.status >= 400 && reuse.status < 500 && !reuse.headers['set-cookie'],
    brief(reuse),
  );
  const logout = await post('ud', {}, issued);
  check(
    'logout: ud answers 200 with Clear-Site-Data',
    logout.status === 200 && /cookies/.test(logout.headers['clear-site-data'] ?? ''),
    brief(logout),
  );
  check('logout: the old cookie is dead', refused(await get('hjem', '', issued), 401, 'ind'));
}

export async function stolenAndOldCookies() {
  const loginWith = async (tweak = {}, before) => {
    clearLimits(baseEnv);
    const start = await post('ind-start', {}, null);
    if (before) before();
    const assertion = shared.authenticator.assert(start.json?.valg, tweak);
    if (assertion.clientExtensionResults?.prf) delete assertion.clientExtensionResults.prf.results;
    const r = await post('ind-slut', { svar: assertion }, null);
    const token = /studio=([A-Za-z0-9_-]+)/.exec(
      [r.headers['set-cookie'] ?? []].flat().join('\n'),
    )?.[1];
    if (token) secrets.add(token);
    return { r, assertion, token };
  };
  const goodLogin = await loginWith({ counter: 50 });
  check(
    'webauthn: a good assertion logs in',
    goodLogin.r.status === 200 && Boolean(goodLogin.token),
    brief(goodLogin.r),
  );
  const replay = await post('ind-slut', { svar: goodLogin.assertion }, null);
  check(
    'webauthn: a replayed assertion is refused',
    refused(replay, 422, 'ugyldig') && !replay.headers['set-cookie'],
    brief(replay),
  );
  for (const [label, tweak] of [
    ['a wrong origin', { origin: 'https://evil.example' }],
    ['a look-alike origin', { origin: `${origin}.evil.example` }],
    ['a wrong rpId', { rpId: 'evil.example' }],
    ['no user-verified flag', { flags: { uv: false } }],
    ['no user-present flag', { flags: { up: false } }],
    ['a create type', { type: 'webauthn.create' }],
    ['crossOrigin true', { crossOrigin: true }],
    ['a counter going back', { counter: 10 }],
    ['a bad signature', { badSignature: true }],
  ]) {
    const attempt = await loginWith(tweak);
    check(
      `webauthn: ${label} is refused`,
      refused(attempt.r, 422, 'ugyldig') && !attempt.token,
      brief(attempt.r),
    );
  }
  const expired = await loginWith({ counter: 60 }, () =>
    fs.writeFileSync(path.join(data, 'test-offset'), '121', { mode: 0o600 }),
  );
  fs.rmSync(path.join(data, 'test-offset'), { force: true });
  check(
    'webauthn: a challenge older than 120 seconds is refused',
    refused(expired.r, 422, 'ugyldig') && !expired.token,
    brief(expired.r),
  );
  const afterAll = await loginWith({ counter: 70 });
  check(
    'webauthn: the passkey still logs in after the attacks',
    afterAll.r.status === 200 && Boolean(afterAll.token),
    brief(afterAll.r),
  );
  if (afterAll.token) await post('ud', {}, afterAll.token);
  if (goodLogin.token) await post('ud', {}, goodLogin.token);
  clearLimits(baseEnv);

  const placeIdx = await post('sted-gem', { sted: { ...shared.base, navn: 'Forsegl en' } });
  const placeIdy = await post('sted-gem', { sted: { ...shared.base, navn: 'Forsegl to' } });
  [shared.x, shared.y] = [placeIdx.json?.sted?.id, placeIdy.json?.sted?.id];
  shared.blobs = sql('SELECT id FROM sted WHERE id IN (?, ?)', [shared.x, shared.y]);
}
