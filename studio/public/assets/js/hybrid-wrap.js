import { kemDecapsulate, kemEncapsulate, kemPublicKey } from './post-quantum.js';

const VERSION = 1;
const SECRET = 32;
const POINT = 32;
const KEM_PUBLIC = 1568;
const KEM_CIPHERTEXT = 1568;
const IV = 12;
const TAG = 16;
const BUNDLE = POINT + 64;
const WRAP_SIZE = 1 + POINT + KEM_CIPHERTEXT + IV + SECRET + TAG;

const X25519 = { name: 'X25519' };
const X25519_PKCS8 = [
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x6e, 0x04, 0x22, 0x04, 0x20,
];
const LABEL = new TextEncoder().encode('bmo-studio/v1/hybrid-pak');

const subtle = () => globalThis.crypto.subtle;

export function concat(...parts) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function text(value) {
  return typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value);
}

export function wipe(...parts) {
  for (const part of parts) part?.fill(0);
}

export async function x25519Private(raw) {
  const der = concat(Uint8Array.from(X25519_PKCS8), raw);
  try {
    return await subtle().importKey('pkcs8', der, X25519, false, ['deriveBits']);
  } finally {
    wipe(der);
  }
}

export async function x25519Public(privateKey) {
  const base = new Uint8Array(POINT);
  base[0] = 9;
  const point = await subtle().importKey('raw', base, X25519, false, []);
  return new Uint8Array(
    await subtle().deriveBits({ name: 'X25519', public: point }, privateKey, 256),
  );
}

async function agree(privateKey, publicBytes) {
  const peer = await subtle().importKey('raw', publicBytes, X25519, false, []);
  return new Uint8Array(
    await subtle().deriveBits({ name: 'X25519', public: peer }, privateKey, 256),
  );
}

async function wrapKey(sharedKem, sharedX, ciphertext, ephemeral, kemPublic, xPublic, usage) {
  const transcript = new Uint8Array(
    await subtle().digest('SHA-512', concat(ciphertext, ephemeral, kemPublic, xPublic)),
  );
  const ikm = concat(sharedKem, sharedX);
  try {
    const base = await subtle().importKey('raw', ikm, 'HKDF', false, ['deriveKey']);
    return await subtle().deriveKey(
      { name: 'HKDF', hash: 'SHA-512', salt: new Uint8Array(0), info: concat(LABEL, transcript) },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage],
    );
  } finally {
    wipe(ikm);
  }
}

export async function wrap(secret, recipient, aad) {
  const plain = new Uint8Array(secret);
  const xPublic = new Uint8Array(recipient?.x ?? []);
  const kemPublic = new Uint8Array(recipient?.k ?? []);
  if (plain.length !== SECRET || xPublic.length !== POINT || kemPublic.length !== KEM_PUBLIC) {
    throw new Error('pakke');
  }
  const ephemeralRaw = crypto.getRandomValues(new Uint8Array(POINT));
  let sharedX = null;
  let sharedKem = null;
  try {
    const ephemeralKey = await x25519Private(ephemeralRaw);
    const ephemeral = await x25519Public(ephemeralKey);
    sharedX = await agree(ephemeralKey, xPublic);
    const encapsulated = await kemEncapsulate(kemPublic);
    sharedKem = encapsulated.sharedKey;
    const key = await wrapKey(
      sharedKem,
      sharedX,
      encapsulated.ciphertext,
      ephemeral,
      kemPublic,
      xPublic,
      'encrypt',
    );
    const iv = crypto.getRandomValues(new Uint8Array(IV));
    const sealed = new Uint8Array(
      await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: text(aad) }, key, plain),
    );
    return concat(Uint8Array.of(VERSION), ephemeral, encapsulated.ciphertext, iv, sealed);
  } finally {
    wipe(ephemeralRaw, sharedX, sharedKem, plain);
  }
}

export async function unwrap(envelope, bundle, aad) {
  const box = new Uint8Array(envelope);
  const secretPart = new Uint8Array(bundle);
  if (box.length !== WRAP_SIZE || box[0] !== VERSION || secretPart.length !== BUNDLE) {
    throw new Error('pakke');
  }
  let at = 1;
  const take = size => box.subarray(at, (at += size));
  const ephemeral = take(POINT);
  const ciphertext = take(KEM_CIPHERTEXT);
  const iv = take(IV);
  const sealed = take(SECRET + TAG);
  const xRaw = secretPart.slice(0, POINT);
  const kemSeed = secretPart.slice(POINT);
  let sharedX = null;
  let sharedKem = null;
  try {
    const xKey = await x25519Private(xRaw);
    const xPublic = await x25519Public(xKey);
    const kemPublic = await kemPublicKey(kemSeed);
    sharedX = await agree(xKey, ephemeral);
    sharedKem = await kemDecapsulate(kemSeed, ciphertext);
    const key = await wrapKey(
      sharedKem,
      sharedX,
      ciphertext,
      ephemeral,
      kemPublic,
      xPublic,
      'decrypt',
    );
    let plain;
    try {
      plain = await subtle().decrypt(
        { name: 'AES-GCM', iv, additionalData: text(aad) },
        key,
        sealed,
      );
    } catch {
      throw new Error('pakke');
    }
    return new Uint8Array(plain);
  } finally {
    wipe(xRaw, kemSeed, sharedX, sharedKem, secretPart);
  }
}
