import { ApiError, get, post } from '../core/api-client.js';
import { decode, encode } from '../core/base64url.js';
import { pinnedKeys, settled, signers } from '../keys/e2e-keys.js';
import { LockedError, lockReason } from '../keys/lock-reasons.js';
import { leafHash, treeRoot } from '../keys/merkle.js';
import { dsaVerify } from '../keys/post-quantum.js';
import { fromHex, hex, utf8 } from '../keys/bytes.js';
import { confirmPublish } from './publish-sheet.js';
import { notify } from '../core/shell.js';
import { stepUp } from '../keys/step-up.js';
import { state, subscribe, update } from '../core/state.js';

const HEX = /^[0-9a-f]{64}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const ED_BYTES = 64;
const ML_BYTES = 4627;
const STEP_UP_MARGIN = 240;
const UNLOCK_WAIT = 10000;
const RETRIES = 2;

class PublishStopped extends Error {
  constructor(code, text) {
    super(text);
    this.name = 'PublishStopped';
    this.code = code;
  }
}

let running = null;
let queued = null;
let verified = null;

function stopped() {
  return new PublishStopped('afbrudt', 'Udgivelsen blev afbrudt.');
}

function wrongKey() {
  return new PublishStopped('noegle', 'Holdets nøgle passer ikke. Intet er udgivet.');
}

