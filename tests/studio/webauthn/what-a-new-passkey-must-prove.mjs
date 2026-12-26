import { randomBytes } from 'node:crypto';
import { CborRaw, SoftAuthenticator, b64u, cbor } from '../../support/studio-authenticator.mjs';
import {
  ALGS,
  LOCAL,
  PROD,
  assertion,
  creation,
  enrolled,
  expectCase,
  fresh,
  registration,
  same,
} from './common.mjs';

const badOrigins = {
  [PROD.origin]: [
    'http://studio.ostmedbolle.dk',
    'https://studio.ostmedbolle.dk:8443',
    'https://studio.ostmedbolle.dk:443',
    'https://studio.ostmedbolle.dk.',
    'https://x.studio.ostmedbolle.dk',
    'https://ostmedbolle.dk',
    'https://studio.ostmedbolle.dk.evil.example',
    'https://studio.ostmedbolle.dkx',
    'https://studio.ostmedbolle.dk/',
    'https://STUDIO.ostmedbolle.dk',
    'null',
    '',
  ],
  [LOCAL.origin]: [
    'https://localhost:8793',
    'http://localhost:8794',
    'http://localhost',
    'http://localhost.:8793',
    'http://127.0.0.1:8793',
    'http://localhost:87930',
    'http://sub.localhost:8793',
  ],
};

const registrationAttacks = [
  ['wrong challenge', {}, { challenge: b64u(randomBytes(32)) }, 'udfordring'],
  ['challenge that is not base64url', {}, { challenge: 'not+base64/' }, 'udfordring'],
  ['challenge with padding', {}, { challenge: b64u(randomBytes(32)) + '=' }, 'udfordring'],
  ['type webauthn.get', {}, { type: 'webauthn.get' }, 'slags'],
  ['type with a trailing space', {}, { type: 'webauthn.create ' }, 'slags'],
  ['crossOrigin true', {}, { crossOrigin: true }, 'kryds'],
  ['crossOrigin as a string', {}, { crossOrigin: 'false' }, 'klientdata'],
  ['a topOrigin', {}, { topOrigin: PROD.origin }, 'kryds'],
  ['rpIdHash of the parent domain', {}, { rpId: 'ostmedbolle.dk' }, 'rpid'],
  ['rpIdHash of another site', {}, { rpId: 'evil.example' }, 'rpid'],
  ['UP missing', {}, { flags: { up: false } }, 'up'],
  ['UV missing', {}, { flags: { uv: false } }, 'uv'],
  ['AT missing', {}, { flags: { at: false }, attestedData: false, extensions: null }, 'at'],
  ['authenticator data cut to 36 bytes', {}, { truncateTo: 36 }, 'data'],
  ['authenticator data cut to 37 bytes', {}, { truncateTo: 37 }, 'data'],
  ['authenticator data cut inside the credential id', {}, { truncateTo: 60 }, 'data'],
  ['authenticator data cut inside the key', {}, { truncateTo: 37 + 18 + 32 + 10 }, 'data'],
  ['extension data flagged but absent', {}, { extensions: null, flags: { ed: true } }, 'ed'],
  ['extension data that is not a map', {}, { extensions: new CborRaw([0x01]) }, 'ed'],
  ['extension data present but not flagged', {}, { flags: { ed: false } }, 'data'],
  ['trailing bytes after the authenticator data', {}, { trailing: Buffer.from([0]) }, 'data'],
  ['backup state without backup eligible', {}, { flags: { bs: true } }, 'data'],
  ['a credential id of 15 bytes', { credentialIdLength: 15 }, {}, 'id'],
  ['a credential id of 1024 bytes', { credentialIdLength: 1024 }, {}, 'id'],
  ['id and rawId that differ', {}, { idMismatch: true }, 'id'],
  ['an RSA key of 1024 bits', { alg: -257, rsaBits: 1024 }, {}, 'noegle'],
  ['an RSA key of 2047 bits', { alg: -257, rsaBits: 2047 }, {}, 'noegle'],
  ['an RSA key with exponent 1', { alg: -257 }, { key: 'weak-exponent' }, 'noegle'],
  ['a P-256 point that is not on the curve', { alg: -7 }, { key: 'off-curve' }, 'noegle'],
  ['a P-256 coordinate equal to the prime', { alg: -7 }, { key: 'not-canonical' }, 'noegle'],
  ['a small-order Ed25519 key (identity)', { alg: -8 }, { key: 'small-order:0' }, 'noegle'],
  ['a small-order Ed25519 key (order 2)', { alg: -8 }, { key: 'small-order:1' }, 'noegle'],
  ['a small-order Ed25519 key (order 4)', { alg: -8 }, { key: 'small-order:2' }, 'noegle'],
  ['a small-order Ed25519 key (order 8)', { alg: -8 }, { key: 'small-order:3' }, 'noegle'],
  ['a key with another algorithm', { alg: -7 }, { key: 'other-alg' }, 'alg'],
  ['a key with a duplicate label', { alg: -7 }, { key: 'duplicate-label' }, 'cbor'],
  ['CBOR nested too deep', {}, { cbor: 'deep' }, 'cbor'],
  ['CBOR that is too long', {}, { cbor: 'long' }, 'cbor'],
  ['CBOR with a length past the end', {}, { cbor: 'overrun' }, 'cbor'],
  ['CBOR with an indefinite length', {}, { cbor: 'indefinite' }, 'cbor'],
  ['CBOR with a duplicate map key', {}, { cbor: 'duplicate' }, 'cbor'],
  ['CBOR with a tag', {}, { cbor: 'tag' }, 'cbor'],
  ['CBOR with trailing bytes', {}, { cbor: 'trailing' }, 'cbor'],
  ['client data that is not JSON', {}, { clientDataJSON: '{"type":' }, 'klientdata'],
  [
    'client data that is not UTF-8',
    {},
    { clientDataJSON: Buffer.from([0x7b, 0xff, 0x7d]) },
    'klientdata',
  ],
  [
    'client data with a broken UTF-8 string',
    {},
    {
      clientDataJSON: Buffer.concat([
        Buffer.from('{"type":"webauthn.create","challenge":"'),
        Buffer.from([0xc3, 0x28]),
        Buffer.from('","origin":"https://studio.ostmedbolle.dk"}'),
      ]),
    },
    'klientdata',
  ],
  ['client data that is a JSON array', {}, { clientDataJSON: '[]' }, 'klientdata'],
  ['client data that is a JSON string', {}, { clientDataJSON: '"webauthn.create"' }, 'klientdata'],
  [
    'client data without origin',
    {},
    { clientDataJSON: '{"type":"webauthn.create","challenge":"AAAA"}' },
    'klientdata',
  ],
  [
    'client data with a numeric origin',
    {},
    { clientDataJSON: '{"type":"webauthn.create","challenge":"AAAA","origin":1}' },
    'klientdata',
  ],
];

