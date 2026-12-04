import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KEY_FILE = 'studio-backup.key';
const SCRYPT = { N: 131072, r: 8, p: 1, maxmem: 268435456 };
const MIN_PASSPHRASE = 12;
const projectDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function stop(text, code = 1) {
  console.error(text);
  process.exit(code);
}

function comparable(text) {
  return process.platform === 'darwin' ? text.toLowerCase() : text;
}

function realTarget(target) {
  let probe = path.resolve(target);
  while (!fs.existsSync(probe)) probe = path.dirname(probe);
  return path.join(fs.realpathSync.native(probe), path.relative(probe, path.resolve(target)));
}

function insideProject(target) {
  const project = comparable(fs.realpathSync.native(projectDir));
  const relative = path.relative(project, comparable(realTarget(target)));
  return relative === '' || !(relative === '..' || relative.startsWith(`..${path.sep}`));
}

function fingerprint(x, k) {
  const hex = crypto
    .createHash('sha256')
    .update(Buffer.concat([x, k]))
    .digest('hex');
  return hex.slice(0, 16).match(/.{4}/g).join(' ');
}

function askHidden(question) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY) {
      reject(new Error('tty'));
      return;
    }
    let text = '';
    const done = () => {
      input.setRawMode(false);
      input.pause();
      input.off('data', onData);
      process.stderr.write('\n');
    };
    const onData = chunk => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          done();
          resolve(text);
          return;
        }
        if (char === '\u0003') {
          done();
          reject(new Error('afbrudt'));
          return;
        }
        text = char === '\u007f' || char === '\b' ? text.slice(0, -1) : text + char;
      }
    };
    process.stderr.write(question);
    input.setRawMode(true);
    input.setEncoding('utf8');
    input.on('data', onData);
    input.resume();
  });
}

async function passphrase() {
  const given = process.env.BMO_BACKUP_PASSPHRASE;
  const first = given ?? (await askHidden('Adgangsfrase til nøglen: ').catch(() => null));
  if (first === null) stop('Adgangsfrasen kan kun skrives i en terminal.');
  if (first.length < MIN_PASSPHRASE) stop(`Adgangsfrasen skal have mindst ${MIN_PASSPHRASE} tegn.`);
  if (given === undefined && (await askHidden('Skriv den igen: ').catch(() => null)) !== first) {
    stop('De to adgangsfraser er ikke ens.');
  }
  return first;
}

function sealBundle(bundle, phrase, x, k) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(phrase.normalize('NFC'), salt, 32, SCRYPT);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(
    Buffer.from(
      `bmo-studio/v1/backup-noegle|${x.toString('base64url')}|${k.toString('base64url')}`,
    ),
  );
  const sealed = Buffer.concat([cipher.update(bundle), cipher.final(), cipher.getAuthTag()]);
  key.fill(0);
  return {
    scrypt: { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, salt: salt.toString('base64url') },
    iv: iv.toString('base64url'),
    privat: sealed.toString('base64url'),
  };
}

function makePair() {
  const xPair = crypto.generateKeyPairSync('x25519');
  const xPrivate = Buffer.from(xPair.privateKey.export({ format: 'jwk' }).d, 'base64url');
  const x = Buffer.from(xPair.publicKey.export({ format: 'jwk' }).x, 'base64url');
  const seed = crypto.randomBytes(64);
  const kemKey = crypto.createPrivateKey({
    key: seed,
    format: 'raw-seed',
    asymmetricKeyType: 'ml-kem-1024',
  });
  const k = crypto.createPublicKey(kemKey).export({ format: 'raw-public' });
  const bundle = Buffer.concat([xPrivate, seed]);
  xPrivate.fill(0);
  seed.fill(0);
  return { bundle, x, k };
}

const target = process.argv[2];
if (!target || process.argv.length > 3)
  stop('Brug: node studio/backup-key.mjs <mappe uden for projektet>', 2);
if (insideProject(target)) stop('Den mappe ligger i projektet. Vælg en mappe uden for projektet.');
const folder = path.resolve(target);
const file = path.join(folder, KEY_FILE);
if (fs.existsSync(file))
  stop(`Der ligger allerede en nøgle i ${file}. Den bliver ikke overskrevet.`);
const phrase = await passphrase();
fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
const { bundle, x, k } = makePair();
const text = JSON.stringify({
  v: 2,
  ...sealBundle(bundle, phrase, x, k),
  x: x.toString('base64url'),
  k: k.toString('base64url'),
});
bundle.fill(0);
fs.writeFileSync(file, `${text}\n`, { mode: 0o600, flag: 'wx' });
console.log(`Nøglen er lavet: ${file}`);
console.log(`Fingeraftryk: ${fingerprint(x, k)}`);
console.log('Den private nøgle er låst med din adgangsfrase.');
console.log(
  'Gem nøglefilen et sikkert sted, og glem ikke frasen. Uden begge kan ingen backup åbnes.',
);
console.log('Kør på serveren:');
console.log(
  `/usr/local/bin/php ~/studio-app/studio_admin.php backup noegle ${x.toString('base64url')} ${k.toString('base64url')}`,
);
