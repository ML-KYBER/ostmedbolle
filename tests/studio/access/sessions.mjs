import { randomBytes } from 'node:crypto';
import { PRF_INPUT, b64u } from '../../support/studio/authenticator.mjs';
import {
  advance,
  check,
  failure,
  freshWindow,
  getRoute,
  login,
  remember,
  request,
  shared,
  stepUp,
  strip,
} from './common.mjs';

export async function loggingIn() {
  check(
    'ind-start: request options as the spec',
    shared.loginStart.status === 200 &&
      shared.options.rpId === 'localhost' &&
      shared.options.userVerification === 'required' &&
      shared.options.timeout === 120000 &&
      Array.isArray(shared.options.allowCredentials) &&
      shared.options.allowCredentials.length === 0 &&
      shared.options.extensions?.prf?.eval?.first === PRF_INPUT &&
      Buffer.from(shared.options.challenge, 'base64url').length === 32,
    shared.options,
  );
  const answer = shared.authA.assert(shared.options);
  const loggedIn = remember(await request('ind-slut', { body: { svar: strip(answer) } }));
  check(
    'ind-slut: logs in',
    loggedIn.status === 200 &&
      loggedIn.json.inde === true &&
      loggedIn.json.medlem.navn === 'Test A' &&
      loggedIn.cookie &&
      loggedIn.cookie !== shared.cookieA,
    loggedIn.text,
  );
  const replay = await request('ind-slut', { body: { svar: strip(answer) } });
  check('ind-slut: a replayed challenge is refused', failure(replay, 422, 'ugyldig'), replay.text);

  const late = await request('ind-start');
  advance(121);
  const lateAnswer = await request('ind-slut', {
    body: { svar: strip(shared.authA.assert(late.json.valg)) },
  });
  check(
    'ind-slut: an expired challenge is refused',
    failure(lateAnswer, 422, 'ugyldig'),
    lateAnswer.text,
  );
  const wrongOrigin = await login(shared.authA, { origin: 'http://evil.example' });
  check('ind-slut: wrong origin refused', failure(wrongOrigin, 422, 'ugyldig'), wrongOrigin.text);
  const wrongRp = await login(shared.authA, { rpId: 'evil.example' });
  check('ind-slut: wrong rpId refused', failure(wrongRp, 422, 'ugyldig'), wrongRp.text);

  advance(601);
  const noUv = await login(shared.authA, { flags: { uv: false } });
  check('ind-slut: no UV refused', failure(noUv, 422, 'ugyldig'), noUv.text);
  const badSignature = await login(shared.authA, { badSignature: true });
  check(
    'ind-slut: a bad signature is refused',
    failure(badSignature, 422, 'ugyldig'),
    badSignature.text,
  );
  const wrongHandle = await login(shared.authA, {
    userHandle: Buffer.from(shared.createdB.json.medlem.id),
  });
  check(
    'ind-slut: a foreign user handle is refused',
    failure(wrongHandle, 422, 'ugyldig'),
    wrongHandle.text,
  );

  const loginB = await login(shared.authB);
  check(
    'ind-slut: counter 6 over 5 passes',
    loginB.status === 200 && loginB.json.medlem.navn === 'Test B',
    loginB.text,
  );
  const backwards = await login(shared.authB, { counter: 3 });
  check(
    'ind-slut: a counter going back is refused',
    failure(backwards, 422, 'ugyldig'),
    backwards.text,
  );

  advance(601);
  const planted = b64u(randomBytes(32));
  const adopted = await login(shared.authA, {}, planted);
  check(
    'a cookie set before login is not adopted',
    adopted.status === 200 && adopted.cookie && adopted.cookie !== planted,
    adopted.line,
  );
  const plantedUse = await getRoute('test-ind', planted);
  check('the planted cookie stays logged out', failure(plantedUse, 401, 'ind'));
  shared.cookieA2 = adopted.cookie;
  const oldSession = await getRoute('test-ind', loggedIn.cookie);
  check('the earlier session still works', oldSession.status === 200);
  const swapped = await login(shared.authA, {}, loggedIn.cookie);
  const swappedOld = await getRoute('test-ind', loggedIn.cookie);
  check(
    'a new login deletes the session it was sent with',
    swapped.status === 200 && failure(swappedOld, 401, 'ind'),
  );
  shared.cookieA3 = swapped.cookie;

  const fresh = await request('test-trin', { cookie: shared.cookieA2, body: { tal: 1 } });
  check(
    'step-up: fresh login counts as Face ID',
    fresh.status === 200 && fresh.json.tal === 1,
    fresh.text,
  );
  advance(301);
  shared.stale = await request('test-trin', { cookie: shared.cookieA2, body: { tal: 2 } });
}

