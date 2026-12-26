import { randomBytes } from 'node:crypto';
import { PRF_INPUT, SoftAuthenticator, b64u } from '../../support/studio/authenticator.mjs';
import { createStudioSuite } from '../../support/studio/suite.mjs';

export const { check, finish } = createStudioSuite();

export const PROD = { origin: 'https://studio.ostmedbolle.dk', rpId: 'studio.ostmedbolle.dk' };
export const LOCAL = { origin: 'http://localhost:8793', rpId: 'localhost' };
export const ALGS = [-7, -8, -257];

export const libraryFiles = ['webauthn.php', 'cbor.php'];

export const cases = [];
export const expectations = new Map();
export const record = (name, problems) => check(name, problems.length === 0, problems.join('; '));

export function expectCase(name, call, expected) {
  if (expectations.has(name)) throw new Error(`duplicate case ${name}`);
  cases.push({ name, ...call });
  expectations.set(name, expected);
}

export const same = (label, actual, wanted) =>
  actual === wanted
    ? []
    : [`${label} is ${JSON.stringify(actual)}, wanted ${JSON.stringify(wanted)}`];

export function creation(site, extensions = { prf: { eval: { first: PRF_INPUT } } }) {
  return {
    challenge: b64u(randomBytes(32)),
    rp: { id: site.rpId, name: 'BMO Studio' },
    user: { id: b64u(randomBytes(16)), name: 'Test A', displayName: 'Test A' },
    pubKeyCredParams: ALGS.map(alg => ({ type: 'public-key', alg })),
    extensions,
  };
}

export function request(site) {
  return {
    challenge: b64u(randomBytes(32)),
    rpId: site.rpId,
    allowCredentials: [],
    userVerification: 'required',
    extensions: { prf: { eval: { first: PRF_INPUT } } },
  };
}

export function registration(
  name,
  { site = PROD, auth, tweak = {}, expected, server = {}, edit, options },
) {
  const creationOptions = options ?? creation(site);
  const response = auth.register(creationOptions, { origin: site.origin, ...tweak });
  edit?.(response);
  expectCase(
    name,
    {
      fn: 'registration',
      response,
      challenge: server.challenge ?? creationOptions.challenge,
      origin: server.origin ?? site.origin,
      rpId: server.rpId ?? site.rpId,
    },
    expected,
  );
  return { response, options: creationOptions };
}

export function assertion(
  name,
  { site = PROD, auth, tweak = {}, expected, stored = {}, server = {}, edit },
) {
  const options = request(site);
  const response = auth.assert(options, { origin: site.origin, ...tweak });
  edit?.(response);
  expectCase(
    name,
    {
      fn: 'assertion',
      response,
      challenge: server.challenge ?? options.challenge,
      origin: server.origin ?? site.origin,
      rpId: server.rpId ?? site.rpId,
      publicKey: b64u(stored.publicKey ?? auth.cosePublicKey()),
      alg: stored.alg ?? auth.alg,
      storedCount: stored.count ?? 0,
    },
    expected,
  );
}

export function enrolled(settings = {}, site = PROD) {
  const auth = new SoftAuthenticator({ origin: site.origin, ...settings });
  auth.register(creation(site));
  return auth;
}

export const fresh = (settings = {}) => new SoftAuthenticator({ origin: PROD.origin, ...settings });
