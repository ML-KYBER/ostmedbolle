import { decode } from '../core/base64url.js';
import { concat, randomBytes, utf8, wipe } from './bytes.js';
import { dsaPublicKey } from './post-quantum.js';

export const VERSION = 1;
const IV = 12;
const TAG = 16;
const ED25519_PKCS8 = [
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20,
];

const subtle = () => globalThis.crypto.subtle;

export async function hkdfBase(ikm) {
  return subtle().importKey('raw', ikm, 'HKDF', false, ['deriveKey', 'deriveBits']);
}

const info = label => ({
  name: 'HKDF',
  hash: 'SHA-256',
  salt: new Uint8Array(0),
  info: utf8(`bmo-studio/v1/${label}`),
});

export const aesKey = async (base, label) =>
  subtle().deriveKey(info(label), base, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);

export const seed = async (base, label) =>
  new Uint8Array(await subtle().deriveBits(info(label), base, 256));

export async function sealBytes(key, header, aad, plain) {
  const iv = randomBytes(IV);
  const params = { name: 'AES-GCM', iv, additionalData: utf8(aad) };
  const sealed = await subtle().encrypt(params, key, plain);
  return concat(Uint8Array.from(header), iv, new Uint8Array(sealed));
}

export async function openBytes(key, headerSize, aad, box) {
  if (box.length < headerSize + IV + TAG || box[0] !== VERSION) throw new Error('boks');
  const params = {
    name: 'AES-GCM',
    iv: box.subarray(headerSize, headerSize + IV),
    additionalData: utf8(aad),
  };
  try {
    return new Uint8Array(await subtle().decrypt(params, key, box.subarray(headerSize + IV)));
  } catch {
    throw new Error('boks');
  }
}

async function edKey(edSeed, extractable) {
  const der = concat(Uint8Array.from(ED25519_PKCS8), edSeed);
  try {
    return await subtle().importKey('pkcs8', der, 'Ed25519', extractable, ['sign']);
  } finally {
    wipe(der);
  }
}

async function edPublic(edSeed) {
  if (typeof subtle().getPublicKey !== 'function') {
    return decode((await subtle().exportKey('jwk', await edKey(edSeed, true))).x);
  }
  const publicKey = await subtle().getPublicKey(await edKey(edSeed, false), ['verify']);
  return new Uint8Array(await subtle().exportKey('raw', publicKey));
}

export async function teamKeys(secret, holdNr, publics = false) {
  const base = await hkdfBase(secret);
  const edSeed = await seed(base, 'sign-ed25519');
  const team = { holdNr, secret, mlSeed: await seed(base, 'sign-ml-dsa-87') };
  try {
    team.draftKey = await aesKey(base, 'kladde');
    team.edKey = await edKey(edSeed, false);
    if (publics) team.publics = { ed: await edPublic(edSeed), ml: await dsaPublicKey(team.mlSeed) };
    return team;
  } catch (error) {
    forget(team);
    throw error;
  } finally {
    wipe(edSeed);
  }
}

export function forget(team) {
  if (!team) return;
  wipe(team.secret, team.mlSeed);
  team.draftKey = null;
  team.edKey = null;
}
