import { get, post } from '../core/api-client.js';
import { decode, encode } from '../core/base64url.js';
import { concat, hex, randomBytes, sameBytes, utf8, wipe } from './bytes.js';
import { unwrap, wrap, x25519Private, x25519Public } from './hybrid-wrap.js';
import { dsaSign, engine, kemPublicKey } from './post-quantum.js';
import {
  VERSION,
  aesKey,
  forget,
  hkdfBase,
  openBytes,
  sealBytes,
  seed,
  teamKeys,
} from './team-key.js';
import { state, update } from '../core/state.js';

const ID = /^[0-9a-f]{32}$/;
const PASSKEY = /^[0-9a-f]{16}$/;
const TEXT = {
  laast: 'Lås op med Face ID først.',
  'uden-prf':
    'Denne enhed kan ikke låse op. Kladder og private noter kræver en telefon med Face ID.',
  venter: 'Denne enhed venter på adgang. Bed et andet medlem om at give den adgang på Hjem.',
  motor: 'Denne browser kan ikke låse op endnu.',
  fejl: 'Det lykkedes ikke at låse op. Prøv igen.',
  falsk:
    'Den nøgle, denne enhed fik, er ikke holdets. Bed et andet medlem om at give den adgang igen på Hjem.',
  aftryk:
    'Holdets nøgler på serveren passer ikke med dem, denne enhed kender. Enheden bliver låst. Sig det til de andre.',
};

export class LockedError extends Error {
  constructor(reason) {
    super(TEXT[reason] ?? TEXT.laast);
    this.name = 'LockedError';
    this.code = 'laast';
    this.reason = reason;
  }
}

let held = null;
let generation = 0;
let queue = Promise.resolve(false);

const subtle = () => globalThis.crypto.subtle;
const skAad = passkey => `bmo-studio/v1/enhed-sk|${passkey}`;
const holdAad = (nr, passkey) => `bmo-studio/v1/hold|${nr}|${passkey}`;
const pinAad = passkey => `bmo-studio/v1/aftryk|${passkey}`;

export function lockReason() {
  if (state.passkey?.prf === false) return 'uden-prf';
  return state.lockReason ?? 'laast';
}

export function lockMessage() {
  return held ? '' : TEXT[lockReason()];
}

function need(team = held) {
  if (!team || team !== held) throw new LockedError(lockReason());
  return team;
}

async function ownPublic(bundle) {
  const x = await x25519Public(await x25519Private(bundle.subarray(0, 32)));
  return { x, k: await kemPublicKey(bundle.subarray(32)) };
}

async function ownPasskey() {
  if (PASSKEY.test(state.passkey?.id ?? '')) return state.passkey.id;
  const me = await get('mig');
  if (!me.inde) throw new Error('ind');
  return me.passkey.id;
}

async function deviceBundle(key, passkey) {
  const keys = await get('noegler');
  if (keys.min) {
    return { keys, bundle: await openBytes(key, 1, skAad(passkey), decode(keys.min.sk)) };
  }
  const bundle = randomBytes(96);
  const { x, k } = await ownPublic(bundle);
  const sk = await sealBytes(key, [VERSION], skAad(passkey), bundle);
  try {
    await post('noegler-gem', { x: encode(x), k: encode(k), sk: encode(sk) });
  } catch (error) {
    wipe(bundle);
    if (error?.code !== 'optaget') throw error;
    return deviceBundle(key, passkey);
  }
  return { keys: await get('noegler'), bundle };
}

async function createTeam(bundle, passkey) {
  const secret = randomBytes(32);
  try {
    const team = await teamKeys(secret, 1, true);
    const hold = await wrap(secret, await ownPublic(bundle), holdAad(1, passkey));
    const { publics } = team;
    forget(team);
    await post('hold-opret', {
      hold: encode(hold),
      ed: encode(publics.ed),
      ml: encode(publics.ml),
    });
  } catch (error) {
    if (error?.code !== 'optaget') throw error;
  } finally {
    wipe(secret);
  }
  return get('noegler');
}

async function teamPrint(ed, ml) {
  return new Uint8Array(await subtle().digest('SHA-256', concat(ed, ml)));
}

async function pinMatches(pinKey, passkey, mine, print) {
  if (!mine.aftryk) return true;
  try {
    return sameBytes(await openBytes(pinKey, 1, pinAad(passkey), decode(mine.aftryk)), print);
  } catch {
    return false;
  }
}

async function teamFromWrap(mine, bundle, nr, passkey, served) {
  let secret;
  try {
    secret = await unwrap(decode(mine.hold), bundle, holdAad(nr, passkey));
  } catch (error) {
    if (error?.code === 'motor') throw error;
    return null;
  }
  const team = await teamKeys(secret, nr, true);
  if (sameBytes(team.publics.ed, served.ed) && sameBytes(team.publics.ml, served.ml)) return team;
  forget(team);
  return null;
}

function finish(ticket, team, why) {
  if (ticket !== generation) {
    forget(team);
    return false;
  }
  forget(held);
  held = team;
  update({ locked: !team, lockReason: team ? null : why });
  return Boolean(team);
}

