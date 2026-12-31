import { randomBytes } from 'node:crypto';
import { PRF_INPUT, SoftAuthenticator, b64u } from '../../support/studio/authenticator.mjs';
import {
  advance,
  check,
  cli,
  failure,
  freshWindow,
  getRoute,
  invite,
  origin,
  register,
  request,
  shared,
  strip,
} from './common.mjs';

async function theInviteIsNamed() {
  const badName = cli('inviter', '<script>');
  check('cli: inviter refuses a bad name', badName.code === 2, badName.out);
  shared.first = invite('inviter', 'Test A');
  check(
    'cli: inviter prints a link with the code in the fragment',
    shared.first.exit === 0 &&
      shared.first.code !== null &&
      /https:\/\/studio\.ostmedbolle\.dk\/#invit=/.test(shared.first.out),
    shared.first.out,
  );
  const seen = await request('invit-se', { body: { kode: shared.first.code } });
  check(
    'invit-se: names the invitee',
    seen.status === 200 && seen.json.navn === 'Test A',
    seen.json,
  );
  shared.unknown = await request('invit-se', { body: { kode: b64u(randomBytes(32)) } });
  const malformed = await request('invit-se', { body: { kode: 'abc' } });
  const missing = await request('invit-se', { body: {} });
  check(
    'invit-se: unknown, malformed and missing codes answer 404 mangler',
    failure(shared.unknown, 404, 'mangler') &&
      failure(malformed, 404, 'mangler') &&
      failure(missing, 404, 'mangler'),
  );

  const start = await request('opret-start', { body: { kode: shared.first.code } });
  shared.valg = start.json?.valg;
  check(
    'opret-start: creation options as the spec',
    start.status === 200 &&
      shared.valg.rp.id === 'localhost' &&
      shared.valg.rp.name === 'BMO Studio' &&
      shared.valg.user.name === 'Test A' &&
      shared.valg.user.displayName === 'Test A' &&
      Buffer.from(shared.valg.user.id, 'base64url').length === 16 &&
      Buffer.from(shared.valg.challenge, 'base64url').length === 32,
    shared.valg,
  );
}

async function theOptionsFollowTheSpec() {
  check(
    'opret-start: algorithms -8, -7, -257 in order',
    JSON.stringify(shared.valg.pubKeyCredParams.map(item => item.alg)) === '[-8,-7,-257]',
  );
  check(
    'opret-start: resident key, UV required, no attestation, 120 s',
    shared.valg.authenticatorSelection.residentKey === 'required' &&
      shared.valg.authenticatorSelection.userVerification === 'required' &&
      shared.valg.attestation === 'none' &&
      shared.valg.timeout === 120000 &&
      Array.isArray(shared.valg.excludeCredentials) &&
      shared.valg.excludeCredentials.length === 0,
  );
  check('opret-start: PRF input', shared.valg.extensions?.prf?.eval?.first === PRF_INPUT);

  shared.authA = new SoftAuthenticator({ origin });
  const raw = shared.authA.register(shared.valg);
  check(
    'authenticator gives PRF results to strip',
    typeof raw.clientExtensionResults.prf.results.first === 'string',
  );
  const withResults = await request('opret-slut', {
    body: { kode: shared.first.code, svar: raw, prf: true },
  });
  check(
    'opret-slut: refuses a body that carries PRF results',
    failure(withResults, 400, 'format'),
    withResults.text,
  );
  const noPrfFlag = await request('opret-slut', {
    body: { kode: shared.first.code, svar: strip(raw) },
  });
  check('opret-slut: prf flag required', failure(noPrfFlag, 400, 'format'));
  const notObject = await request('opret-slut', {
    body: { kode: shared.first.code, svar: 'x', prf: true },
  });
  check('opret-slut: svar must be an object', failure(notObject, 400, 'format'));

  const consumed = [];
  for (const [name, tweak] of [
    ['wrong origin', { origin: 'http://evil.example' }],
    ['wrong rpId', { rpId: 'evil.example' }],
    ['no UV', { flags: { uv: false } }],
  ]) {
    const again = await request('opret-start', { body: { kode: shared.first.code } });
    consumed.push(again.json.valg);
    const bad = await request('opret-slut', {
      body: {
        kode: shared.first.code,
        svar: strip(shared.authA.register(again.json.valg, tweak)),
        prf: true,
      },
    });
    check(`opret-slut: ${name} refused`, failure(bad, 422, 'ugyldig'), bad.text);
  }
  const replayRegistration = await request('opret-slut', {
    body: { kode: shared.first.code, svar: strip(shared.authA.register(consumed[0])), prf: true },
  });
  check(
    'opret-slut: a used challenge is refused',
    failure(replayRegistration, 422, 'ugyldig'),
    replayRegistration.text,
  );
}

