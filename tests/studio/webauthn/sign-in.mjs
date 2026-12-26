import { randomBytes } from 'node:crypto';
import { b64u, cbor } from '../../support/studio/authenticator.mjs';
import { ALGS, PROD, assertion, enrolled } from './common.mjs';

const assertionAttacks = [
  ['wrong challenge', {}, { challenge: b64u(randomBytes(32)) }, 'udfordring'],
  ['type webauthn.create', {}, { type: 'webauthn.create' }, 'slags'],
  ['crossOrigin true', {}, { crossOrigin: true }, 'kryds'],
  ['a topOrigin', {}, { topOrigin: PROD.origin }, 'kryds'],
  ['rpIdHash of the parent domain', {}, { rpId: 'ostmedbolle.dk' }, 'rpid'],
  ['UP missing', {}, { flags: { up: false } }, 'up'],
  ['UV missing', {}, { flags: { uv: false } }, 'uv'],
  ['AT set', {}, { attestedData: true }, 'at'],
  ['authenticator data cut to 36 bytes', {}, { truncateTo: 36 }, 'data'],
  ['empty authenticator data', {}, { truncateTo: 0 }, 'data'],
  ['extension data flagged but absent', {}, { flags: { ed: true } }, 'ed'],
  [
    'extension data present but not flagged',
    {},
    { extensions: { credProtect: 2 }, flags: { ed: false } },
    'data',
  ],
  ['trailing bytes after the authenticator data', {}, { trailing: Buffer.from([0, 0]) }, 'data'],
  ['a missing user handle', {}, { userHandle: null }, 'haandtag'],
  ['an empty user handle', {}, { userHandle: Buffer.alloc(0) }, 'haandtag'],
  ['a user handle of 65 bytes', {}, { userHandle: randomBytes(65) }, 'haandtag'],
  ['id and rawId that differ', {}, { idMismatch: true }, 'id'],
  ['client data that is not JSON', {}, { clientDataJSON: 'webauthn.get' }, 'klientdata'],
  [
    'client data that is not UTF-8',
    {},
    { clientDataJSON: Buffer.from([0x22, 0xc0, 0xaf, 0x22]) },
    'klientdata',
  ],
];

const counterCases = [
  [0, 0, 'ok'],
  [1, 0, 'ok'],
  [6, 5, 'ok'],
  [5, 5, 'klon'],
  [4, 5, 'klon'],
  [0, 5, 'klon'],
  [0xffffffff, 0xfffffffe, 'ok'],
  [0xfffffffe, 0xffffffff, 'klon'],
];

function alteredSignInsAreRefused() {
  for (const alg of ALGS) {
    for (const [label, settings, tweak, expected] of assertionAttacks) {
      assertion(`assertion refuses ${label}, alg ${alg}`, {
        auth: enrolled({ alg, ...settings }),
        tweak,
        expected,
      });
    }
  }
}

function brokenKeysAndResponsesAreRefused() {
  const auth = enrolled({ alg: -8 });
  assertion('assertion with flagged extension data passes', {
    auth,
    tweak: { extensions: { credProtect: 2 } },
    expected: 'ok',
  });
  assertion('assertion refuses a stored alg other than the key, -257 for Ed25519', {
    auth,
    stored: { alg: -257 },
    expected: 'alg',
  });
  assertion('assertion refuses a stored alg other than the key, -7 for Ed25519', {
    auth,
    stored: { alg: -7 },
    expected: 'alg',
  });
  assertion('assertion refuses an unsupported stored alg', {
    auth,
    stored: { alg: -35 },
    expected: 'alg',
  });
  assertion('assertion refuses a stored small-order Ed25519 key', {
    auth,
    stored: { publicKey: auth.cosePublicKey('small-order:0') },
    expected: 'noegle',
  });
  assertion('assertion refuses a stored key with a trailing byte', {
    auth,
    stored: { publicKey: Buffer.concat([auth.cosePublicKey(), Buffer.from([0])]) },
    expected: 'cbor',
  });
  assertion('assertion refuses a stored key that is not a map', {
    auth,
    stored: { publicKey: cbor([1]) },
    expected: 'noegle',
  });
  assertion('assertion refuses an empty signature', {
    auth,
    edit: response => {
      response.response.signature = '';
    },
    expected: 'signatur',
  });
  assertion('assertion refuses a signature that is not base64url', {
    auth,
    edit: response => {
      response.response.signature = 'a/b+';
    },
    expected: 'format',
  });
  assertion('assertion refuses a non-canonical base64url user handle', {
    auth,
    edit: response => {
      response.response.userHandle = 'QR';
    },
    expected: 'haandtag',
  });
  assertion('assertion refuses a credential id of 8 bytes', {
    auth,
    edit: response => {
      response.id = response.rawId = b64u(randomBytes(8));
    },
    expected: 'id',
  });
  assertion('assertion refuses a missing signature', {
    auth,
    edit: response => {
      delete response.response.signature;
    },
    expected: 'format',
  });
}

function weakStoredKeysAreRefused() {
  const ec = enrolled({ alg: -7 });
  assertion('assertion refuses a stored key whose label says another algorithm', {
    auth: ec,
    stored: { publicKey: ec.cosePublicKey('other-alg') },
    expected: 'alg',
  });
  assertion('assertion refuses a stored P-256 key off the curve', {
    auth: ec,
    stored: { publicKey: ec.cosePublicKey('off-curve') },
    expected: 'noegle',
  });
  const weak = enrolled({ alg: -257, rsaBits: 1024 });
  assertion('assertion refuses a stored RSA key of 1024 bits', { auth: weak, expected: 'noegle' });
}

function aCounterThatGoesBackIsRefused() {
  for (const [counter, storedCount, expected] of counterCases) {
    assertion(`counter ${counter} against stored ${storedCount}`, {
      auth: enrolled({ alg: -7 }),
      tweak: { counter },
      stored: { count: storedCount },
      expected,
    });
  }
}

export function signInCases() {
  alteredSignInsAreRefused();
  brokenKeysAndResponsesAreRefused();
  weakStoredKeysAreRefused();
  aCounterThatGoesBackIsRefused();
}
