import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MAGIC = Buffer.from('BMOS\x01', 'latin1');
const BOX = 1661;
const STREAM_HEADER = 24;
const X25519_PKCS8 = Buffer.from('302e020100300506032b656e04220420', 'hex');
const LABEL = Buffer.from('bmo-studio/v1/hybrid-pak');
const NAME = /^studio-\d{4}-\d{2}-\d{2}(-\d+)?\.bmo$/;
const ENTRY =
  /^(manifest\.json|studio\.sqlite|udgivet\.json|noegler\/master-[1-9][0-9]{0,2}\.key)$/;
const projectDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const PULL = `
$in = stream_get_contents(STDIN);
$key = substr($in, 0, 32);
$n = unpack('N', substr($in, 32, 4))[1];
$ad = substr($in, 36, $n);
$at = 36 + $n;
$state = sodium_crypto_secretstream_xchacha20poly1305_init_pull(substr($ad, -24), $key);
$out = '';
$final = false;
while ($at < strlen($in)) {
    if ($final || $at + 4 > strlen($in)) { exit(1); }
    $size = unpack('N', substr($in, $at, 4))[1];
    $at += 4;
    if ($size < 17 || $at + $size > strlen($in)) { exit(1); }
    $result = sodium_crypto_secretstream_xchacha20poly1305_pull($state, substr($in, $at, $size), $ad);
    if ($result === false) { exit(1); }
    $at += $size;
    [$plain, $tag] = $result;
    if ($tag === SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL) { $final = true; }
    elseif ($tag !== SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_MESSAGE) { exit(1); }
    $out .= $plain;
}
if (!$final) { exit(1); }
fwrite(STDOUT, $out);
`;

class Refused extends Error {}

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
  if (given !== undefined) return given;
  const typed = await askHidden('Adgangsfrase til nøglen: ').catch(() => null);
  if (typed === null) throw new Refused('Adgangsfrasen kan kun skrives i en terminal.');
  return typed;
}

function openBundle(value, phrase) {
  const salt = Buffer.from(String(value.scrypt?.salt ?? ''), 'base64url');
  const iv = Buffer.from(String(value.iv ?? ''), 'base64url');
  const sealed = Buffer.from(String(value.privat ?? ''), 'base64url');
  const { N, r, p } = value.scrypt ?? {};
  if (
    salt.length !== 16 ||
    iv.length !== 12 ||
    sealed.length !== 96 + 16 ||
    N !== 131072 ||
    r !== 8 ||
    p !== 1
  ) {
    throw new Refused('Nøglefilen kan ikke læses.');
  }
  const key = crypto.scryptSync(phrase.normalize('NFC'), salt, 32, { N, r, p, maxmem: 268435456 });
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(`bmo-studio/v1/backup-noegle|${value.x}|${value.k}`));
    decipher.setAuthTag(sealed.subarray(96));
    return Buffer.concat([decipher.update(sealed.subarray(0, 96)), decipher.final()]);
  } catch {
    throw new Refused('Adgangsfrasen passer ikke til nøglefilen.');
  } finally {
    key.fill(0);
  }
}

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

function readKey(file, phrase) {
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (value.v !== 2) throw new Refused('Nøglefilen kan ikke læses.');
  const bundle = openBundle(value, phrase);
  const xKey = crypto.createPrivateKey({
    key: Buffer.concat([X25519_PKCS8, bundle.subarray(0, 32)]),
    format: 'der',
    type: 'pkcs8',
  });
  const kemKey = crypto.createPrivateKey({
    key: bundle.subarray(32),
    format: 'raw-seed',
    asymmetricKeyType: 'ml-kem-1024',
  });
  const x = Buffer.from(crypto.createPublicKey(xKey).export({ format: 'jwk' }).x, 'base64url');
  const k = crypto.createPublicKey(kemKey).export({ format: 'raw-public' });
  if (value.x !== x.toString('base64url') || value.k !== k.toString('base64url')) {
    throw new Refused('Nøglefilens to halvdele passer ikke sammen.');
  }
  bundle.fill(0);
  return { xKey, kemKey, x, k };
}

function parse(file) {
  if (file.length < MAGIC.length + 1 || !file.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Refused('Filen er ikke en backup fra Studio.');
  }
  let at = MAGIC.length;
  const nameSize = file[at];
  at += 1;
  const name = file.subarray(at, (at += nameSize)).toString('latin1');
  const box = file.subarray(at, (at += BOX));
  at += STREAM_HEADER;
  if (!NAME.test(name) || at > file.length)
    throw new Refused('Filen er ikke en backup fra Studio.');
  return { name, box, ad: file.subarray(0, at), rest: file.subarray(at) };
}

function unwrap(box, key, name) {
  if (box[0] !== 1) throw new Refused('Backuppen kan ikke åbnes med denne nøgle.');
  const ephemeral = box.subarray(1, 33);
  const ciphertext = box.subarray(33, 1601);
  const iv = box.subarray(1601, 1613);
  const sealed = box.subarray(1613);
  try {
    const peer = crypto.createPublicKey({
      key: { kty: 'OKP', crv: 'X25519', x: Buffer.from(ephemeral).toString('base64url') },
      format: 'jwk',
    });
    const sharedX = crypto.diffieHellman({ privateKey: key.xKey, publicKey: peer });
    const sharedK = crypto.decapsulate(key.kemKey, ciphertext);
    const transcript = crypto
      .createHash('sha512')
      .update(Buffer.concat([ciphertext, ephemeral, key.k, key.x]))
      .digest();
    const wrapKey = Buffer.from(
      crypto.hkdfSync(
        'sha512',
        Buffer.concat([sharedK, sharedX]),
        Buffer.alloc(0),
        Buffer.concat([LABEL, transcript]),
        32,
      ),
    );
    const decipher = crypto.createDecipheriv('aes-256-gcm', wrapKey, iv);
    decipher.setAAD(Buffer.from(`bmo-studio/v1/backup|${name}`));
    decipher.setAuthTag(sealed.subarray(32));
    return Buffer.concat([decipher.update(sealed.subarray(0, 32)), decipher.final()]);
  } catch {
    throw new Refused('Backuppen kan ikke åbnes med denne nøgle, eller den er ændret.');
  }
}

