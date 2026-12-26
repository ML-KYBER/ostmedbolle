import { createHash, createHmac, generateKeyPairSync, randomBytes, sign } from 'node:crypto';

export const PRF_INPUT = '7pK4VmyV3Sv-faTWlXfhhl3U-siLDPkmq8oEK9GU6xo';

const SMALL_ORDER_ED25519 = [
  '0100000000000000000000000000000000000000000000000000000000000000',
  'ecffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f',
  '0000000000000000000000000000000000000000000000000000000000000000',
  '26e8958fc2b227b045c3f489f2ef98f0d5dfac05d3c63339b13802886d53fc05',
];

const P256_PRIME = 'ffffffff00000001000000000000000000000000ffffffffffffffffffffffff';

const SWITCHES = new Set([
  'origin',
  'type',
  'challenge',
  'crossOrigin',
  'topOrigin',
  'clientDataJSON',
  'rpId',
  'flags',
  'attestedData',
  'extensions',
  'trailing',
  'truncateTo',
  'counter',
  'badSignature',
  'otherKey',
  'key',
  'publicKey',
  'cbor',
  'credentialId',
  'idMismatch',
  'userHandle',
  'ignoreAllowList',
]);

const FLAG_BITS = { up: 0x01, uv: 0x04, be: 0x08, bs: 0x10, at: 0x40, ed: 0x80 };

export const b64u = bytes => Buffer.from(bytes).toString('base64url');
const fromB64u = text => Buffer.from(text, 'base64url');
const sha256 = bytes => createHash('sha256').update(bytes).digest();

export class CborRaw {
  constructor(bytes) {
    this.bytes = Buffer.from(bytes);
  }
}

class CborPairs {
  constructor(pairs) {
    this.pairs = pairs;
  }
}

function cborHead(major, value) {
  const top = major << 5;
  if (value < 24) return Buffer.from([top | value]);
  if (value < 0x100) return Buffer.from([top | 24, value]);
  const [size, marker] = sizeOfLargeNumber(value);
  const head = Buffer.alloc(1 + size);
  head[0] = top | marker;
  if (size === 8) head.writeBigUInt64BE(BigInt(value), 1);
  else head.writeUIntBE(value, 1, size);
  return head;
}

function sizeOfLargeNumber(value) {
  if (value < 0x10000) return [2, 25];
  if (value < 0x100000000) return [4, 26];
  return [8, 27];
}

function cborPairs(value) {
  if (value instanceof CborPairs) return value.pairs;
  return value instanceof Map ? [...value] : Object.entries(value);
}

export function cbor(value) {
  if (value instanceof CborRaw) return value.bytes;
  if (value === false) return Buffer.from([0xf4]);
  if (value === true) return Buffer.from([0xf5]);
  if (value === null) return Buffer.from([0xf6]);
  if (Number.isInteger(value)) return value >= 0 ? cborHead(0, value) : cborHead(1, -1 - value);
  if (value instanceof Uint8Array) return Buffer.concat([cborHead(2, value.length), value]);
  if (typeof value === 'string') {
    const text = Buffer.from(value, 'utf8');
    return Buffer.concat([cborHead(3, text.length), text]);
  }
  if (Array.isArray(value)) return Buffer.concat([cborHead(4, value.length), ...value.map(cbor)]);
  const pairs = cborPairs(value);
  return Buffer.concat([
    cborHead(5, pairs.length),
    ...pairs.flatMap(([k, v]) => [cbor(k), cbor(v)]),
  ]);
}

function makeKeys(alg, rsaBits) {
  if (alg === -7) return generateKeyPairSync('ec', { namedCurve: 'P-256' });
  if (alg === -8) return generateKeyPairSync('ed25519');
  if (alg === -257) return generateKeyPairSync('rsa', { modulusLength: rsaBits });
  throw new Error(`unsupported alg ${alg}`);
}

function signBytes(alg, privateKey, data) {
  return sign(alg === -8 ? null : 'sha256', data, privateKey);
}

function coseEntries(alg, jwk) {
  if (alg === -7) {
    return [
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, fromB64u(jwk.x)],
      [-3, fromB64u(jwk.y)],
    ];
  }
  if (alg === -8) {
    return [
      [1, 1],
      [3, -8],
      [-1, 6],
      [-2, fromB64u(jwk.x)],
    ];
  }
  return [
    [1, 3],
    [3, -257],
    [-1, fromB64u(jwk.n)],
    [-2, fromB64u(jwk.e)],
  ];
}

