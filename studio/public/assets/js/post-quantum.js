const KEM = { name: 'ML-KEM-1024' };
const DSA = { name: 'ML-DSA-87' };
const UNAVAILABLE = 'Denne browser kan ikke låse op endnu.';

let chosen = null;

const subtle = () => globalThis.crypto.subtle;

const bytes = value => new Uint8Array(value);

function message(value) {
  return typeof value === 'string' ? new TextEncoder().encode(value) : value;
}

const native = {
  async kemPublicKey(seed) {
    const key = await subtle().importKey('raw-seed', seed, KEM, false, ['decapsulateBits']);
    const publicKey = await subtle().getPublicKey(key, ['encapsulateBits']);
    return bytes(await subtle().exportKey('raw-public', publicKey));
  },
  async kemEncapsulate(publicKey) {
    const key = await subtle().importKey('raw-public', publicKey, KEM, false, ['encapsulateBits']);
    const result = await subtle().encapsulateBits(KEM, key);
    return { ciphertext: bytes(result.ciphertext), sharedKey: bytes(result.sharedKey) };
  },
  async kemDecapsulate(seed, ciphertext) {
    const key = await subtle().importKey('raw-seed', seed, KEM, false, ['decapsulateBits']);
    return bytes(await subtle().decapsulateBits(KEM, key, ciphertext));
  },
  async dsaPublicKey(seed) {
    const key = await subtle().importKey('raw-seed', seed, DSA, false, ['sign']);
    const publicKey = await subtle().getPublicKey(key, ['verify']);
    return bytes(await subtle().exportKey('raw-public', publicKey));
  },
  async dsaSign(seed, text) {
    const key = await subtle().importKey('raw-seed', seed, DSA, false, ['sign']);
    return bytes(await subtle().sign(DSA, key, message(text)));
  },
  async dsaVerify(publicKey, text, signature) {
    const key = await subtle().importKey('raw-public', publicKey, DSA, false, ['verify']);
    return subtle().verify(DSA, key, signature, message(text));
  },
};

async function nativeWorks() {
  const api = subtle();
  if (typeof api?.getPublicKey !== 'function' || typeof api.encapsulateBits !== 'function') {
    return false;
  }
  try {
    await api.importKey('raw-seed', new Uint8Array(64), KEM, false, ['decapsulateBits']);
    await api.importKey('raw-seed', new Uint8Array(32), DSA, false, ['sign']);
    return true;
  } catch {
    return false;
  }
}

async function pick() {
  if (await nativeWorks()) return { name: 'native', calls: native };
  try {
    const noble = await import('./post-quantum-noble.js');
    return {
      name: 'noble',
      calls: {
        kemPublicKey: noble.kemPublicKey,
        kemEncapsulate: noble.kemEncapsulate,
        kemDecapsulate: noble.kemDecapsulate,
        dsaPublicKey: noble.dsaPublicKey,
        dsaSign: noble.dsaSign,
        dsaVerify: noble.dsaVerify,
      },
    };
  } catch {
    const error = new Error(UNAVAILABLE);
    error.code = 'motor';
    throw error;
  }
}

function loaded() {
  chosen ??= pick();
  return chosen;
}

export async function engine() {
  return (await loaded()).name;
}

export async function kemPublicKey(seed) {
  return (await loaded()).calls.kemPublicKey(seed);
}

export async function kemEncapsulate(publicKey) {
  return (await loaded()).calls.kemEncapsulate(publicKey);
}

export async function kemDecapsulate(seed, ciphertext) {
  return (await loaded()).calls.kemDecapsulate(seed, ciphertext);
}

export async function dsaPublicKey(seed) {
  return (await loaded()).calls.dsaPublicKey(seed);
}

export async function dsaSign(seed, text) {
  return (await loaded()).calls.dsaSign(seed, text);
}

export async function dsaVerify(publicKey, text, signature) {
  return (await loaded()).calls.dsaVerify(publicKey, text, signature);
}
