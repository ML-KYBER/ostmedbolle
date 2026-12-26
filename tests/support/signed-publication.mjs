import crypto from 'node:crypto';

/** What Studio publishes, signed with a team's two keys that are made for this run. */

const b64u = bytes => Buffer.from(bytes).toString('base64url');
const sha = (...parts) => crypto.createHash('sha256').update(Buffer.concat(parts)).digest();
const leafHash = text => sha(Buffer.of(0), Buffer.from(text)).toString('hex');

const merkle = hashes => {
  if (hashes.length === 0) return sha();
  if (hashes.length === 1) return hashes[0];
  let split = 1;
  while (split * 2 < hashes.length) split *= 2;
  return sha(Buffer.of(1), merkle(hashes.slice(0, split)), merkle(hashes.slice(split)));
};

export const rootOf = hexHashes =>
  merkle(hexHashes.map(item => Buffer.from(item, 'hex'))).toString('hex');

export const createTeam = () => {
  const ed = crypto.generateKeyPairSync('ed25519');
  const ml = crypto.generateKeyPairSync('ml-dsa-87');
  const publish = (blade, { nr = 1, noegle = 1, rod } = {}) => {
    const hash = blade.map(leafHash);
    const root = rod || rootOf(hash);
    const tid = '2026-12-05T19:00:00Z';
    const log = sha(Buffer.from('logbog')).toString('hex');
    const message = Buffer.from(['bmo-studio/v1/udgivet', nr, tid, noegle, root, log].join('\n'));
    return JSON.stringify({
      v: 1,
      nr,
      tid,
      noegle,
      rod: root,
      log,
      sig: {
        ed25519: b64u(crypto.sign(null, message, ed.privateKey)),
        mldsa87: b64u(crypto.sign(null, message, ml.privateKey)),
      },
      hash,
      blade,
    });
  };
  return {
    publish,
    edPublic: ed.publicKey.export({ format: 'jwk' }).x,
    mlPublic: b64u(ml.publicKey.export({ format: 'raw-public' })),
  };
};

/** The same publication with a leaf that was changed after it was signed. */
export const tampered = (text, index, from, to) => {
  const file = JSON.parse(text);
  file.blade[index] = file.blade[index].replace(from, to);
  return JSON.stringify(file);
};

export const badlySigned = text => {
  const file = JSON.parse(text);
  const signature = Buffer.from(file.sig.ed25519, 'base64url');
  signature[10] ^= 1;
  file.sig.ed25519 = b64u(signature);
  return JSON.stringify(file);
};

/** A root that is right for the same leaves in the opposite order. */
export const rootOfReversed = blade => rootOf(blade.map(leafHash).reverse());
