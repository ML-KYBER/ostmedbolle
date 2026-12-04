import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const ED25519_PKCS8 = Buffer.from('302e020100300506032b657004220420', 'hex');
const X25519_PKCS8 = Buffer.from('302e020100300506032b656e04220420', 'hex');
export const SIZES = {
  x: 32,
  k: 1568,
  sk: 125,
  hold: 1661,
  ed: 32,
  ml: 2592,
  mlSignature: 4627,
  aftryk: 61,
};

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
  pin: passkey => `bmo-studio/v1/aftryk|${passkey}`,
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

export function x25519Private(raw) {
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

export function dsaPublic(seed) {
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

export function pinKey(prf) {
  return hkdf('sha256', prf, 'bmo-studio/v1/enhed-aftryk');
}

export function teamPrint(ed, ml) {
  return crypto
    .createHash('sha256')
    .update(Buffer.concat([bytes(ed), bytes(ml)]))
    .digest();
}

export function sealPin(key, passkey, print, iv = crypto.randomBytes(12)) {
  return Buffer.concat([Buffer.of(1), iv, gcmSeal(key, iv, aad.pin(passkey), print)]);
}

export function openPin(key, passkey, envelope) {
  const box = bytes(envelope);
  if (box.length !== SIZES.aftryk || box[0] !== 1) throw new Error('aftryk');
  return gcmOpen(key, box.subarray(1, 13), aad.pin(passkey), box.subarray(13));
}

export function unlockVerdict({ prf, passkey, bundle, nr, wrapped, signatur, pin }) {
  const served = { ed: bytes(signatur.ed), ml: bytes(signatur.ml) };
  const print = teamPrint(served.ed, served.ml);
  if (pin) {
    let pinned = null;
    try {
      pinned = openPin(pinKey(prf), passkey, pin);
    } catch {}
    if (!pinned?.equals(print)) return { locked: 'aftryk' };
  }
  let secret;
  try {
    secret = unwrap(wrapped, bundle, aad.hold(nr, passkey));
  } catch {
    return { locked: 'falsk', retur: true };
  }
  const team = teamKeys(secret);
  if (!team.edPublic.equals(served.ed) || !team.mlPublic.equals(served.ml)) {
    return { locked: 'falsk', retur: true };
  }
  return { team, print, pin: pin ?? sealPin(pinKey(prf), passkey, print) };
}

export function bundlePublic(bundle) {
  const raw = bytes(bundle);
  return { x: x25519Public(raw.subarray(0, 32)), k: kemPublic(raw.subarray(32, 96)) };
}

export function sealSk(key, passkey, bundle, iv = crypto.randomBytes(12)) {
  return Buffer.concat([Buffer.of(1), iv, gcmSeal(key, iv, aad.sk(passkey), bundle)]);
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

export function edSign(seed, message) {
  return crypto.sign(null, text(message), edPrivate(seed));
}

export function dsaSign(seed, message) {
  return crypto.sign(null, text(message), dsaPrivate(seed));
}

function selfTest() {
  let ok = 0;
  let fail = 0;
  const check = (name, condition, detail) => {
    if (condition) ok += 1;
    else {
      fail += 1;
      console.log(`FAIL ${name}${detail === undefined ? '' : `: ${detail}`}`);
    }
  };
  const throws = fn => {
    try {
      fn();
      return false;
    } catch {
      return true;
    }
  };
  const hex = value => Buffer.from(value).toString('hex');

  const vector = teamKeys(Buffer.alloc(32, 9));
  check(
    'vector: draft key',
    hex(vector.draftKey) === '885f4328900f95412a33b459be44676c32327da0225859e142f669aa5d277866',
    hex(vector.draftKey),
  );
  check(
    'vector: Ed25519 seed',
    hex(vector.edSeed) === 'a2d55bc0c205191fb58c3726fbb6e17206695be78316c33f6a3ae5e83b2cacf2',
    hex(vector.edSeed),
  );
  check(
    'vector: Ed25519 public key',
    vector.edPublic.toString('base64url') === 'Yhe-ihcSUI2HlWWDvjZCwEf2GAdtOeY8985tjTettco',
  );
  check(
    'vector: ML-DSA-87 seed',
    hex(vector.mlSeed) === '47c1e94a1273fa43176e62328bf68d6e66a43862705a7eed3562cdac2f979e7b',
    hex(vector.mlSeed),
  );
  check(
    'vector: ML-DSA-87 public key hash',
    crypto.createHash('sha256').update(vector.mlPublic).digest('hex') ===
      '23d66017b61e3ae0e8ff37b301585211378358458750dd7a1202b4690473e80f',
  );
  check(
    'sizes: public halves',
    vector.mlPublic.length === SIZES.ml && vector.edPublic.length === SIZES.ed,
  );

  const prf = crypto.randomBytes(32);
  const passkey = crypto.randomBytes(8).toString('hex');
  const other = crypto.randomBytes(8).toString('hex');
  const bundle = crypto.randomBytes(96);
  const pub = bundlePublic(bundle);
  check('sizes: x and k', pub.x.length === SIZES.x && pub.k.length === SIZES.k);
  const sk = sealSk(deviceKey(prf), passkey, bundle);
  check('sk: 125 bytes', sk.length === SIZES.sk);
  check('sk: opens', openSk(deviceKey(prf), passkey, sk).equals(bundle));
  check(
    'sk: another passkey id fails',
    throws(() => openSk(deviceKey(prf), other, sk)),
  );
  check(
    'sk: another PRF fails',
    throws(() => openSk(deviceKey(crypto.randomBytes(32)), passkey, sk)),
  );

  const secret = crypto.randomBytes(32);
  const boxed = wrap(secret, pub, aad.hold(1, passkey));
  check('wrap: 1661 bytes', boxed.length === SIZES.hold);
  check('wrap: opens', unwrap(boxed, bundle, aad.hold(1, passkey)).equals(secret));
  check(
    'wrap: another passkey id fails',
    throws(() => unwrap(boxed, bundle, aad.hold(1, other))),
  );
  check(
    'wrap: another hold_nr fails',
    throws(() => unwrap(boxed, bundle, aad.hold(2, passkey))),
  );
  check(
    'wrap: another bundle fails',
    throws(() => unwrap(boxed, crypto.randomBytes(96), aad.hold(1, passkey))),
  );
  let flipped = 0;
  for (const at of [0, 1, 32, 33, 900, 1600, 1601, 1612, 1613, 1660]) {
    const copy = Buffer.from(boxed);
    copy[at] ^= 1;
    if (throws(() => unwrap(copy, bundle, aad.hold(1, passkey)))) flipped += 1;
  }
  check('wrap: every changed byte fails', flipped === 10, flipped);

  const team = teamKeys(secret);
  const id = crypto.randomBytes(16).toString('hex');
  const value = { id, trin: 3, sted: { ny: { navn: 'Testbageriet' } }, note: 'Æble og ost' };
  const draft = sealValue('kladde', team.draftKey, id, 1, value);
  check(
    'draft: opens',
    JSON.stringify(openValue('kladde', team.draftKey, id, draft)) === JSON.stringify(value),
  );
  check(
    'draft: another id fails',
    throws(() => openValue('kladde', team.draftKey, crypto.randomBytes(16).toString('hex'), draft)),
  );
  const renumbered = Buffer.from(draft);
  renumbered[1] = 2;
  check(
    'draft: another hold_nr fails',
    throws(() => openValue('kladde', team.draftKey, id, renumbered)),
  );
  const changed = Buffer.from(draft);
  changed[changed.length - 1] ^= 1;
  check(
    'draft: a changed byte fails',
    throws(() => openValue('kladde', team.draftKey, id, changed)),
  );
  const note = sealValue('note', team.draftKey, id, 1, 'Privat');
  check('note: opens', openValue('note', team.draftKey, id, note) === 'Privat');
  check(
    'note: not a draft',
    throws(() => openValue('kladde', team.draftKey, id, note)),
  );

  const message = 'bmo-studio/v1/udgivet\n1\n2026-12-04T00:00:00Z\n1\n00\n00';
  check('signers: Ed25519', edVerify(team.edPublic, message, edSign(team.edSeed, message)));
  const mlSignature = dsaSign(team.mlSeed, message);
  check(
    'signers: ML-DSA-87',
    mlSignature.length === SIZES.mlSignature && dsaVerify(team.mlPublic, message, mlSignature),
  );

  const realSecret = crypto.randomBytes(32);
  const real = teamKeys(realSecret);
  const signatur = { ed: real.edPublic, ml: real.mlPublic };
  const thiefSecret = crypto.randomBytes(32);
  const thief = teamKeys(thiefSecret);
  const devicePrf = crypto.randomBytes(32);
  const deviceBundleBytes = crypto.randomBytes(96);
  const devicePasskey = 'd'.repeat(16);
  const recipient = bundlePublic(deviceBundleBytes);
  const input = {
    prf: devicePrf,
    passkey: devicePasskey,
    bundle: deviceBundleBytes,
    nr: 1,
    signatur,
  };
  const good = unlockVerdict({
    ...input,
    wrapped: wrap(realSecret, recipient, aad.hold(1, devicePasskey)),
  });
  check(
    'pin: a good unlock gives the team and a 61-byte pin',
    good.team && good.pin.length === SIZES.aftryk,
  );
  check(
    'pin: holds the fingerprint of both public keys',
    openPin(pinKey(devicePrf), devicePasskey, good.pin).equals(
      teamPrint(real.edPublic, real.mlPublic),
    ),
  );
  check(
    'pin: another passkey can not open it',
    throws(() => openPin(pinKey(devicePrf), 'e'.repeat(16), good.pin)),
  );
  const forged = unlockVerdict({
    ...input,
    wrapped: wrap(thiefSecret, recipient, aad.hold(1, devicePasskey)),
  });
  check(
    'attack a: a wrap of another secret leaves the device locked and hands the wrap back',
    forged.locked === 'falsk' && forged.retur === true && !forged.team,
    JSON.stringify(forged),
  );
  const junk = unlockVerdict({
    ...input,
    wrapped: Buffer.concat([Buffer.of(1), crypto.randomBytes(1660)]),
  });
  check(
    'attack a: a wrap that does not open is handed back too',
    junk.locked === 'falsk' && junk.retur,
  );
  const swapped = unlockVerdict({
    ...input,
    pin: good.pin,
    signatur: { ed: thief.edPublic, ml: real.mlPublic },
    wrapped: wrap(thiefSecret, recipient, aad.hold(1, devicePasskey)),
  });
  check(
    'attack b: a swapped public key makes a pinned device refuse, wrap kept',
    swapped.locked === 'aftryk' && !swapped.retur,
    JSON.stringify(swapped),
  );
  const unpinned = unlockVerdict({
    ...input,
    signatur: { ed: thief.edPublic, ml: thief.mlPublic },
    wrapped: wrap(realSecret, recipient, aad.hold(1, devicePasskey)),
  });
  check(
    'attack b: without a pin the true wrap does not match swapped keys',
    unpinned.locked === 'falsk',
  );
  const again = unlockVerdict({
    ...input,
    pin: good.pin,
    wrapped: wrap(realSecret, recipient, aad.hold(1, devicePasskey)),
  });
  check(
    'pin: a pinned device with the true keys opens',
    Boolean(again.team) && again.pin.equals(good.pin),
  );

  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) selfTest();