async function theFirstPasskeyIsRegistered() {
  const created = await register(shared.authA, shared.first.code);
  shared.me = created.json;
  check(
    'opret-slut: answers as mig and sets the session',
    created.status === 200 &&
      shared.me.inde === true &&
      shared.me.medlem.navn === 'Test A' &&
      /^[0-9a-f]{16}$/.test(shared.me.passkey.id) &&
      !('prf' in shared.me.passkey) &&
      shared.me.trin <= 1 &&
      shared.me.handling === 'laas-op' &&
      created.cookie?.length === 43,
    created.text,
  );
  check(
    'session cookie attributes',
    /^studio=[A-Za-z0-9_-]{43}; Max-Age=43200; Path=\/; HttpOnly; SameSite=Strict$/.test(
      created.line ?? '',
    ),
    created.line,
  );
  shared.cookieA = created.cookie;
  const mine = await getRoute('mig', shared.cookieA);
  check(
    'mig: logged in',
    mine.json?.inde === true &&
      mine.json.medlem.id === shared.me.medlem.id &&
      mine.json.udloeber > 0,
    mine.json,
  );
  const anonymous = await getRoute('mig');
  check(
    'mig: no cookie is inde:false',
    anonymous.status === 200 &&
      anonymous.json.inde === false &&
      Object.keys(anonymous.json).length === 2,
  );

  shared.usedSee = await request('invit-se', { body: { kode: shared.first.code } });
  const usedStart = await request('opret-start', { body: { kode: shared.first.code } });
  check(
    'a used invite answers 404 mangler',
    failure(shared.usedSee, 404, 'mangler') && failure(usedStart, 404, 'mangler'),
  );
  const again = invite('inviter', 'Test A');
  check(
    'cli: inviter refuses an existing member',
    again.exit === 1 && again.code === null,
    again.out,
  );

  shared.second = invite('inviter', 'Test B');
  advance(86401);
  shared.expired = await request('invit-se', { body: { kode: shared.second.code } });
}

export async function invitingAndRegistering() {
  await theInviteIsNamed();
  await theOptionsFollowTheSpec();
  await theFirstPasskeyIsRegistered();
}

export async function expiredAndReusedInvites() {
  check('an expired invite answers 404 mangler', failure(shared.expired, 404, 'mangler'));
  check(
    'unknown, used and expired answer alike',
    shared.expired.text === shared.unknown.text && shared.usedSee.text === shared.unknown.text,
  );
  const resent = invite('inviter', 'Test B');
  const oldSee = await request('invit-se', { body: { kode: shared.second.code } });
  check(
    'cli: a new invite for the same name replaces the old one',
    resent.exit === 0 && failure(oldSee, 404, 'mangler'),
  );
  shared.authB = new SoftAuthenticator({ origin, alg: -7, counter: 5 });
  shared.createdB = await register(shared.authB, resent.code);
  check(
    'second member registers with ES256 and a counter',
    shared.createdB.status === 200 && shared.createdB.json.medlem.navn === 'Test B',
    shared.createdB.text,
  );

  freshWindow();
  shared.loginStart = await request('ind-start');
  shared.options = shared.loginStart.json?.valg;
}
