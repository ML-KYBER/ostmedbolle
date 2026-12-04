const encoder = new TextEncoder();

async function sha256(...parts) {
  const joined = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', joined));
}

function bytesOf(hash) {
  if (!(hash instanceof Uint8Array) || hash.length !== 32) throw new TypeError('hash');
  return hash;
}

function split(count) {
  let size = 1;
  while (size * 2 < count) size *= 2;
  return size;
}

async function subtree(hashes) {
  if (hashes.length === 0) return sha256();
  if (hashes.length === 1) return hashes[0];
  const size = split(hashes.length);
  const [left, right] = await Promise.all([
    subtree(hashes.slice(0, size)),
    subtree(hashes.slice(size)),
  ]);
  return sha256(Uint8Array.of(1), left, right);
}

export function leafHash(text) {
  const bytes = typeof text === 'string' ? encoder.encode(text) : new Uint8Array(text);
  return sha256(Uint8Array.of(0), bytes);
}

export function treeRoot(hashes) {
  return subtree(Array.from(hashes, bytesOf));
}

export async function inclusionPath(hashes, index) {
  let list = Array.from(hashes, bytesOf);
  if (!Number.isInteger(index) || index < 0 || index >= list.length) throw new RangeError('index');
  const path = [];
  let at = index;
  while (list.length > 1) {
    const size = split(list.length);
    if (at < size) {
      path.unshift({ side: 'right', hash: await subtree(list.slice(size)) });
      list = list.slice(0, size);
    } else {
      path.unshift({ side: 'left', hash: await subtree(list.slice(0, size)) });
      list = list.slice(size);
      at -= size;
    }
  }
  return path;
}
