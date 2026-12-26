import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { check, shared } from './common.mjs';

export function capture() {
  const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  const view = value => {
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (ArrayBuffer.isView(value))
      return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return null;
  };
  const send = (kind, value) => {
    const bytes = view(value);
    if (bytes && bytes.length >= 16) window.__e2eTest(kind, hex(bytes));
  };
  const fromB64u = text =>
    Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), char =>
      char.charCodeAt(0),
    );
  const container = navigator.credentials;
  if (container) {
    const grab = credential => {
      const first = credential?.getClientExtensionResults?.()?.prf?.results?.first;
      if (first) send('prf', first);
      return credential;
    };
    const create = container.create.bind(container);
    const get = container.get.bind(container);
    container.create = options => create(options).then(grab);
    container.get = options => {
      window.__e2eTest('get', '');
      return get(options).then(grab);
    };
  }
  const random = Crypto.prototype.getRandomValues;
  Crypto.prototype.getRandomValues = function (array) {
    const out = random.call(this, array);
    if (array.byteLength >= 32) send('random', array);
    return out;
  };
  const subtle = SubtleCrypto.prototype;
  for (const [name, kind] of [
    ['deriveBits', 'derive'],
    ['decrypt', 'decrypt'],
    ['decapsulateBits', 'derive'],
  ]) {
    const original = subtle[name];
    if (typeof original !== 'function') continue;
    subtle[name] = function (...args) {
      return original.apply(this, args).then(out => {
        send(kind, out);
        return out;
      });
    };
  }
  const encapsulate = subtle.encapsulateBits;
  if (typeof encapsulate === 'function') {
    subtle.encapsulateBits = function (...args) {
      return encapsulate.apply(this, args).then(out => {
        send('derive', out.sharedKey);
        return out;
      });
    };
  }
  const importKey = subtle.importKey;
  subtle.importKey = function (format, data, algorithm, ...rest) {
    const bytes = view(data);
    const name = typeof algorithm === 'string' ? algorithm : algorithm?.name;
    if (bytes && format === 'pkcs8') send('import', bytes.subarray(16));
    if (bytes && (format === 'raw-seed' || (format === 'raw' && name === 'HKDF')))
      send('import', bytes);
    return importKey.call(this, format, data, algorithm, ...rest);
  };
  const exportKey = subtle.exportKey;
  subtle.exportKey = function (format, key) {
    return exportKey.call(this, format, key).then(out => {
      if (format === 'jwk' && out?.d) send('export', fromB64u(out.d));
      if (['pkcs8', 'raw-seed', 'raw-private'].includes(format)) send('export', out);
      return out;
    });
  };
  document.addEventListener('securitypolicyviolation', event =>
    window.__e2eTest('violation', `${event.violatedDirective} ${event.blockedURI}`),
  );
}

export async function lookingForLeaks() {
  const leaksFound = leaks(shared.record, shared.ref, [
    shared.secretSeen,
    shared.team.draftKey,
    shared.team.edSeed,
    shared.team.mlSeed,
    ...shared.prfA.map(shared.ref.deviceKey),
    ...shared.prfB.map(shared.ref.deviceKey),
    shared.bundleA,
    shared.bundleB,
  ]);
  check('capture: secrets were seen in the pages', leaksFound.secrets > 20, leaksFound.secrets);
  check(
    'no request body holds the PRF bytes, a device key, a bundle, the team secret or a derived key',
    shared.record.bodies.length > 40 && leaksFound.hits.length === 0,
    leaksFound.hits.join(' | '),
  );
  const files = ['studio.sqlite', 'studio.sqlite-wal', 'studio.sqlite-shm']
    .map(name => path.join(shared.t.data, name))
    .filter(file => fs.existsSync(file));
  const stored = Buffer.concat(files.map(file => fs.readFileSync(file)));
  check(
    'database: holds no plain draft or note text',
    stored.length > 0 &&
      !stored.includes(shared.marker) &&
      !stored.includes(shared.noteMarker) &&
      !stored.includes('Testbageriet'),
  );
  check(
    'no request to the noble engine in Chromium',
    !shared.record.bodies.some(item => item.url.includes('post-quantum-noble')),
  );
  check(
    'no policy violation',
    shared.record.violations.length === 0,
    shared.record.violations.join(' | '),
  );
  const mine = shared.record.errors.filter(error =>
    /e2e-keys|hybrid-wrap|post-quantum/.test(error),
  );
  check('no page error from the key modules', mine.length === 0, mine.join(' | '));
  if (shared.record.errors.length > mine.length)
    console.log(
      `note: page errors from other modules: ${shared.record.errors.length - mine.length}`,
    );
  check('logbog: the chain verifies', shared.t.cli('logbog', 'tjek').code === 0);
  const deviceLines = JSON.parse(
    shared.t.php(
      'echo json_encode(array_values(array_filter(log_lines(null, 100), static fn (array $l): bool => $l["art"] === "noegle" && !isset($l["tekst"]["hold"]))));',
    ) || '[]',
  );
  const printA = createHash('sha256')
    .update(
      Buffer.concat([shared.buf(shared.noeglerA.x ?? ''), shared.buf(shared.noeglerA.k ?? '')]),
    )
    .digest('hex')
    .slice(0, 16);
  check(
    'logbog: a new device key is a noegle line with the member, the passkey and its fingerprint',
    deviceLines.some(
      line =>
        line.tekst?.passkey === shared.passkeyA &&
        line.tekst.aftryk === printA &&
        line.medlem === shared.meA.medlem?.id,
    ) && deviceLines.length >= 3,
    JSON.stringify(deviceLines).slice(0, 300),
  );
  check(
    'logbog: the team key and the grant are lines',
    (shared.t.cli('logbog', 'vis', '200').out.match(/noegle/g) ?? []).length >= 2,
  );
}

function leaks(record, ref, extra) {
  const points = new Set();
  const secrets = new Map();
  const add = bytes => {
    if (bytes && bytes.length >= 16 && bytes.some(byte => byte !== 0))
      secrets.set(bytes.toString('hex'), bytes);
  };
  for (const item of record.captured) {
    const bytes = Buffer.from(item.hex, 'hex');
    if (bytes.length === 32 && ['random', 'import'].includes(item.kind))
      points.add(ref.x25519Public(bytes).toString('hex'));
  }
  for (const item of record.captured) {
    if (item.kind === 'derive' && points.has(item.hex)) continue;
    add(Buffer.from(item.hex, 'hex'));
  }
  for (const bytes of extra) add(Buffer.from(bytes));
  const hits = [];
  for (const item of record.bodies) {
    const text = `${item.url}\n${item.body}`;
    const decoded = (text.match(/[A-Za-z0-9_-]{22,}/g) ?? []).map(token =>
      Buffer.from(token, 'base64url'),
    );
    for (const [hex, bytes] of secrets) {
      const forms = [hex, bytes.toString('base64url'), bytes.toString('base64')];
      if (forms.some(form => text.includes(form)) || decoded.some(blob => blob.includes(bytes))) {
        hits.push(`${item.who} ${new URL(item.url).searchParams.get('h')} ${hex.slice(0, 12)}`);
      }
    }
  }
  return { secrets: secrets.size, hits };
}
