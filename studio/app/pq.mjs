import crypto from 'node:crypto';
import tls from 'node:tls';

const LIMIT = 1048576;
const GROUP = 'X25519MLKEM768';
const HOST =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

class InputError extends Error {}

let finished = false;

function finish(reply, status) {
  if (finished) return;
  finished = true;
  process.stdout.write(JSON.stringify(reply), () => process.exit(status));
}

function decode(text, length) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]*$/.test(text)) throw new InputError('format');
  const bytes = Buffer.from(text, 'base64url');
  if (bytes.toString('base64url') !== text) throw new InputError('format');
  if (length !== undefined && bytes.length !== length) throw new InputError('format');
  return bytes;
}

function attempt(check) {
  try {
    return check() === true;
  } catch {
    return false;
  }
}

function selfTest() {
  const mlkem = attempt(() => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ml-kem-1024');
    const { sharedKey, ciphertext } = crypto.encapsulate(publicKey);
    return sharedKey.length === 32 && crypto.decapsulate(privateKey, ciphertext).equals(sharedKey);
  });
  const mldsa = attempt(() => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ml-dsa-87');
    const message = crypto.randomBytes(32);
    const signature = crypto.sign(null, message, privateKey);
    const flipped = Buffer.from(signature);
    flipped[0] ^= 1;
    return (
      crypto.verify(null, message, publicKey, signature) &&
      !crypto.verify(null, message, publicKey, flipped)
    );
  });
  return { ok: true, node: process.version, openssl: process.versions.openssl, mlkem, mldsa };
}

function verifySignature(request) {
  const message = decode(request.besked);
  const publicKey = crypto.createPublicKey({
    key: decode(request.pk, 2592),
    format: 'raw-public',
    asymmetricKeyType: 'ml-dsa-87',
  });
  const signature = decode(request.sig);
  const valid = attempt(
    () => signature.length === 4627 && crypto.verify(null, message, publicKey, signature),
  );
  return { ok: true, gyldig: valid };
}

function wrapSecret(request) {
  const secret = decode(request.hemmelighed, 32);
  const x = decode(request.x, 32);
  const k = decode(request.k, 1568);
  const aad = decode(request.aad);
  const recipientX = crypto.createPublicKey({
    key: { kty: 'OKP', crv: 'X25519', x: x.toString('base64url') },
    format: 'jwk',
  });
  const recipientK = crypto.createPublicKey({
    key: k,
    format: 'raw-public',
    asymmetricKeyType: 'ml-kem-1024',
  });
  const ephemeral = crypto.generateKeyPairSync('x25519');
  const ephemeralPublic = Buffer.from(ephemeral.publicKey.export({ format: 'jwk' }).x, 'base64url');
  const sharedX = crypto.diffieHellman({ privateKey: ephemeral.privateKey, publicKey: recipientX });
  if (sharedX.every(byte => byte === 0)) throw new InputError('format');
  const { sharedKey: sharedK, ciphertext } = crypto.encapsulate(recipientK);
  const transcript = crypto
    .createHash('sha512')
    .update(Buffer.concat([ciphertext, ephemeralPublic, k, x]))
    .digest();
  const info = Buffer.concat([Buffer.from('bmo-studio/v1/hybrid-pak'), transcript]);
  const wrapKey = Buffer.from(
    crypto.hkdfSync('sha512', Buffer.concat([sharedK, sharedX]), Buffer.alloc(0), info, 32),
  );
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', wrapKey, iv);
  cipher.setAAD(aad);
  const sealed = Buffer.concat([cipher.update(secret), cipher.final(), cipher.getAuthTag()]);
  const box = Buffer.concat([Buffer.from([1]), ephemeralPublic, ciphertext, iv, sealed]);
  return { ok: true, boks: box.toString('base64url') };
}

function checkTls(request) {
  const host = request.vaert;
  if (typeof host !== 'string' || !HOST.test(host)) throw new InputError('format');
  return new Promise(resolve => {
    const socket = tls.connect({
      host,
      port: 443,
      servername: host,
      minVersion: 'TLSv1.3',
      maxVersion: 'TLSv1.3',
      ecdhCurve: GROUP,
      timeout: 4000,
    });
    const done = reply => {
      socket.destroy();
      resolve(reply);
    };
    socket.once('secureConnect', () => {
      const protocol = socket.getProtocol();
      const group = socket.getEphemeralKeyInfo()?.name;
      const ok = socket.authorized && protocol === 'TLSv1.3' && group === GROUP;
      done(ok ? { ok: true, protokol: protocol, gruppe: group } : { ok: false });
    });
    socket.once('timeout', () => done({ ok: false }));
    socket.once('error', () => done({ ok: false }));
  });
}

const operations = {
  selvtest: selfTest,
  verificer: verifySignature,
  pak: wrapSecret,
  tls: checkTls,
};

async function handle(text) {
  let request;
  try {
    request = JSON.parse(text);
  } catch {
    return finish({ ok: false, fejl: 'format' }, 2);
  }
  if (request === null || typeof request !== 'object' || Array.isArray(request)) {
    return finish({ ok: false, fejl: 'format' }, 2);
  }
  const operation = Object.hasOwn(operations, request.op) ? operations[request.op] : null;
  if (operation === null) return finish({ ok: false, fejl: 'op' }, 2);
  try {
    finish(await operation(request), 0);
  } catch (error) {
    finish({ ok: false, fejl: error instanceof InputError ? error.message : 'fejl' }, 2);
  }
}

setTimeout(() => finish({ ok: false, fejl: 'tid' }, 3), 4500).unref();

const chunks = [];
let size = 0;
process.stdin.on('data', chunk => {
  size += chunk.length;
  if (size > LIMIT) {
    process.stdin.destroy();
    finish({ ok: false, fejl: 'stor' }, 2);
    return;
  }
  chunks.push(chunk);
});
process.stdin.on('end', () => {
  if (size <= LIMIT) handle(Buffer.concat(chunks).toString('utf8'));
});
