import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CborRaw, PRF_INPUT, SoftAuthenticator, b64u, cbor } from './studio_authenticator.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const runner = join(root, 'tests', 'studio_webauthn_run.php');
const libraryFiles = ['webauthn.php', 'cbor.php'];

const PROD = { origin: 'https://studio.ostmedbolle.dk', rpId: 'studio.ostmedbolle.dk' };
const LOCAL = { origin: 'http://localhost:8793', rpId: 'localhost' };
const ALGS = [-7, -8, -257];

const ALLOWED_CALLS = new Set([
  'array_key_exists',
  'array_keys',
  'base64_decode',
  'base64_encode',
  'chr',
  'chunk_split',
  'get_object_vars',
  'hash',
  'hash_equals',
  'hex2bin',
  'in_array',
  'is_array',
  'is_int',
  'is_string',
  'json_decode',
  'ltrim',
  'openssl_pkey_get_details',
  'openssl_pkey_get_public',
  'openssl_verify',
  'ord',
  'pack',
  'preg_match',
  'rtrim',
  'sodium_crypto_sign_ed25519_pk_to_curve25519',
  'sodium_crypto_sign_verify_detached',
  'sort',
  'strlen',
  'strtr',
  'substr',
  'unpack',
]);
const ALLOWED_CLASSES = new Set([
  'CborBytes',
  'CborError',
  'CborMap',
  'CoseError',
  'WebAuthnError',
]);

const cases = [];
const expectations = new Map();
let passed = 0;
let failed = 0;

function record(name, problems) {
  if (problems.length === 0) {
    passed += 1;
    return;
  }
  failed += 1;
  console.log(`fail: ${name}: ${problems.join('; ')}`);
}

function expectCase(name, call, expected) {
  if (expectations.has(name)) throw new Error(`duplicate case ${name}`);
  cases.push({ name, ...call });
  expectations.set(name, expected);
}

const same = (label, actual, wanted) =>
  actual === wanted
    ? []
    : [`${label} is ${JSON.stringify(actual)}, wanted ${JSON.stringify(wanted)}`];

function creation(site, extensions = { prf: { eval: { first: PRF_INPUT } } }) {
  return {
    challenge: b64u(randomBytes(32)),
    rp: { id: site.rpId, name: 'BMO Studio' },
    user: { id: b64u(randomBytes(16)), name: 'Test A', displayName: 'Test A' },
    pubKeyCredParams: ALGS.map(alg => ({ type: 'public-key', alg })),
    extensions,
  };
}

function request(site) {
  return {
    challenge: b64u(randomBytes(32)),
    rpId: site.rpId,
    allowCredentials: [],
    userVerification: 'required',
    extensions: { prf: { eval: { first: PRF_INPUT } } },
  };
}