const isoTime = unix => new Date(unix * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
const bytesOf = value => (typeof value === 'string' ? decode(value) : new Uint8Array(value));

function messageOf(nr, tid, key, rootHex, logHex) {
  return ['bmo-studio/v1/udgivet', String(nr), tid, String(key), rootHex, logHex].join('\n');
}

function headerFits(file) {
  return (
    file?.v === 1 &&
    Number.isInteger(file.nr) &&
    file.nr >= 1 &&
    Number.isInteger(file.noegle) &&
    typeof file.tid === 'string' &&
    TIME.test(file.tid) &&
    HEX.test(file.rod) &&
    HEX.test(file.log)
  );
}

function leavesFit(file) {
  return (
    typeof file.sig?.ed25519 === 'string' &&
    typeof file.sig?.mldsa87 === 'string' &&
    Array.isArray(file.hash) &&
    Array.isArray(file.blade) &&
    file.hash.length === file.blade.length &&
    file.hash.every(item => typeof item === 'string' && HEX.test(item)) &&
    file.blade.every(item => typeof item === 'string')
  );
}

function shapeOf(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  return headerFits(file) && leavesFit(file) ? file : null;
}

async function edValid(publicKey, message, signature) {
  if (signature.length !== ED_BYTES) return false;
  try {
    const key = await crypto.subtle.importKey('raw', publicKey, 'Ed25519', false, ['verify']);
    return await crypto.subtle.verify('Ed25519', key, signature, utf8(message));
  } catch {
    return false;
  }
}

async function mlValid(publicKey, message, signature) {
  if (signature.length !== ML_BYTES) return false;
  try {
    return (await dsaVerify(publicKey, utf8(message), signature)) === true;
  } catch (error) {
    if (error?.code === 'motor') throw error;
    return false;
  }
}

function signatureOf(text) {
  try {
    return decode(text);
  } catch {
    return new Uint8Array(0);
  }
}

export async function verifySnapshot(text, keys) {
  const result = { ok: false, fejl: null, nr: null, tid: null, noegle: null, rod: null };
  Object.assign(result, { antal: 0, blade: [], faldet: [] });
  const file = typeof text === 'string' ? shapeOf(text) : null;
  if (!file) return { ...result, fejl: 'format' };
  Object.assign(result, { nr: file.nr, tid: file.tid, noegle: file.noegle, rod: file.rod });
  result.antal = file.blade.length;
  if (Number.isInteger(keys?.nr) && keys.nr !== file.noegle) return { ...result, fejl: 'noegle' };
  const pinned = pinnedKeys();
  const asText = value => (typeof value === 'string' ? value : encode(bytesOf(value ?? [])));
  if (pinned && (pinned.ed !== asText(keys?.ed) || pinned.ml !== asText(keys?.ml))) {
    return { ...result, fejl: 'noegle' };
  }
  const message = messageOf(file.nr, file.tid, file.noegle, file.rod, file.log);
  if (!(await edValid(bytesOf(keys.ed), message, signatureOf(file.sig.ed25519)))) {
    return { ...result, fejl: 'ed' };
  }
  if (!(await mlValid(bytesOf(keys.ml), message, signatureOf(file.sig.mldsa87)))) {
    return { ...result, fejl: 'ml' };
  }
  if (hex(await treeRoot(file.hash.map(fromHex))) !== file.rod) return { ...result, fejl: 'rod' };
  const own = await Promise.all(file.blade.map(leafHash));
  file.blade.forEach((leaf, index) => {
    if (hex(own[index]) === file.hash[index]) result.blade.push(leaf);
    else result.faldet.push(index);
  });
  return { ...result, ok: true };
}

function placesOf(leaves) {
  const places = new Map();
  for (const text of leaves) {
    try {
      const place = JSON.parse(text);
      if (typeof place?.slug === 'string') places.set(place.slug, { text, place });
    } catch {}
  }
  return places;
}

function describeChanges(before, after) {
  const old = placesOf(before);
  const fresh = placesOf(after);
  const changes = [];
  for (const [slug, { text, place }] of fresh) {
    const was = old.get(slug);
    if (!was) changes.push({ kind: 'ny', name: place.navn });
    else if (was.text !== text) {
      const added = (place.besog?.length ?? 0) > (was.place.besog?.length ?? 0);
      changes.push({ kind: added ? 'anmeldelse' : 'aendret', name: place.navn });
    }
  }
  for (const [slug, { place }] of old) {
    if (!fresh.has(slug)) changes.push({ kind: 'fjernet', name: place.navn });
  }
  return changes;
}

async function lastSnapshot(pinned, nextNr) {
  const { fil } = await get('udgivet');
  const fallback = problem => ({ problem, blade: verified?.blade ?? [], first: false });
  if (fil === null) return nextNr === 1 ? { blade: [], first: true } : fallback('mangler');
  const check = await verifySnapshot(fil, pinned);
  if (check.fejl === 'noegle' && check.noegle < pinned.nr) return fallback('skiftet');
  if (!check.ok) return fallback('fejl');
  if (check.nr + 1 < nextNr || (verified && check.nr < verified.nr)) return fallback('aeldre');
  verified = { nr: check.nr, blade: check.blade };
  return { blade: check.blade, first: false, problem: check.faldet.length > 0 ? 'fejl' : null };
}

function nextUnlock() {
  let stop = null;
  let timer = null;
  const done = new Promise(resolve => {
    const finish = () => {
      stop?.();
      clearTimeout(timer);
      resolve(!state.locked);
    };
    timer = setTimeout(finish, UNLOCK_WAIT);
    stop = subscribe((current, patch) => {
      if (patch && 'locked' in patch) finish();
    });
  });
  return { done, cancel: () => (stop?.(), clearTimeout(timer)) };
}

async function faceId() {
  const unlock = nextUnlock();
  if (!(await stepUp('udgiv'))) {
    unlock.cancel();
    throw stopped();
  }
  return unlock.done;
}

/** Every publish has a Face ID of its own, right before the signing. */
async function confirmed() {
  const me = await get('mig');
  if (!me.inde || (me.handling === 'udgiv' && me.trin <= STEP_UP_MARGIN)) return true;
  await faceId();
  return false;
}

async function signBoth(message) {
  for (let attempt = 0; ; attempt += 1) {
    const sign = signers();
    try {
      return { key: sign.key, ed: await sign.ed(message), ml: await sign.ml(message) };
    } catch (error) {
      if (!(error instanceof LockedError) || attempt > 0 || state.locked) throw error;
    }
  }
}

async function startCandidate() {
  try {
    return await post('udgiv-start');
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.code === 'laast') throw new LockedError('skiftet');
    if (error.code === 'kort') {
      throw new PublishStopped(
        'kort',
        'Ostmedbolle.dk kender ikke holdets nye nøgle endnu. Siden skal lægges op med den, før kortet kan udgives.',
      );
    }
    if (error.code === 'tom') {
      throw new PublishStopped('tom', 'Kortet skal have mindst ét sted. Intet er udgivet.');
    }
    throw error;
  }
}

