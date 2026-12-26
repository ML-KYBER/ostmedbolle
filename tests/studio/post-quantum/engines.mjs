import crypto from 'node:crypto';
import { b64, check } from './common.mjs';

const ENGINES = ['chromium', 'noble', 'node'];

const SEEDS = [...ENGINES, 'shared'];

const raw = text => Buffer.from(text, 'base64');

export async function pageRound(input) {
  const pq = await import('/assets/js/keys/post-quantum.js');
  const d = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));
  const e = bytes => {
    let text = '';
    for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte);
    return btoa(text);
  };
  const out = { engine: await pq.engine(), kem: {}, dsa: {}, enc: {}, dec: {}, sig: null };
  out.times = [];
  out.ver = {};
  for (const [name, seed] of Object.entries(input.kemSeeds ?? {}))
    out.kem[name] = e(await pq.kemPublicKey(d(seed)));
  for (const [name, seed] of Object.entries(input.dsaSeeds ?? {}))
    out.dsa[name] = e(await pq.dsaPublicKey(d(seed)));
  for (const [name, item] of Object.entries(input.encTo ?? {})) {
    const result = await pq.kemEncapsulate(d(out.kem[item] ?? item));
    out.enc[name] = { ct: e(result.ciphertext), ss: e(result.sharedKey) };
  }
  for (const [name, item] of Object.entries(input.dec ?? {}))
    out.dec[name] = e(await pq.kemDecapsulate(d(item.seed), d(item.ct)));
  for (let round = 0; input.sign && round < input.sign.times; round += 1) {
    const start = performance.now();
    out.sig = e(await pq.dsaSign(d(input.sign.seed), input.sign.msg));
    out.times.push(performance.now() - start);
  }
  for (const [name, item] of Object.entries(input.verify ?? {}))
    out.ver[name] = await pq.dsaVerify(d(item.pub), item.msg, d(item.sig));
  return out;
}

export function nodeRound(input) {
  const kemKey = seed =>
    crypto.createPrivateKey({
      key: raw(seed),
      format: 'raw-seed',
      asymmetricKeyType: 'ml-kem-1024',
    });
  const dsaKey = seed =>
    crypto.createPrivateKey({ key: raw(seed), format: 'raw-seed', asymmetricKeyType: 'ml-dsa-87' });
  const publicOf = key => b64(crypto.createPublicKey(key).export({ format: 'raw-public' }));
  const out = { engine: 'node', kem: {}, dsa: {}, enc: {}, dec: {}, sig: null, ver: {} };
  for (const [name, seed] of Object.entries(input.kemSeeds ?? {}))
    out.kem[name] = publicOf(kemKey(seed));
  for (const [name, seed] of Object.entries(input.dsaSeeds ?? {}))
    out.dsa[name] = publicOf(dsaKey(seed));
  for (const [name, item] of Object.entries(input.encTo ?? {})) {
    const key = crypto.createPublicKey({
      key: raw(out.kem[item] ?? item),
      format: 'raw-public',
      asymmetricKeyType: 'ml-kem-1024',
    });
    const result = crypto.encapsulate(key);
    out.enc[name] = { ct: b64(result.ciphertext), ss: b64(result.sharedKey) };
  }
  for (const [name, item] of Object.entries(input.dec ?? {}))
    out.dec[name] = b64(crypto.decapsulate(kemKey(item.seed), raw(item.ct)));
  if (input.sign)
    out.sig = b64(crypto.sign(null, Buffer.from(input.sign.msg), dsaKey(input.sign.seed)));
  for (const [name, item] of Object.entries(input.verify ?? {})) {
    const key = crypto.createPublicKey({
      key: raw(item.pub),
      format: 'raw-public',
      asymmetricKeyType: 'ml-dsa-87',
    });
    out.ver[name] = crypto.verify(null, Buffer.from(item.msg), key, raw(item.sig));
  }
  return out;
}

const seeds = {
  kem: Object.fromEntries(SEEDS.map(name => [name, b64(crypto.randomBytes(64))])),
  dsa: Object.fromEntries(SEEDS.map(name => [name, b64(crypto.randomBytes(32))])),
};

const messages = Object.fromEntries(
  ENGINES.map(name => [name, `bmo-studio/v1/proeve|${name}|æøå`]),
);

function flipped(text) {
  const bytes = raw(text);
  bytes[100] ^= 1;
  return b64(bytes);
}

function verifyInput(signers, results) {
  const input = {};
  for (const signer of signers) {
    const { sig, dsa } = results[signer];
    const pub = dsa[signer];
    input[signer] = { pub, msg: messages[signer], sig };
    input[`${signer}-tekst`] = { pub, msg: `${messages[signer]}!`, sig };
    input[`${signer}-signatur`] = { pub, msg: messages[signer], sig: flipped(sig) };
  }
  return input;
}

export function firstRound(me, results, earlier) {
  const others = ENGINES.filter(name => name !== me);
  return {
    kemSeeds: seeds.kem,
    dsaSeeds: seeds.dsa,
    encTo: Object.fromEntries(others.map(name => [name, name])),
    dec: Object.fromEntries(
      earlier.map(name => [name, { seed: seeds.kem[me], ct: results[name].enc[me].ct }]),
    ),
    sign: { seed: seeds.dsa[me], msg: messages[me], times: me === 'noble' ? 5 : 1 },
    verify: verifyInput(earlier, results),
  };
}

export function laterRound(me, results, senders) {
  return {
    dec: Object.fromEntries(
      senders.map(name => [name, { seed: seeds.kem[me], ct: results[name].enc[me].ct }]),
    ),
    verify: verifyInput(senders, results),
  };
}

export function merge(target, extra) {
  Object.assign(target.dec, extra.dec);
  Object.assign(target.ver, extra.ver);
}

export function checkAgreement(results) {
  check(
    'engines: chromium native, webkit noble',
    results.chromium?.engine === 'native' && results.noble?.engine === 'noble',
    `${results.chromium?.engine} ${results.noble?.engine}`,
  );
  for (const seed of SEEDS) {
    const kem = ENGINES.map(engine => results[engine]?.kem[seed]);
    const dsa = ENGINES.map(engine => results[engine]?.dsa[seed]);
    check(
      `same ML-KEM-1024 seed, same public key in all three (${seed})`,
      new Set(kem).size === 1 && raw(kem[0]).length === 1568,
      kem.map(item => item?.slice(0, 12)),
    );
    check(
      `same ML-DSA-87 seed, same public key in all three (${seed})`,
      new Set(dsa).size === 1 && raw(dsa[0]).length === 2592,
      dsa.map(item => item?.slice(0, 12)),
    );
  }
  for (const from of ENGINES) {
    for (const to of ENGINES.filter(name => name !== from)) {
      const sent = results[from]?.enc[to]?.ss;
      check(
        `ML-KEM-1024: ${from} encapsulates, ${to} decapsulates`,
        sent && raw(sent).length === 32 && sent === results[to]?.dec[from],
      );
      const ver = results[to]?.ver ?? {};
      check(
        `ML-DSA-87: ${from} signs, ${to} verifies`,
        ver[from] === true && raw(results[from].sig).length === 4627,
      );
      check(
        `ML-DSA-87: ${to} refuses ${from}'s signature on a changed text or with a changed byte`,
        ver[`${from}-tekst`] === false && ver[`${from}-signatur`] === false,
      );
    }
  }
}