function registration(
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

function assertion(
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

function enrolled(settings = {}, site = PROD) {
  const auth = new SoftAuthenticator({ origin: site.origin, ...settings });
  auth.register(creation(site));
  return auth;
}

const fresh = (settings = {}) => new SoftAuthenticator({ origin: PROD.origin, ...settings });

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

{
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

{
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

for (const [label, settings, tweak, expected] of registrationAttacks) {
  registration(`registration refuses ${label}`, { auth: fresh(settings), tweak, expected });
}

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

for (const alg of ALGS) {
  for (const [label, settings, tweak, expected] of assertionAttacks) {
    assertion(`assertion refuses ${label}, alg ${alg}`, {
      auth: enrolled({ alg, ...settings }),
      tweak,
      expected,
    });
  }
}

{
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

{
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
for (const [counter, storedCount, expected] of counterCases) {
  assertion(`counter ${counter} against stored ${storedCount}`, {
    auth: enrolled({ alg: -7 }),
    tweak: { counter },
    stored: { count: storedCount },
    expected,
  });
}

const cborVectors = [
  ['00', '0'],
  ['17', '23'],
  ['1818', '24'],
  ['1903e8', '1000'],
  ['1a000f4240', '1000000'],
  ['1b000000e8d4a51000', '1000000000000'],
  ['1b7fffffffffffffff', '9223372036854775807'],
  ['1bffffffffffffffff', 'integer'],
  ['20', '-1'],
  ['3903e7', '-1000'],
  ['3b7fffffffffffffff', '-9223372036854775808'],
  ['3b8000000000000000', 'integer'],
  ['40', "h''"],
  ['4401020304', "h'01020304'"],
  ['60', '""'],
  ['6449455446', '"IETF"'],
  ['62c3bc', '"ü"'],
  ['80', '[]'],
  ['8301820203820405', '[1, [2, 3], [4, 5]]'],
  ['a0', '{}'],
  ['a201020304', '{1: 2, 3: 4}'],
  ['a220012102', '{-1: 1, -2: 2}'],
  ['a26161016162820203', '{"a": 1, "b": [2, 3]}'],
  ['f4', 'false'],
  ['f5', 'true'],
  ['f6', 'null'],
  ['f7', 'simple'],
  ['f0', 'simple'],
  ['f820', 'simple'],
  ['f93c00', 'simple'],
  ['fa47c35000', 'simple'],
  ['fb3ff199999999999a', 'simple'],
  ['c074323031332d30332d32315432303a30343a30305a', 'tag'],
  ['d8184100', 'tag'],
  ['5f42010243030405ff', 'indefinite'],
  ['7f657374726561646d696e67ff', 'indefinite'],
  ['9fff', 'indefinite'],
  ['bfff', 'indefinite'],
  ['ff', 'indefinite'],
  ['1c', 'reserved'],
  ['5d', 'reserved'],
  ['a201010102', 'duplicate'],
  ['a2616101616102', 'duplicate'],
  ['a1613101', 'key'],
  ['a1622d3101', 'key'],
  ['a1410001', 'key'],
  ['a1f401', 'key'],
  ['a18001', 'key'],
  ['62c328', 'utf8'],
  ['61ff', 'utf8'],
  ['4401', 'end'],
  ['', 'end'],
  ['830102', 'end'],
  ['9affffffff', 'end'],
  ['a101', 'end'],
  ['0000', 'trailing'],
  ['8181818181818180', '[[[[[[[[]]]]]]]]'],
  ['818181818181818180', 'depth'],
  ['a101a101a101a101a101a101a101a10101', '{1: {1: {1: {1: {1: {1: {1: {1: 1}}}}}}}}'],
  ['a101a101a101a101a101a101a101a101a10101', 'depth'],
];
for (const [hex, expected] of cborVectors) {
  expectCase(
    `cbor ${hex || '(empty)'}`,
    { fn: 'cbor', bytes: b64u(Buffer.from(hex, 'hex')) },
    expected,
  );
}
expectCase(
  'cbor of 16384 bytes passes',
  { fn: 'cbor', bytes: b64u(Buffer.concat([Buffer.from('593ffd', 'hex'), Buffer.alloc(16381)])) },
  result => (result.diagnostic.length === 16381 * 2 + 3 ? [] : ['wrong length']),
);
expectCase(
  'cbor of 16385 bytes is too long',
  {
    fn: 'cbor',
    bytes: b64u(Buffer.concat([Buffer.from('594002', 'hex'), Buffer.alloc(16386 - 4)])),
  },
  'size',
);

for (const file of libraryFiles) {
  expectCase(`source of ${file}`, { fn: 'source', file }, result => {
    const source = readFileSync(join(root, 'studio', 'app', file), 'utf8');
    const own = new Set(
      libraryFiles.flatMap(name =>
        [
          ...readFileSync(join(root, 'studio', 'app', name), 'utf8').matchAll(/function (\w+)\(/g),
        ].map(match => match[1]),
      ),
    );
    const problems = [];
    for (const call of result.calls) {
      if (!ALLOWED_CALLS.has(call) && !own.has(call)) problems.push(`calls ${call}`);
    }
    for (const name of result.classes) {
      if (!ALLOWED_CLASSES.has(name)) problems.push(`makes ${name}`);
    }
    for (const flag of result.flags) problems.push(`uses ${flag}`);
    const includes = file === 'webauthn.php' ? ["require_once __DIR__ . '/cbor.php'"] : [];
    problems.push(...same('includes', JSON.stringify(result.includes), JSON.stringify(includes)));
    if (!source.startsWith('<?php\ndeclare(strict_types=1);\n')) problems.push('no strict_types');
    for (const word of ['unserialize', 'eval', 'file_', 'fopen', 'curl', 'socket', 'stream_']) {
      if (source.includes(word)) problems.push(`mentions ${word}`);
    }
    return problems;
  });
}

for (const file of libraryFiles) {
  const lint = spawnSync('php', ['-l', join(root, 'studio', 'app', file)], { encoding: 'utf8' });
  record(`php -l ${file}`, lint.status === 0 ? [] : [lint.stdout + lint.stderr]);
}

const run = spawnSync(
  'php',
  ['-d', 'display_errors=stderr', '-d', 'error_reporting=-1', '-d', 'log_errors=0', runner],
  { input: JSON.stringify({ cases }), encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
);
record('runner exits cleanly', run.status === 0 ? [] : [`status ${run.status}`]);
record('runner writes nothing to stderr', run.stderr === '' ? [] : [run.stderr.slice(0, 400)]);

const verdicts = run.status === 0 ? JSON.parse(run.stdout) : [];
record('runner answers every case', same('verdicts', verdicts.length, cases.length));

for (const verdict of verdicts) {
  const expected = expectations.get(verdict.name);
  const fn = cases.find(item => item.name === verdict.name).fn;
  const errorClass = fn === 'cbor' ? 'CborError' : 'WebAuthnError';
  if (typeof expected === 'function') {
    record(verdict.name, verdict.ok ? expected(verdict.result) : [`refused with ${verdict.code}`]);
  } else if (expected === 'ok') {
    record(verdict.name, verdict.ok ? [] : [`refused with ${verdict.code} (${verdict.class})`]);
  } else if (fn === 'cbor' && verdict.ok) {
    record(verdict.name, same('diagnostic', verdict.result.diagnostic, expected));
  } else if (verdict.ok) {
    record(verdict.name, [`passed, wanted ${expected}`]);
  } else {
    record(verdict.name, [
      ...same('code', verdict.code, expected),
      ...same('class', verdict.class, errorClass),
    ]);
  }
}

console.log(`ok ${passed}, fail ${failed}`);
process.exitCode = failed === 0 ? 0 : 1;