function uint(value, size) {
  const bytes = Buffer.alloc(size);
  bytes.writeUIntBE(value, 0, size);
  return bytes;
}

function nested(depth) {
  let value = 1;
  for (let i = 0; i < depth; i++) value = [value];
  return value;
}

export class SoftAuthenticator {
  constructor({
    alg = -8,
    rsaBits = 2048,
    counter = 0,
    backupEligible = false,
    backupState = false,
    prf = true,
    credentialIdLength = 32,
    origin,
  } = {}) {
    this.alg = alg;
    this.keys = makeKeys(alg, rsaBits);
    this.credentialId = randomBytes(credentialIdLength);
    this.counter = counter;
    this.backupEligible = backupEligible;
    this.backupState = backupState;
    this.prf = prf;
    this.prfSecret = randomBytes(32);
    this.aaguid = randomBytes(16);
    this.origin = origin;
    this.rpId = null;
    this.userHandle = null;
  }

  coseMap(variant) {
    const jwk = this.keys.publicKey.export({ format: 'jwk' });
    const entries = coseEntries(this.alg, jwk);
    const map = new Map(entries);
    if (variant === undefined) return map;
    if (variant === 'off-curve') {
      const y = Buffer.from(map.get(-3));
      y[31] ^= 0x01;
      map.set(-3, y);
    } else if (variant === 'not-canonical') map.set(-2, Buffer.from(P256_PRIME, 'hex'));
    else if (variant.startsWith('small-order')) {
      map.set(-2, Buffer.from(SMALL_ORDER_ED25519[Number(variant.split(':')[1] ?? 0)], 'hex'));
    } else if (variant === 'weak-exponent') map.set(-2, Buffer.from([1]));
    else if (variant === 'other-alg') map.set(3, -35);
    else if (variant === 'duplicate-label') return new CborPairs([...map, [3, this.alg]]);
    else throw new Error(`unknown key variant ${variant}`);
    return map;
  }

  cosePublicKey(variant) {
    return cbor(this.coseMap(variant));
  }

  register(options, tweak = {}) {
    this.checkSwitches(tweak);
    this.rpId = options.rp.id;
    this.userHandle = fromB64u(options.user.id);
    const clientDataJSON = this.clientData('webauthn.create', options.challenge, tweak);
    const credentialId = tweak.credentialId ?? this.credentialId;
    const publicKey = tweak.publicKey ?? this.cosePublicKey(tweak.key);
    const attested =
      tweak.attestedData === false
        ? Buffer.alloc(0)
        : Buffer.concat([this.aaguid, uint(credentialId.length, 2), credentialId, publicKey]);
    const extensions = this.registrationExtensions(options, tweak);
    const authData = this.authData(this.rpId, attested, extensions, this.counter, tweak);
    return {
      ...this.identity(tweak),
      authenticatorAttachment: 'platform',
      response: {
        clientDataJSON: b64u(clientDataJSON),
        attestationObject: b64u(this.attestationObject(authData, tweak.cbor)),
        authenticatorData: b64u(authData),
        publicKey: b64u(this.keys.publicKey.export({ type: 'spki', format: 'der' })),
        publicKeyAlgorithm: this.alg,
        transports: ['internal', 'hybrid'],
      },
      clientExtensionResults: this.prfResults(options.extensions, true),
    };
  }

  registrationExtensions(options, tweak) {
    if ('extensions' in tweak) return tweak.extensions;
    return options.extensions?.prf && this.prf ? { 'hmac-secret': true } : null;
  }

