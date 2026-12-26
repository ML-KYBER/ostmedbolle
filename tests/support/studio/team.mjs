import crypto from 'node:crypto';
import { rootOf } from '../map/signed-publication.mjs';

const b64u = bytes => Buffer.from(bytes).toString('base64url');
const PKCS8_ED25519 = Buffer.from('302e020100300506032b657004220420', 'hex');

/** The root of the Merkle tree over the leaves, worked out here and not by Studio. */
export const rootHex = leaves =>
  rootOf(
    leaves.map(leaf =>
      crypto
        .createHash('sha256')
        .update(Buffer.concat([Buffer.of(0), Buffer.from(leaf)]))
        .digest('hex'),
    ),
  );

/** The two signing keys of a team, derived from its secret the way the page derives them. */
export const makeTeam = secret => {
  const seed = info =>
    Buffer.from(crypto.hkdfSync('sha256', secret, Buffer.alloc(0), `bmo-studio/v1/${info}`, 32));
  const edKey = crypto.createPrivateKey({
    key: Buffer.concat([PKCS8_ED25519, seed('sign-ed25519')]),
    format: 'der',
    type: 'pkcs8',
  });
  const mlKey = crypto.createPrivateKey({
    key: seed('sign-ml-dsa-87'),
    format: 'raw-seed',
    asymmetricKeyType: 'ml-dsa-87',
  });
  return {
    ed: text => b64u(crypto.sign(null, Buffer.from(text), edKey)),
    ml: text => b64u(crypto.sign(null, Buffer.from(text), mlKey)),
    edPublic: crypto.createPublicKey(edKey).export({ format: 'jwk' }).x,
    mlPublic: b64u(crypto.createPublicKey(mlKey).export({ format: 'raw-public' })),
  };
};

/** The words that a publication is signed over. */
export const publicationMessage = (nr, tid, key, rod, log) =>
  ['bmo-studio/v1/udgivet', String(nr), tid, String(key), rod, log].join('\n');