function everyAlgorithmRegistersAndSignsIn() {
  for (const alg of ALGS) {
    for (const site of [PROD, LOCAL]) {
      const auth = new SoftAuthenticator({ alg, origin: site.origin });
      registration(`registration passes, alg ${alg}, ${site.rpId}`, {
        site,
        auth,
        expected: result => [
          ...same('credentialId', result.credentialId, b64u(auth.credentialId)),
          ...same('publicKey', result.publicKey, b64u(auth.cosePublicKey())),
          ...same('alg', result.alg, alg),
          ...same('counter', result.counter, 0),
          ...same('backupEligible', result.backupEligible, false),
          ...same('backupState', result.backupState, false),
          ...same('aaguid', result.aaguid, b64u(auth.aaguid)),
        ],
      });
      assertion(`assertion passes, alg ${alg}, ${site.rpId}`, {
        site,
        auth,
        expected: result => [
          ...same('credentialId', result.credentialId, b64u(auth.credentialId)),
          ...same('userHandle', result.userHandle, b64u(auth.userHandle)),
          ...same('counter', result.counter, 0),
        ],
      });
      assertion(`bad signature, alg ${alg}, ${site.rpId}`, {
        site,
        auth,
        tweak: { badSignature: true },
        expected: 'signatur',
      });
      assertion(`signature from another key, alg ${alg}, ${site.rpId}`, {
        site,
        auth,
        tweak: { otherKey: true },
        expected: 'signatur',
      });
    }
  }
}

