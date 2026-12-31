import { ApiError, get, post } from '../core/api-client.js';
import { decode, encode } from '../core/base64url.js';
import { state, subscribe } from '../core/state.js';
import { openDays, openHours, sealDay, sealHour } from '../stats/stats-boxes.js';
import { loadStats, registerKey } from '../stats/stats-data.js';
import {
  changeTeamKey,
  dropOlderKey,
  hasOlderKey,
  openDraft,
  openNote,
  sealDraft,
  sealNote,
  signers,
  statsKeys,
} from './e2e-keys.js';
import { stepUp } from './step-up.js';

const ROUNDS = 5;
const BATCH = 200;
const BODY_MAX = 60000;
const ITEM_FRAME = 160;

let moving = null;

async function bothKeys() {
  return { keys: await statsKeys(), before: await statsKeys({ older: true }) };
}

const RESEAL = {
  kladde: async ({ id, boks }) => sealDraft(id, await openDraft(id, boks)),
  note: async ({ id, boks }) => sealNote(id, await openNote(id, boks)),
  fortryd: async ({ uid, boks }) => sealNote(uid, await openNote(uid, boks)),
  dag: async ({ id, boks }, { keys, before }) => {
    const { days } = await openDays(before, [{ dag: id, boks }]);
    return sealDay(keys, days.get(id).value);
  },
};

async function moved({ slags, id, boks }, box) {
  const digest = await crypto.subtle.digest('SHA-256', decode(boks));
  return { slags, id, foer: encode(new Uint8Array(digest)), boks: box };
}

async function save(items) {
  const { key, ed } = signers();
  const lines = items.map(item => [item.slags, item.id, item.foer, item.boks].join('.'));
  const sig = encode(await ed(`bmo-studio/v1/bokse|${key}|${lines.join(',')}`));
  await post('bokse-gem', { bokse: items, sig });
}

async function saveAll(items) {
  let batch = [];
  let size = 0;
  for (const item of items) {
    const cost = item.boks.length + ITEM_FRAME;
    if (batch.length === BATCH || (batch.length > 0 && size + cost > BODY_MAX)) {
      await save(batch);
      batch = [];
      size = 0;
    }
    batch.push(item);
    size += cost;
  }
  if (batch.length > 0) await save(batch);
}

/** The server gets the new key first, so that no hour closes under the old one meanwhile. */
async function moveHours({ keys, before }) {
  const hours = () => get('statistik', { dage: 1, timer: 'alle' });
  if (!(await hours()).noegle) return;
  await registerKey(keys);
  const { timer } = await hours();
  const boxes = new Map(timer.map(({ id, boks }) => [id, boks]));
  const { opened, spare } = await openHours(before, timer);
  // A copy would count twice once it has a box of its own, so it moves without its numbers.
  const all = [...opened, ...spare.map(hour => ({ ...hour, taeller: {} }))];
  const items = all.map(async ({ id, t, taeller }) =>
    moved({ slags: 'time', id, boks: boxes.get(id) }, await sealHour(keys.publicKey, t, taeller)),
  );
  await saveAll(await Promise.all(items));
}

async function resealed(boxes, stats) {
  const items = [];
  let lost = 0;
  for (const item of boxes) {
    try {
      items.push(await moved(item, await RESEAL[item.slags](item, stats)));
    } catch (error) {
      if (error?.code === 'laast') throw error;
      lost += 1;
    }
  }
  return { items, lost };
}

async function ended(lost) {
  const { key, ed } = signers();
  const sig = encode(await ed(`bmo-studio/v1/skift-slut|${key}|${lost}`));
  try {
    await post('skift-slut', { tabt: lost, sig });
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'rev') return false;
    throw error;
  }
}

async function move() {
  const stats = await bothKeys();
  await moveHours(stats);
  for (let round = 0; round < ROUNDS; round += 1) {
    const { bokse } = await get('bokse');
    const { items, lost } = await resealed(bokse, stats);
    await saveAll(items);
    if (items.length === 0 && (await ended(lost))) {
      dropOlderKey();
      return;
    }
  }
  throw new Error('rev');
}

/** Moves everything that lies under the old key to the new one, and lets the old one go. */
function moveBoxes() {
  moving ??= move().finally(() => {
    moving = null;
  });
  return moving;
}

/** False when Face ID was not confirmed. Throws `flytning` when only the moving is left to do. */
export async function rotateTeamKey() {
  if (!(await stepUp('skift'))) return false;
  await loadStats({ days: 0 }).catch(() => null);
  await changeTeamKey();
  try {
    await moveBoxes();
  } catch (error) {
    throw new Error('flytning', { cause: error });
  }
  return true;
}

/** A change that was interrupted goes on the next time this device is unlocked. */
export function watchRotation() {
  subscribe((current, patch) => {
    if ('locked' in patch && !state.locked && hasOlderKey()) moveBoxes().catch(() => {});
  });
}
