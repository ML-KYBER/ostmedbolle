import crypto from 'node:crypto';

const ED25519_PKCS8 = Buffer.from('302e020100300506032b657004220420', 'hex');
const X25519_PKCS8 = Buffer.from('302e020100300506032b656e04220420', 'hex');
const SIZES = { x: 32, k: 1568, sk: 125, hold: 1661 };

const bytes = value => Buffer.from(value);
const text = value => (typeof value === 'string' ? Buffer.from(value, 'utf8') : bytes(value));

export function hkdf(hash, ikm, info, length = 32) {
  return Buffer.from(crypto.hkdfSync(hash, bytes(ikm), Buffer.alloc(0), text(info), length));
}

export const aad = {
  sk: passkey => `bmo-studio/v1/enhed-sk|${passkey}`,
  hold: (nr, passkey) => `bmo-studio/v1/hold|${nr}|${passkey}`,
  draft: (id, nr) => `bmo-studio/v1/kladde|${id}|${nr}`,
  note: (uid, nr) => `bmo-studio/v1/note|${uid}|${nr}`,
  backup: name => `bmo-studio/v1/backup|${name}`,
};

function gcmSeal(key, iv, additional, plain) {
  const cipher = crypto.createCipheriv('aes-256-gcm', bytes(key), iv);
  cipher.setAAD(text(additional));
  return Buffer.concat([cipher.update(bytes(plain)), cipher.final(), cipher.getAuthTag()]);
}

function gcmOpen(key, iv, additional, sealed) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', bytes(key), iv);
  decipher.setAAD(text(additional));
  decipher.setAuthTag(sealed.subarray(sealed.length - 16));
  return Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]);
}

function x25519Private(raw) {
  return crypto.createPrivateKey({
    key: Buffer.concat([X25519_PKCS8, bytes(raw)]),
    format: 'der',
    type: 'pkcs8',
  });
}

export function x25519Public(raw) {
  return Buffer.from(
    crypto.createPublicKey(x25519Private(raw)).export({ format: 'jwk' }).x,
    'base64url',
  );
}

function x25519PublicKey(point) {
  return crypto.createPublicKey({
    key: { kty: 'OKP', crv: 'X25519', x: bytes(point).toString('base64url') },
    format: 'jwk',
  });
}

function x25519(raw, point) {
  return crypto.diffieHellman({
    privateKey: x25519Private(raw),
    publicKey: x25519PublicKey(point),
  });
}

const kemPrivate = seed =>
  crypto.createPrivateKey({
    key: bytes(seed),
    format: 'raw-seed',
    asymmetricKeyType: 'ml-kem-1024',
  });

export function kemPublic(seed) {
  return crypto.createPublicKey(kemPrivate(seed)).export({ format: 'raw-public' });
}

const dsaPrivate = seed =>
  crypto.createPrivateKey({ key: bytes(seed), format: 'raw-seed', asymmetricKeyType: 'ml-dsa-87' });

function dsaPublic(seed) {
  return crypto.createPublicKey(dsaPrivate(seed)).export({ format: 'raw-public' });
}

export function dsaVerify(publicKey, message, signature) {
  const key = crypto.createPublicKey({
    key: bytes(publicKey),
    format: 'raw-public',
    asymmetricKeyType: 'ml-dsa-87',
  });
  return crypto.verify(null, text(message), key, bytes(signature));
}

function edPrivate(seed) {
  return crypto.createPrivateKey({
    key: Buffer.concat([ED25519_PKCS8, bytes(seed)]),
    format: 'der',
    type: 'pkcs8',
  });
}

export function edPublic(seed) {
  return Buffer.from(
    crypto.createPublicKey(edPrivate(seed)).export({ format: 'jwk' }).x,
    'base64url',
  );
}

export function edVerify(publicKey, message, signature) {
  const key = crypto.createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: bytes(publicKey).toString('base64url') },
    format: 'jwk',
  });
  return crypto.verify(null, text(message), key, bytes(signature));
}

export function deviceKey(prf) {
  return hkdf('sha256', prf, 'bmo-studio/v1/enhed');
}

export function teamPrint(ed, ml) {
  return crypto
    .createHash('sha256')
    .update(Buffer.concat([bytes(ed), bytes(ml)]))
    .digest();
}

export function bundlePublic(bundle) {
  const raw = bytes(bundle);
  return { x: x25519Public(raw.subarray(0, 32)), k: kemPublic(raw.subarray(32, 96)) };
}

export function openSk(key, passkey, envelope) {
  const box = bytes(envelope);
  if (box.length !== SIZES.sk || box[0] !== 1) throw new Error('sk');
  return gcmOpen(key, box.subarray(1, 13), aad.sk(passkey), box.subarray(13));
}

