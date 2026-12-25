import { ml_kem1024 } from '../../vendor/noble/post-quantum/ml-kem.js';
import { ml_dsa87 } from '../../vendor/noble/post-quantum/ml-dsa.js';

const KEM_SEED = 64;
const DSA_SEED = 32;

function bytes(value) {
  if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(
      value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength),
    );
  }
  throw new TypeError('bytes');
}

function message(value) {
  return typeof value === 'string' ? new TextEncoder().encode(value) : bytes(value);
}

function seedOf(value, size) {
  const seed = bytes(value);
  if (seed.length !== size) {
    seed.fill(0);
    throw new RangeError('seed');
  }
  return seed;
}

function withKeys(scheme, value, size, use) {
  const seed = seedOf(value, size);
  let keys = null;
  try {
    keys = scheme.keygen(seed);
    return use(keys);
  } finally {
    seed.fill(0);
    keys?.secretKey.fill(0);
  }
}

export async function kemPublicKey(seed) {
  return withKeys(ml_kem1024, seed, KEM_SEED, keys => keys.publicKey.slice());
}

export async function kemEncapsulate(publicKey) {
  const result = ml_kem1024.encapsulate(bytes(publicKey));
  return { ciphertext: result.cipherText, sharedKey: result.sharedSecret };
}

export async function kemDecapsulate(seed, ciphertext) {
  return withKeys(ml_kem1024, seed, KEM_SEED, keys =>
    ml_kem1024.decapsulate(bytes(ciphertext), keys.secretKey),
  );
}

export async function dsaPublicKey(seed) {
  return withKeys(ml_dsa87, seed, DSA_SEED, keys => keys.publicKey.slice());
}

export async function dsaSign(seed, text) {
  return withKeys(ml_dsa87, seed, DSA_SEED, keys => ml_dsa87.sign(message(text), keys.secretKey));
}

export async function dsaVerify(publicKey, text, signature) {
  return ml_dsa87.verify(bytes(signature), message(text), bytes(publicKey));
}