function pull(streamKey, ad, rest) {
  const size = Buffer.alloc(4);
  size.writeUInt32BE(ad.length);
  const run = spawnSync('php', ['-d', 'display_errors=stderr', '-r', PULL], {
    input: Buffer.concat([streamKey, size, ad, rest]),
    maxBuffer: 1 << 30,
  });
  streamKey.fill(0);
  if (run.error)
    throw new Refused('PHP med libsodium skal være installeret for at åbne en backup.');
  if (run.status !== 0) throw new Refused('Backuppen er ændret eller ufuldstændig.');
  return run.stdout;
}

function entries(plain) {
  const found = new Map();
  let at = 0;
  while (at < plain.length) {
    if (at + 2 > plain.length) throw new Refused('Backuppens indhold er ødelagt.');
    const nameSize = plain.readUInt16BE(at);
    const name = plain.subarray(at + 2, at + 2 + nameSize).toString('utf8');
    at += 2 + nameSize;
    if (at + 8 > plain.length) throw new Refused('Backuppens indhold er ødelagt.');
    const size = Number(plain.readBigUInt64BE(at));
    at += 8;
    if (!ENTRY.test(name) || found.has(name) || at + size > plain.length) {
      throw new Refused('Backuppens indhold er ødelagt.');
    }
    found.set(name, plain.subarray(at, at + size));
    at += size;
  }
  return found;
}

function checked(found, name) {
  const manifest = JSON.parse(found.get('manifest.json')?.toString('utf8') ?? 'null');
  if (manifest?.v !== 1 || manifest.fil !== name || typeof manifest.filer !== 'object') {
    throw new Refused('Backuppens indholdsliste passer ikke.');
  }
  const listed = Object.keys(manifest.filer).sort();
  const present = [...found.keys()].filter(item => item !== 'manifest.json').sort();
  if (JSON.stringify(listed) !== JSON.stringify(present)) {
    throw new Refused('Backuppens indholdsliste passer ikke.');
  }
  for (const item of present) {
    const data = found.get(item);
    const hash = crypto.createHash('sha256').update(data).digest('hex');
    if (manifest.filer[item].stoerrelse !== data.length || manifest.filer[item].sha256 !== hash) {
      throw new Refused('Backuppens indholdsliste passer ikke.');
    }
  }
  return manifest;
}

function headMatches(folder, manifest) {
  const zero = '0'.repeat(64);
  let line;
  try {
    const file = pathToFileURL(path.join(folder, 'studio.sqlite'));
    file.searchParams.set('immutable', '1');
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      line = db.prepare('SELECT nr, kaede, aaben FROM logbog ORDER BY nr DESC LIMIT 1').get();
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
  const head = line ?? { nr: 0, kaede: zero, aaben: zero };
  return (
    manifest.logbog?.nr === head.nr &&
    manifest.logbog.kaede === head.kaede &&
    manifest.logbog.aaben === head.aaben
  );
}

function writeOut(folder, found) {
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  fs.chmodSync(folder, 0o700);
  for (const [name, data] of found) {
    const file = path.join(folder, ...name.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, data, { mode: 0o600, flag: 'wx' });
  }
}

const [source, keyFile, target] = process.argv.slice(2);
if (!source || !keyFile || !target || process.argv.length > 5) {
  stop('Brug: node studio/backup-open.mjs <backup.bmo> <nøglefil> <mappe uden for projektet>', 2);
}
if (insideProject(target)) stop('Den mappe ligger i projektet. Vælg en mappe uden for projektet.');
if (fs.existsSync(target) && fs.readdirSync(target).length) stop('Mappen er ikke tom.');
try {
  const key = readKey(keyFile, await passphrase());
  const { name, box, ad, rest } = parse(fs.readFileSync(source));
  const found = entries(pull(unwrap(box, key, name), ad, rest));
  const manifest = checked(found, name);
  writeOut(path.resolve(target), found);
  if (!headMatches(path.resolve(target), manifest)) {
    throw new Refused(
      'Logbogen i databasen passer ikke med backuppens indholdsliste. Stol ikke på kopien.',
    );
  }
  const files = [...found.keys()].filter(item => item !== 'manifest.json');
  console.log(`Backuppen er åben: ${name}, lavet ${manifest.tid}.`);
  console.log(
    `Logbogen går til linje ${manifest.logbog.nr} (kæde ${manifest.logbog.kaede.slice(0, 12)}).`,
  );
  console.log(`Nøgle ${manifest.noegle}. Filer: ${files.join(', ')}.`);
  console.log('Mappen rummer nu databasen og dens nøgle i klar tekst. Pas godt på den.');
} catch (error) {
  stop(error instanceof Refused ? error.message : 'Backuppen kan ikke åbnes.');
}