  assert(options, tweak = {}) {
    this.checkSwitches(tweak);
    const allowed = options.allowCredentials ?? [];
    const listed = allowed.some(item => fromB64u(item.id).equals(this.credentialId));
    if (allowed.length > 0 && !listed && !tweak.ignoreAllowList) throw new Error('NotAllowedError');
    if (this.counter > 0) this.counter += 1;
    const clientDataJSON = this.clientData('webauthn.get', options.challenge, tweak);
    const attested =
      tweak.attestedData === true
        ? Buffer.concat([
            this.aaguid,
            uint(this.credentialId.length, 2),
            this.credentialId,
            this.cosePublicKey(),
          ])
        : Buffer.alloc(0);
    const rpId = options.rpId ?? this.rpId;
    const counter = tweak.counter ?? this.counter;
    const authData = this.authData(rpId, attested, tweak.extensions ?? null, counter, tweak);
    const signingKey = tweak.otherKey ? makeKeys(this.alg, 2048).privateKey : this.keys.privateKey;
    const signature = signBytes(
      this.alg,
      signingKey,
      Buffer.concat([authData, sha256(clientDataJSON)]),
    );
    if (tweak.badSignature) signature[signature.length >> 1] ^= 0x01;
    const userHandle = 'userHandle' in tweak ? tweak.userHandle : this.userHandle;
    return {
      ...this.identity(tweak),
      authenticatorAttachment: 'platform',
      response: {
        clientDataJSON: b64u(clientDataJSON),
        authenticatorData: b64u(authData),
        signature: b64u(signature),
        userHandle: userHandle === null ? null : b64u(userHandle),
      },
      clientExtensionResults: this.prfResults(options.extensions, false),
    };
  }

  prfOutput(first) {
    const salt = sha256(Buffer.concat([Buffer.from('WebAuthn PRF\0'), fromB64u(first)]));
    return createHmac('sha256', this.prfSecret).update(salt).digest();
  }

  checkSwitches(tweak) {
    for (const name of Object.keys(tweak)) {
      if (!SWITCHES.has(name)) throw new Error(`unknown switch ${name}`);
    }
  }

  identity(tweak) {
    const id = b64u(tweak.credentialId ?? this.credentialId);
    return { id: tweak.idMismatch ? b64u(randomBytes(32)) : id, rawId: id, type: 'public-key' };
  }

  clientData(type, challenge, tweak) {
    if (tweak.clientDataJSON !== undefined) return Buffer.from(tweak.clientDataJSON);
    const origin = tweak.origin ?? this.origin;
    if (origin === undefined) throw new Error('origin missing');
    const data = {
      type: tweak.type ?? type,
      challenge: tweak.challenge ?? challenge,
      origin,
      crossOrigin: tweak.crossOrigin ?? false,
    };
    if (tweak.topOrigin !== undefined) data.topOrigin = tweak.topOrigin;
    return Buffer.from(JSON.stringify(data));
  }

  authData(rpId, attested, extensions, counter, tweak) {
    let flags =
      FLAG_BITS.up |
      FLAG_BITS.uv |
      (this.backupEligible ? FLAG_BITS.be : 0) |
      (this.backupState ? FLAG_BITS.bs : 0) |
      (attested.length > 0 ? FLAG_BITS.at : 0) |
      (extensions ? FLAG_BITS.ed : 0);
    for (const [name, on] of Object.entries(tweak.flags ?? {})) {
      flags = on ? flags | FLAG_BITS[name] : flags & ~FLAG_BITS[name];
    }
    const data = Buffer.concat([
      sha256(tweak.rpId ?? rpId),
      Buffer.from([flags]),
      uint(counter, 4),
      attested,
      extensions ? cbor(extensions) : Buffer.alloc(0),
      tweak.trailing ?? Buffer.alloc(0),
    ]);
    return tweak.truncateTo === undefined ? data : data.subarray(0, tweak.truncateTo);
  }

  attestationObject(authData, attack) {
    const statement = { deep: { x: nested(12) }, long: { pad: Buffer.alloc(20000) } }[attack] ?? {};
    const entries = [
      ['fmt', 'none'],
      ['attStmt', attack === 'indefinite' ? new CborRaw([0xbf, 0xff]) : statement],
      ['authData', attack === 'tag' ? new CborRaw([0xd8, 0x18, ...cbor(authData)]) : authData],
    ];
    if (attack === 'duplicate') entries.unshift(['fmt', 'none']);
    const bytes = cbor(new CborPairs(entries));
    if (attack === 'overrun') return bytes.subarray(0, bytes.length - 10);
    if (attack === 'trailing') return Buffer.concat([bytes, Buffer.from([0])]);
    return bytes;
  }

  prfResults(extensions, creating) {
    if (!extensions?.prf) return {};
    if (!this.prf) return creating ? { prf: { enabled: false } } : {};
    const first = extensions.prf.eval?.first;
    const results = first === undefined ? {} : { results: { first: b64u(this.prfOutput(first)) } };
    return { prf: creating ? { enabled: true, ...results } : results };
  }
}
