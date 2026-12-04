import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KEY_FILE = 'studio-backup.key';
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
fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
const { bundle, x, k } = makePair();
const text = JSON.stringify({
  v: 1,
  privat: bundle.toString('base64url'),
  x: x.toString('base64url'),
  k: k.toString('base64url'),
});
bundle.fill(0);
fs.writeFileSync(file, `${text}\n`, { mode: 0o600, flag: 'wx' });
console.log(`Nøglen er lavet: ${file}`);
console.log(`Fingeraftryk: ${fingerprint(x, k)}`);
console.log('Gem den private nøgle et sikkert sted. Uden den kan ingen backup åbnes.');
console.log('Kør på serveren:');
console.log(
  `/usr/local/bin/php ~/studio-app/studio_admin.php backup noegle ${x.toString('base64url')} ${k.toString('base64url')}`,
);