export async function steppingUp() {
  check(
    'step-up: older than 5 minutes needs Face ID',
    failure(shared.stale, 403, 'trin', { handling: 'ret' }),
    shared.stale.text,
  );
  const forEditing = { cookie: shared.cookieA2, body: { handling: 'ret' } };
  const trinStart = await request('trin-start', forEditing);
  const allowed = trinStart.json?.valg?.allowCredentials ?? [];
  check(
    'trin-start: allowCredentials are the passkeys of the member',
    allowed.length === 1 &&
      allowed[0].type === 'public-key' &&
      Buffer.from(allowed[0].id, 'base64url').equals(shared.authA.credentialId),
    allowed,
  );
  const crossSession = await request('trin-slut', {
    cookie: shared.cookieA3,
    body: { svar: strip(shared.authA.assert(trinStart.json.valg)), handling: 'ret' },
  });
  check(
    'trin-slut: a challenge from another session is refused',
    failure(crossSession, 422, 'ugyldig'),
    crossSession.text,
  );
  for (const handling of [undefined, 'alt', ['ret']]) {
    const unknown = await request('trin-start', { cookie: shared.cookieA2, body: { handling } });
    check(
      `trin-start: ${handling} is no kind of action`,
      failure(unknown, 422, 'ugyldig', { felt: 'handling' }),
      unknown.text,
    );
  }
  const swapped = await request('trin-start', forEditing);
  const asAnother = await request('trin-slut', {
    cookie: shared.cookieA2,
    body: { svar: strip(shared.authA.assert(swapped.json.valg)), handling: 'skift' },
  });
  check(
    'trin-slut: a challenge for one kind is no good for another',
    failure(asAnother, 422, 'ugyldig'),
    asAnother.text,
  );
  const asLogin = await request('trin-start', forEditing);
  const loginWithTrin = await request('ind-slut', {
    body: { svar: strip(shared.authA.assert(asLogin.json.valg)) },
  });
  check(
    'ind-slut: a step-up challenge is refused for login',
    failure(loginWithTrin, 422, 'ugyldig'),
    loginWithTrin.text,
  );

  advance(601);
  const foreign = await stepUp(shared.authB, shared.cookieA2, { ignoreAllowList: true });
  check(
    'trin-slut: a passkey of another member is refused',
    failure(foreign, 422, 'ugyldig'),
    foreign.text,
  );
  const stepped = await stepUp(shared.authA, shared.cookieA2);
  check(
    'trin-slut: answers trin 0',
    stepped.status === 200 && stepped.json.trin === 0,
    stepped.text,
  );
  const afterStep = await request('test-trin', { cookie: shared.cookieA2, body: { tal: 3 } });
  check(
    'step-up: the request passes after Face ID',
    afterStep.status === 200 && afterStep.json.tal === 3,
  );
  const trinMe = await getRoute('mig', shared.cookieA2);
  check(
    'mig: trin counts seconds since Face ID',
    trinMe.json.trin >= 0 && trinMe.json.trin <= 2,
    trinMe.json,
  );
  const noSessionTrin = await request('trin-start');
  check('trin-start needs a session', failure(noSessionTrin, 401, 'ind'));

  const noOrigin = await request('ind-start', { headers: { Origin: null } });
  const otherOrigin = await request('ind-start', { headers: { Origin: 'http://evil.example' } });
  const crossSite = await request('ind-start', { headers: { 'Sec-Fetch-Site': 'cross-site' } });
  const crossSiteGet = await getRoute('mig', shared.cookieA2, { 'Sec-Fetch-Site': 'cross-site' });
  check('a request without Origin is refused', failure(noOrigin, 403, 'oprindelse'));
  check('a request with another Origin is refused', failure(otherOrigin, 403, 'oprindelse'));
  check(
    'Sec-Fetch-Site: cross-site is refused',
    failure(crossSite, 403, 'oprindelse') && failure(crossSiteGet, 403, 'oprindelse'),
  );

  advance(601);
  const idle = await login(shared.authA);
  advance(1801);
  shared.idleUse = await getRoute('test-ind', idle.cookie);
}

export async function sessionsEnd() {
  check('a session ends after 30 idle minutes', failure(shared.idleUse, 401, 'ind'));
  const long = await login(shared.authA);
  let alive = true;
  for (let step = 0; step < 25; step++) {
    advance(1700);
    alive = alive && (await getRoute('mig', long.cookie)).json.inde === true;
  }
  check('an active session lives 12 hours', alive);
  advance(1700);
  const longUse = await getRoute('test-ind', long.cookie);
  check('a session ends after 12 hours', failure(longUse, 401, 'ind'));

  freshWindow();
  const limits = [];
  for (let i = 0; i < 11; i++) limits.push(await request('ind-start'));
  check(
    'ind-start: 10 per 10 minutes per client',
    limits.slice(0, 10).every(item => item.status === 200) &&
      limits[10].status === 429 &&
      limits[10].json?.fejl === 'ofte' &&
      limits[10].json.vent > 0,
    limits[10].text,
  );
  freshWindow();
  const session = await login(shared.authA);
  shared.perPasskey = [session];
  for (let i = 0; i < 20; i++) shared.perPasskey.push(await stepUp(shared.authA, session.cookie));
}
