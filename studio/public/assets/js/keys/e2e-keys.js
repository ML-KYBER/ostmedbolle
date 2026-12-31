import { get, post } from '../core/api-client.js';
import { decode, encode } from '../core/base64url.js';
import { randomBytes, sameBytes, utf8, wipe } from './bytes.js';
import {
  createTeam,
  holdAad,
  openDevice,
  pinMatches,
  printOf,
  sealPin,
  shownPrint,
  teamFromWrap,
} from './device-keys.js';
import { wrap, x25519Private, x25519Public } from './hybrid-wrap.js';
import { lastKey, rememberKey } from './last-key.js';
import { LockedError, lockReason } from './lock-reasons.js';
import { dsaSign, engine } from './post-quantum.js';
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
import { update } from '../core/state.js';

const ID = /^[0-9a-f]{32}$/;

let held = null;
let asked = null;
let generation = 0;
let queue = Promise.resolve(false);

const subtle = () => globalThis.crypto.subtle;
const olderAad = (before, nr) => `bmo-studio/v1/forrige|${before}|${nr}`;

function need(team = held) {
  if (!team || team !== held) throw new LockedError(lockReason());
  return team;
}

function letGo(...teams) {
  for (const team of teams) {
    forget(team?.older);
    forget(team);
  }
}

function hold(ticket, team, patch) {
  if (ticket !== generation) {
    letGo(team);
    return false;
  }
  if (held !== team) letGo(held);
  if (asked !== team) letGo(asked);
  held = patch.locked ? null : team;
  asked = patch.locked ? team : null;
  if (held) rememberKey(held.holdNr);
  update({ lockReason: null, print: null, ...patch });
  return !patch.locked;
}

const finish = (ticket, team) => hold(ticket, team, { locked: false });

const refuse = (ticket, reason, print) =>
  hold(ticket, null, {
    locked: true,
    lockReason: reason,
    print: print ? shownPrint(print) : null,
  });

/** The key is kept aside until the member has compared its print with somebody who has it. */
const ask = (ticket, team, reason) =>
  hold(ticket, team, { locked: true, lockReason: reason, print: shownPrint(team.print) });

const savePin = async team =>
  post('aftryk-gem', { aftryk: await sealPin(team.device, team.print) }).catch(() => {});

async function olderTeam(team, envelope) {
  const before = team.holdNr - 1;
  const key = await aesKey(await hkdfBase(team.secret), 'forrige');
  return teamKeys(await openBytes(key, 1, olderAad(before, team.holdNr), decode(envelope)), before);
}

/** Takes a key this device knows or has made itself. The member is asked about any other. */
async function admit(ticket, team, isKnown, isMade) {
  if (team.holdNr < lastKey()) return ask(ticket, team, 'aeldre');
  if (isKnown) return finish(ticket, team);
  if (!isMade) return ask(ticket, team, 'bekraeft');
  await savePin(team);
  return finish(ticket, team);
}

async function open(prf, ticket) {
  let device = null;
  try {
    await engine();
    device = await openDevice(prf);
    const { hold_nr: last, mistet } = device.keys;
    const made = last === 0 || mistet ? await createTeam(device) : null;
    const { min: mine, hold_nr: nr, signatur, forrige } = device.keys;
    if (!mine?.hold || mine.hold_nr !== nr) return refuse(ticket, 'venter', device.print);
    const print = await printOf(decode(signatur.ed), decode(signatur.ml));
    if (!(await pinMatches(device, print))) return refuse(ticket, 'aftryk');
    const team = await teamFromWrap(device);
    if (!team) {
      await post('hold-retur', { hold_nr: nr }).catch(() => {});
      return refuse(ticket, 'falsk');
    }
    const { passkey, pinKey } = device;
    Object.assign(team, { print, device: { passkey, pinKey, print: device.print } });
    if (forrige) team.older = await olderTeam(team, forrige);
    const isMade = made !== null && sameBytes(made, print);
    return await admit(ticket, team, Boolean(mine.aftryk), isMade);
  } catch (error) {
    return refuse(ticket, error?.code === 'motor' ? 'motor' : 'fejl');
  } finally {
    wipe(prf, device?.bundle);
  }
}

function inTurn(run) {
  const done = queue.then(() => run(generation));
  queue = done.catch(() => false);
  return done;
}

export const settled = () => queue;

export function unlock(prf) {
  const copy = prf ? new Uint8Array(prf) : null;
  const ticket = generation;
  if (copy?.length >= 16) return inTurn(() => open(copy, ticket));
  if (!held && !asked) update({ locked: true, lockReason: 'uden-prf', print: null });
  return Promise.resolve(Boolean(held));
}

