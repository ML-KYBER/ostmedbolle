import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../support/paths.mjs';
import { emptyFolder } from '../../support/server.mjs';
import { admin, check, data, php, shared, site } from './common.mjs';

export async function postQuantumBoxes() {
  const bad = shared.pq({
    op: 'verificer',
    besked: shared.message.toString('base64url'),
    pk: shared.dsaPublic,
    sig: shared.flipped.toString('base64url'),
  });
  check(
    'pq: verificer accepts a good signature',
    shared.good.svar?.ok === true && shared.good.svar.gyldig === true,
    shared.good,
  );
  check(
    'pq: verificer refuses a flipped bit',
    bad.svar?.ok === true && bad.svar.gyldig === false,
    bad,
  );

  const xPrivate = crypto.randomBytes(32);
  const xKey = crypto.createPrivateKey({
    key: Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), xPrivate]),
    format: 'der',
    type: 'pkcs8',
  });
  const x = Buffer.from(crypto.createPublicKey(xKey).export({ format: 'jwk' }).x, 'base64url');
  const kemKey = crypto.createPrivateKey({
    key: crypto.randomBytes(64),
    format: 'raw-seed',
    asymmetricKeyType: 'ml-kem-1024',
  });
  const k = crypto.createPublicKey(kemKey).export({ format: 'raw-public' });
  const secret = crypto.randomBytes(32);
  const aad = Buffer.from('bmo-studio/v1/backup|studio-2026-12-03.bmo');
  const wrapped = shared.pq({
    op: 'pak',
    hemmelighed: secret.toString('base64url'),
    x: x.toString('base64url'),
    k: k.toString('base64url'),
    aad: aad.toString('base64url'),
  });
  const unwrap = (box, extraAad = aad) => {
    if (box.length !== 1661 || box[0] !== 1) throw new Error('form');
    const ePk = box.subarray(1, 33);
    const ct = box.subarray(33, 1601);
    const iv = box.subarray(1601, 1613);
    const sealedSecret = box.subarray(1613);
    const sharedX = crypto.diffieHellman({
      privateKey: xKey,
      publicKey: crypto.createPublicKey({
        key: { kty: 'OKP', crv: 'X25519', x: ePk.toString('base64url') },
        format: 'jwk',
      }),
    });
    const sharedK = crypto.decapsulate(kemKey, ct);
    const info = Buffer.concat([
      Buffer.from('bmo-studio/v1/hybrid-pak'),
      crypto
        .createHash('sha512')
        .update(Buffer.concat([ct, ePk, k, x]))
        .digest(),
    ]);
    const wrapKey = Buffer.from(
      crypto.hkdfSync('sha512', Buffer.concat([sharedK, sharedX]), Buffer.alloc(0), info, 32),
    );
    const decipher = crypto.createDecipheriv('aes-256-gcm', wrapKey, iv);
    decipher.setAAD(extraAad);
    decipher.setAuthTag(sealedSecret.subarray(-16));
    return Buffer.concat([decipher.update(sealedSecret.subarray(0, -16)), decipher.final()]);
  };
  const box = Buffer.from(wrapped.svar?.boks ?? '', 'base64url');
  let opened = null;
  try {
    opened = unwrap(box);
  } catch {}
  check(
    'pq: pak opens with the reference unwrap',
    opened !== null && opened.equals(secret),
    wrapped,
  );
  const tamperedBox = Buffer.from(box);
  tamperedBox[700] ^= 1;
  let tamperOpened = true;
  try {
    unwrap(tamperedBox);
  } catch {
    tamperOpened = false;
  }
  check('pq: a changed pak byte does not open', tamperOpened === false);
  const tlsReply = shared.pq({ op: 'tls', vaert: 'localhost' });
  check(
    'pq: tls to an unreachable host is a clean ok:false',
    JSON.stringify(tlsReply.svar) === '{"ok":false}' && tlsReply.sekunder < 5.5,
    tlsReply,
  );
  check('pq: unknown op is PqError', typeof shared.pq({ op: 'hemmelig' }).fejl === 'string');
  const huge = shared.pq({ op: 'pak', hemmelighed: 'A'.repeat(1100000) });
  check('pq: huge input is PqError', huge.fejl === 'stor', huge);
  const helper = spawnSync(process.execPath, [path.join(site, 'app/pq.mjs')], {
    input: 'A'.repeat(1100000),
    encoding: 'utf8',
    timeout: 10000,
  });
  check(
    'pq.mjs: huge input refused by the helper too',
    helper.status === 2 && JSON.parse(helper.stdout).fejl === 'stor',
    helper.stdout,
  );
  const fakes = emptyFolder('studio-core-fake-');
  fs.writeFileSync(path.join(fakes, 'killed.sh'), '#!/bin/sh\nkill -9 $$\n', { mode: 0o700 });
  fs.writeFileSync(path.join(fakes, 'hangs.sh'), '#!/bin/sh\nexec /bin/sleep 30\n', {
    mode: 0o700,
  });
  const killed = shared.pq({ op: 'selvtest' }, { STUDIO_NODE: path.join(fakes, 'killed.sh') });
  check('pq: a killed process is PqError', typeof killed.fejl === 'string', killed);
  const hangs = shared.pq({ op: 'selvtest' }, { STUDIO_NODE: path.join(fakes, 'hangs.sh') });
  check(
    'pq: a hanging process is PqError, not a hang',
    hangs.fejl === 'tid' && hangs.sekunder < 6,
    hangs,
  );
  const missing = shared.pq({ op: 'selvtest' }, { STUDIO_NODE: path.join(fakes, 'findes-ikke') });
  check('pq: no Node is PqError', typeof missing.fejl === 'string', missing);

  const selftest = admin(data, ['selvtest']);
  check(
    'cli: selvtest passes',
    selftest.status === 0 && !/fejl/.test(selftest.stdout),
    selftest.stdout + selftest.stderr,
  );
  const help = admin(data, []);
  check(
    'cli: lists the commands',
    help.status === 0 &&
      ['noegler vis', 'noegler roter', 'logbog tjek', 'logbog vis', 'selvtest'].every(name =>
        help.stdout.includes(name),
      ),
    help.stdout,
  );
  const refused = php(path.join(ROOT, 'tests/support/studio/session.php'), [], {
    STUDIO_MODE: 'production',
    STUDIO_DATA: data,
  });
  check(
    'session.php refuses without STUDIO_MODE=test',
    refused.status !== 0 && refused.stdout === '',
  );
}