async function open(prf, ticket) {
  let bundle = null;
  try {
    await engine();
    const passkey = await ownPasskey();
    const base = await hkdfBase(prf);
    wipe(prf);
    const pinKey = await aesKey(base, 'enhed-aftryk');
    let keys;
    ({ keys, bundle } = await deviceBundle(await aesKey(base, 'enhed'), passkey));
    if (keys.hold_nr === 0) keys = await createTeam(bundle, passkey);
    const mine = keys.min;
    if (!mine?.hold || mine.hold_nr !== keys.hold_nr) return finish(ticket, null, 'venter');
    const served = { ed: decode(keys.signatur.ed), ml: decode(keys.signatur.ml) };
    const print = await teamPrint(served.ed, served.ml);
    if (!(await pinMatches(pinKey, passkey, mine, print))) return finish(ticket, null, 'aftryk');
    const team = await teamFromWrap(mine, bundle, keys.hold_nr, passkey, served);
    if (!team) {
      await post('hold-retur', { hold_nr: keys.hold_nr }).catch(() => {});
      return finish(ticket, null, 'falsk');
    }
    team.print = print;
    if (!mine.aftryk) {
      const sealed = await sealBytes(pinKey, [VERSION], pinAad(passkey), print);
      await post('aftryk-gem', { aftryk: encode(sealed) }).catch(() => {});
    }
    return finish(ticket, team, null);
  } catch (error) {
    const why = { motor: 'motor', laast: 'uden-prf' }[error?.code] ?? 'fejl';
    return finish(ticket, null, why);
  } finally {
    wipe(prf, bundle);
  }
}

export function unlock(prf) {
  const copy = prf ? new Uint8Array(prf) : null;
  if (!(copy?.length >= 16)) return Promise.resolve(Boolean(held));
  const ticket = generation;
  const run = queue.then(() => open(copy, ticket));
  queue = run.catch(() => false);
  return run;
}

export function lock() {
  generation += 1;
  forget(held);
  held = null;
  update({ locked: true, lockReason: null });
}

async function sealValue(label, id, value) {
  const team = need();
  if (!ID.test(String(id))) throw new Error('id');
  const aad = `bmo-studio/v1/${label}|${id}|${team.holdNr}`;
  const plain = utf8(JSON.stringify(value));
  return encode(await sealBytes(team.draftKey, [VERSION, team.holdNr], aad, plain));
}

async function openValue(label, id, envelope) {
  const team = need();
  const box = typeof envelope === 'string' ? decode(envelope) : new Uint8Array(envelope);
  if (!ID.test(String(id)) || box[1] !== team.holdNr) throw new Error('boks');
  const plain = await openBytes(team.draftKey, 2, `bmo-studio/v1/${label}|${id}|${box[1]}`, box);
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain));
}

export function sealDraft(id, value) {
  return sealValue('kladde', id, value);
}

export function openDraft(id, envelope) {
  return openValue('kladde', id, envelope);
}

export async function sealNote(uid, text) {
  if (text === null || text === undefined || text === '') return null;
  return sealValue('note', uid, String(text));
}

export async function openNote(uid, envelope) {
  if (envelope === null || envelope === undefined || envelope === '') return null;
  const text = await openValue('note', uid, envelope);
  if (typeof text !== 'string') throw new Error('boks');
  return text;
}

export function pinnedKeys() {
  if (!held?.publics || !held.print) return null;
  return {
    nr: held.holdNr,
    ed: encode(held.publics.ed),
    ml: encode(held.publics.ml),
    aftryk: hex(held.print.subarray(0, 8)).replace(/(.{4})(?=.)/g, '$1 '),
  };
}

export function signers() {
  const team = need();
  return {
    key: team.holdNr,
    async ed(message) {
      need(team);
      return new Uint8Array(await subtle().sign('Ed25519', team.edKey, utf8(message)));
    },
    async ml(message) {
      const mlSeed = need(team).mlSeed.slice();
      try {
        return await dsaSign(mlSeed, utf8(message));
      } finally {
        wipe(mlSeed);
      }
    },
  };
}

export async function statsKeys() {
  await queue;
  const team = need();
  const base = await hkdfBase(team.secret);
  const raw = await seed(base, 'statistik');
  try {
    const privateKey = await x25519Private(raw);
    const publicKey = await x25519Public(privateKey);
    const dayKey = await aesKey(base, 'statistik-dag');
    need(team);
    return { nr: team.holdNr, privateKey, publicKey, dayKey };
  } finally {
    wipe(raw);
  }
}

export async function pendingGrants() {
  await queue;
  if (!held) return [];
  const keys = await get('noegler');
  if (!keys.min?.hold || keys.min.hold_nr !== keys.hold_nr) return [];
  return keys.mangler.map(({ passkey, navn, enhed }) => ({ passkey, navn, enhed }));
}

export async function giveTeamKey(passkeyId) {
  await queue;
  const team = need();
  const keys = await get('noegler');
  const target = keys.mangler.find(item => item.passkey === passkeyId);
  if (keys.hold_nr !== team.holdNr || !target) throw new Error('mangler');
  const secret = need(team).secret.slice();
  try {
    const recipient = { x: decode(target.x), k: decode(target.k) };
    const hold = await wrap(secret, recipient, holdAad(team.holdNr, passkeyId));
    need(team);
    const packages = [{ passkey: passkeyId, hold: encode(hold) }];
    await post('hold-pak', { hold_nr: team.holdNr, pakker: packages });
  } finally {
    wipe(secret);
  }
  return true;
}