function whatARegistrationReturns() {
  const auth = fresh({ alg: -7, counter: 7, backupEligible: true, backupState: true });
  registration('registration returns counter, backup flags and aaguid', {
    auth,
    expected: result => [
      ...same('counter', result.counter, 7),
      ...same('backupEligible', result.backupEligible, true),
      ...same('backupState', result.backupState, true),
      ...same('aaguid', result.aaguid, b64u(auth.aaguid)),
    ],
  });
  assertion('assertion returns user handle, counter and backup flags', {
    auth,
    stored: { count: 7 },
    expected: result => [
      ...same('userHandle', result.userHandle, b64u(auth.userHandle)),
      ...same('counter', result.counter, 8),
      ...same('backupEligible', result.backupEligible, true),
      ...same('backupState', result.backupState, true),
    ],
  });
  const eligible = enrolled({ alg: -257, backupEligible: true });
  assertion('assertion returns backup eligible without backup state', {
    auth: eligible,
    expected: result => [
      ...same('backupEligible', result.backupEligible, true),
      ...same('backupState', result.backupState, false),
    ],
  });
}

function theChallengeCanBeReadBack() {
  const auth = fresh();
  const { options } = registration('challenge helper: the registration itself passes', {
    auth,
    expected: 'ok',
  });
  const response = auth.register(options, {});
  expectCase(
    'challenge helper returns the challenge bytes',
    { fn: 'challenge', response },
    result => same('challenge', result.challenge, options.challenge),
  );
}

function otherOriginsAreRefused() {
  for (const site of [PROD, LOCAL]) {
    for (const origin of badOrigins[site.origin]) {
      registration(`registration refuses origin "${origin}" for ${site.origin}`, {
        site,
        auth: new SoftAuthenticator({ origin: site.origin }),
        tweak: { origin },
        expected: 'oprindelse',
      });
      assertion(`assertion refuses origin "${origin}" for ${site.origin}`, {
        site,
        auth: enrolled({ alg: -7 }, site),
        tweak: { origin },
        expected: 'oprindelse',
      });
    }
  }
}

function alteredRegistrationsAreRefused() {
  for (const [label, settings, tweak, expected] of registrationAttacks) {
    registration(`registration refuses ${label}`, { auth: fresh(settings), tweak, expected });
  }
}

function brokenRegistrationsAreRefused() {
  registration('registration with ED and no PRF passes', {
    auth: fresh(),
    options: creation(PROD, {}),
    expected: 'ok',
  });
  registration('registration refuses a rawId that differs from the authenticator data', {
    auth: fresh(),
    edit: response => {
      response.id = response.rawId = b64u(randomBytes(32));
    },
    expected: 'id',
  });
  registration('registration refuses a credential type other than public-key', {
    auth: fresh(),
    edit: response => {
      response.type = 'password';
    },
    expected: 'format',
  });
  registration('registration refuses a missing attestation object', {
    auth: fresh(),
    edit: response => {
      delete response.response.attestationObject;
    },
    expected: 'format',
  });
  registration('registration refuses client data with base64 padding', {
    auth: fresh(),
    edit: response => {
      response.response.clientDataJSON += '=';
    },
    expected: 'format',
  });
  registration('registration refuses an attestation object that is not a map', {
    auth: fresh(),
    edit: response => {
      response.response.attestationObject = b64u(cbor([1]));
    },
    expected: 'format',
  });
  registration('registration refuses an attestation object with an extra key', {
    auth: fresh(),
    edit: response => {
      const authData = Buffer.from(response.response.authenticatorData, 'base64url');
      response.response.attestationObject = b64u(
        cbor(
          new Map([
            ['fmt', 'none'],
            ['attStmt', {}],
            ['authData', authData],
            ['x', 1],
          ]),
        ),
      );
    },
    expected: 'format',
  });
  registration('registration refuses a response without the inner object', {
    auth: fresh(),
    edit: response => {
      response.response = 'x';
    },
    expected: 'format',
  });
  registration('registration refuses an empty server challenge', {
    auth: fresh(),
    tweak: { challenge: '' },
    server: { challenge: '' },
    expected: 'udfordring',
  });
  registration('registration refuses an empty server origin', {
    auth: fresh(),
    tweak: { origin: '' },
    server: { origin: '' },
    expected: 'oprindelse',
  });
  registration('registration refuses the wrong rpId on the server side', {
    auth: fresh(),
    server: { rpId: 'localhost' },
    expected: 'rpid',
  });
}

export function registrationCases() {
  everyAlgorithmRegistersAndSignsIn();
  whatARegistrationReturns();
  theChallengeCanBeReadBack();
  otherOriginsAreRefused();
  alteredRegistrationsAreRefused();
  brokenRegistrationsAreRefused();
}