function wrapKey(sharedKem, sharedX, ciphertext, ephemeral, k, x) {
  const transcript = crypto
    .createHash('sha512')
    .update(Buffer.concat([ciphertext, ephemeral, k, x]))
    .digest();
  return hkdf(
    'sha512',
    Buffer.concat([sharedKem, sharedX]),
    Buffer.concat([Buffer.from('bmo-studio/v1/hybrid-pak'), transcript]),
  );
}

export function wrap(secret, recipient, additional) {
  const x = bytes(recipient.x);
  const k = bytes(recipient.k);
  if (bytes(secret).length !== 32 || x.length !== SIZES.x || k.length !== SIZES.k)
    throw new Error('pakke');
  const ephemeralRaw = crypto.randomBytes(32);
  const ephemeral = x25519Public(ephemeralRaw);
  const sharedX = x25519(ephemeralRaw, x);
  const { sharedKey, ciphertext } = crypto.encapsulate(
    crypto.createPublicKey({ key: k, format: 'raw-public', asymmetricKeyType: 'ml-kem-1024' }),
  );
  const key = wrapKey(sharedKey, sharedX, ciphertext, ephemeral, k, x);
  const iv = crypto.randomBytes(12);
  return Buffer.concat([
    Buffer.of(1),
    ephemeral,
    ciphertext,
    iv,
    gcmSeal(key, iv, additional, secret),
  ]);
}

export function unwrap(envelope, bundle, additional) {
  const box = bytes(envelope);
  const raw = bytes(bundle);
  if (box.length !== SIZES.hold || box[0] !== 1 || raw.length !== 96) throw new Error('pakke');
  const ephemeral = box.subarray(1, 33);
  const ciphertext = box.subarray(33, 33 + 1568);
  const iv = box.subarray(1601, 1613);
  const { x, k } = bundlePublic(raw);
  const sharedX = x25519(raw.subarray(0, 32), ephemeral);
  const sharedKem = crypto.decapsulate(kemPrivate(raw.subarray(32)), ciphertext);
  return gcmOpen(
    wrapKey(sharedKem, sharedX, ciphertext, ephemeral, k, x),
    iv,
    additional,
    box.subarray(1613),
  );
}

export function teamKeys(secret) {
  const edSeed = hkdf('sha256', secret, 'bmo-studio/v1/sign-ed25519');
  const mlSeed = hkdf('sha256', secret, 'bmo-studio/v1/sign-ml-dsa-87');
  return {
    draftKey: hkdf('sha256', secret, 'bmo-studio/v1/kladde'),
    edSeed,
    edPublic: edPublic(edSeed),
    mlSeed,
    mlPublic: dsaPublic(mlSeed),
  };
}

export function sealValue(label, draftKey, id, nr, value, iv = crypto.randomBytes(12)) {
  const additional = label === 'note' ? aad.note(id, nr) : aad.draft(id, nr);
  const plain = Buffer.from(JSON.stringify(value), 'utf8');
  return Buffer.concat([Buffer.of(1, nr), iv, gcmSeal(draftKey, iv, additional, plain)]);
}

export function openValue(label, draftKey, id, envelope) {
  const box = bytes(envelope);
  if (box.length < 30 || box[0] !== 1) throw new Error('boks');
  const additional = label === 'note' ? aad.note(id, box[1]) : aad.draft(id, box[1]);
  return JSON.parse(
    gcmOpen(draftKey, box.subarray(2, 14), additional, box.subarray(14)).toString('utf8'),
  );
}

const statsSeed = secret => hkdf('sha256', secret, 'bmo-studio/v1/statistik');

export const statsPublic = secret => x25519Public(statsSeed(secret));

/** An hour of the statistics, which the server sealed to the team's public key. */
export function openHour(secret, t, envelope) {
  const box = bytes(envelope);
  const epk = box.subarray(1, 33);
  const salt = Buffer.concat([epk, statsPublic(secret)]);
  const key = crypto.hkdfSync('sha256', x25519(statsSeed(secret), epk), salt, 'bmo-stat/v1', 32);
  const plain = gcmOpen(key, box.subarray(33, 45), `bmo-stat/v1|${t}`, box.subarray(45));
  return JSON.parse(plain.toString('utf8'));
}

export function openDay(secret, dag, envelope) {
  const box = bytes(envelope);
  const key = hkdf('sha256', secret, 'bmo-studio/v1/statistik-dag');
  const additional = `bmo-studio/v1/statistik-dag|${dag}|${box[1]}`;
  return JSON.parse(gcmOpen(key, box.subarray(2, 14), additional, box.subarray(14)).toString());
}

export function edSign(seed, message) {
  return crypto.sign(null, text(message), edPrivate(seed));
}

export function dsaSign(seed, message) {
  return crypto.sign(null, text(message), dsaPrivate(seed));
}