export function lock(reason = null) {
  generation += 1;
  letGo(held, asked);
  held = null;
  asked = null;
  update({ locked: true, lockReason: reason, print: null });
}

/** The answer to whether the print of a key this device has not seen before is the team's. */
export function confirmTeam(isSame) {
  return inTurn(async ticket => {
    const team = asked;
    if (!team) return false;
    if (isSame) {
      await savePin(team);
      return finish(ticket, team);
    }
    await post('hold-retur', { hold_nr: team.holdNr }).catch(() => {});
    return refuse(ticket, 'falsk');
  });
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
  const { draftKey } = [team, team.older].find(item => item?.holdNr === box[1]) ?? {};
  if (!ID.test(String(id)) || !draftKey) throw new Error('boks');
  const plain = await openBytes(draftKey, 2, `bmo-studio/v1/${label}|${id}|${box[1]}`, box);
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain));
}

/** The same bytes under the new key, so nothing that is written in a box can stop a change. */
export async function moveBox(label, id, envelope) {
  const team = need();
  const box = decode(envelope);
  if (!team.older || box[1] !== team.older.holdNr) throw new Error('boks');
  const aad = nr => `bmo-studio/v1/${label}|${id}|${nr}`;
  const plain = await openBytes(team.older.draftKey, 2, aad(box[1]), box);
  need(team);
  const head = [VERSION, team.holdNr];
  return encode(await sealBytes(team.draftKey, head, aad(team.holdNr), plain));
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
  if (!held) return null;
  return {
    nr: held.holdNr,
    ed: encode(held.publics.ed),
    ml: encode(held.publics.ml),
    aftryk: shownPrint(held.print),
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

/** The keys to the statistics, or the ones from before a change that is not through yet. */
export async function statsKeys({ older = false } = {}) {
  await queue;
  const team = need();
  const { secret, holdNr } = older ? team.older : team;
  const base = await hkdfBase(secret);
  const raw = await seed(base, 'statistik');
  try {
    const privateKey = await x25519Private(raw);
    const publicKey = await x25519Public(privateKey);
    const dayKey = await aesKey(base, 'statistik-dag');
    need(team);
    return { nr: holdNr, privateKey, publicKey, dayKey };
  } finally {
    wipe(raw);
  }
}

/** The only way the team's secret leaves this device: in a box that one other device can open. */
export async function wrapFor(passkey, recipient) {
  await queue;
  const team = need();
  const secret = team.secret.slice();
  try {
    const box = await wrap(secret, recipient, holdAad(team.holdNr, passkey));
    need(team);
    return { nr: team.holdNr, box: encode(box) };
  } finally {
    wipe(secret);
  }
}

async function newTeam(old) {
  const nr = old.holdNr + 1;
  const { passkey, print } = old.device;
  const { min: mine } = await get('noegler');
  const own = { x: decode(mine.x), k: decode(mine.k) };
  if (!sameBytes(await printOf(own.x, own.k), print)) throw new Error('aftryk');
  const team = await teamKeys(randomBytes(32), nr, true);
  const { ed, ml } = team.publics;
  Object.assign(team, { print: await printOf(ed, ml), device: old.device, older: old });
  const olderKey = await aesKey(await hkdfBase(team.secret), 'forrige');
  const message = `bmo-studio/v1/holdskifte|${nr}|${encode(ed)}|${encode(ml)}`;
  const body = {
    hold_nr: nr,
    hold: encode(await wrap(team.secret, own, holdAad(nr, passkey))),
    ed: encode(ed),
    ml: encode(ml),
    aftryk: await sealPin(old.device, team.print),
    forrige: encode(await sealBytes(olderKey, [VERSION], olderAad(nr - 1, nr), old.secret)),
    sig: encode(new Uint8Array(await subtle().sign('Ed25519', old.edKey, utf8(message)))),
  };
  return { team, body };
}

/** Afterwards only this device has the team's key, and the old one until its boxes are moved. */
export function changeTeamKey() {
  return inTurn(async ticket => {
    const old = need();
    const { team, body } = await newTeam(old);
    try {
      await post('hold-skift', body);
    } catch (error) {
      forget(team);
      // Without an answer the change may be made after all, and then only the server can tell.
      if (!(error?.status >= 400 && error.status < 500)) lock('fejl');
      throw error;
    }
    held = null;
    return finish(ticket, team);
  });
}

export const hasOlderKey = () => Boolean(held?.older);

export function dropOlderKey() {
  forget(held?.older);
  if (held) held.older = null;
}