async function askApproval(pinned, start) {
  const previous = await lastSnapshot(pinned, start.nr);
  const same =
    previous.blade.length === start.blade.length &&
    previous.blade.every((leaf, index) => leaf === start.blade[index]);
  if (!previous.first && !previous.problem && same) {
    if (!document.querySelector('#toast button')) notify('Intet nyt at udgive.');
    return { nr: verified.nr, uaendret: true };
  }
  const changes = describeChanges(previous.blade, start.blade);
  const count = start.blade.length;
  if (
    !(await confirmPublish({ changes, count, first: previous.first, problem: previous.problem }))
  ) {
    throw stopped();
  }
  return null;
}

async function attemptPublish(approved) {
  const key = signers().key;
  const pinned = pinnedKeys();
  if (!pinned || pinned.nr !== key) throw new LockedError('venter');
  const start = await startCandidate();
  if (start.noegle !== key || !Array.isArray(start.blade)) {
    throw wrongKey();
  }
  const rod = hex(await treeRoot(await Promise.all(start.blade.map(leafHash))));
  if (approved.rod !== rod || approved.nr !== start.nr) {
    const unchanged = await askApproval(pinned, start);
    if (unchanged) return unchanged;
    Object.assign(approved, { rod, nr: start.nr });
  }
  // A Face ID writes a line in the logbook, and the signature covers the logbook up to its end.
  if (!(await confirmed())) return attemptPublish(approved);
  const message = messageOf(start.nr, isoTime(start.tid), start.noegle, rod, start.log);
  const { key: signedWith, ed, ml } = await signBoth(message);
  if (signedWith !== start.noegle) {
    throw wrongKey();
  }
  const pinnedEd = await edValid(bytesOf(pinned.ed), message, ed);
  if (!pinnedEd || !(await mlValid(bytesOf(pinned.ml), message, ml))) {
    throw wrongKey();
  }
  const done = await post('udgiv-slut', { nr: start.nr, rod, ed: encode(ed), ml: encode(ml) });
  verified = { nr: start.nr, blade: start.blade };
  return done;
}

async function refreshPending() {
  try {
    update({ pending: (await get('hjem')).venter ?? 0 });
  } catch {}
}

function say(error) {
  if (error.code !== 'tom' && document.querySelector('#toast button')) return;
  if (error instanceof LockedError)
    notify(`Ændringerne venter på at blive udgivet. ${error.message}`);
  else if (error instanceof PublishStopped && error.code !== 'afbrudt') notify(error.message);
}

async function publishRun() {
  try {
    if (state.locked) await settled();
    if (state.locked) throw new LockedError(lockReason());
    const approved = {};
    for (let attempt = 0; ; attempt += 1) {
      try {
        const done = await attemptPublish(approved);
        update({ pending: 0 });
        return done;
      } catch (error) {
        const stale = error instanceof ApiError && error.status === 409 && error.code === 'rev';
        if (!stale || attempt >= RETRIES) throw error;
      }
    }
  } catch (error) {
    say(error);
    await refreshPending();
    throw error;
  }
}

export function publishNow() {
  if (!running) {
    running = publishRun().finally(() => {
      running = null;
    });
    return running;
  }
  queued ??= running
    .catch(() => null)
    .then(() => {
      queued = null;
      return publishNow();
    });
  return queued;
}
