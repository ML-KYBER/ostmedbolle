import { ApiError, get, post } from '../core/api-client.js';
import { decode, encode } from '../core/base64url.js';
import { state, subscribe } from '../core/state.js';
import { moveDay, openHours, sealHour } from '../stats/stats-boxes.js';
import { loadStats, registerKey } from '../stats/stats-data.js';
import {
  changeTeamKey,
  dropOlderKey,
  hasOlderKey,
  moveBox,
  signers,
  statsKeys,
} from './e2e-keys.js';
import { stepUp } from './step-up.js';

const ROUNDS = 5;
const BATCH = 200;
const BODY_MAX = 60000;
const ITEM_FRAME = 160;
const BOX_MAX = 32768;

let moving = null;

async function bothKeys() {
  return { keys: await statsKeys(), before: await statsKeys({ older: true }) };
}

const RESEAL = {
  kladde: ({ id, boks }) => moveBox('kladde', id, boks),
  note: ({ id, boks }) => moveBox('note', id, boks),
  fortryd: ({ uid, boks }) => moveBox('note', uid, boks),
  dag: ({ id, boks }, { keys, before }) => moveDay(before, keys, { dag: id, boks }),
  time: ({ t, taeller }, { keys }) => sealHour(keys.publicKey, t, taeller),
};

async function moved({ slags, id, boks }, box) {
  if (decode(box).length > BOX_MAX) throw new Error('boks');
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

/** Every closed hour. The server gives them in loads, and two hours can share a time. */
async function closedHours() {
  const hours = new Map();
  let from = 0;
  let isMore = true;
  while (isMore) {
    const known = hours.size;
    const { timer, flere } = await get('statistik', { dage: 1, timer: 'alle', fra: from });
    for (const hour of timer) hours.set(hour.id, hour);
    from = timer.at(-1)?.t;
    isMore = flere && hours.size > known;
  }
  return hours;
}

/** A box that cannot be moved is counted, and never stands in the way of the others. */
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

/**
 * The server gets the new key first, so that no hour closes under the old one meanwhile.
 * Gives the number of hours that are lost, since neither key opens them.
 */
async function moveHours({ keys, before }) {
  if (!(await get('statistik', { dage: 1, timer: 'i-dag' })).noegle) return 0;
  await registerKey(keys);
  const hours = await closedHours();
  const { opened, spare } = await openHours(before, [...hours.values()]);
  // A copy would count twice once it has a box of its own, so it moves without its numbers.
  const old = [...opened, ...spare.map(hour => ({ ...hour, taeller: {} }))].map(hour => ({
    ...hour,
    slags: 'time',
    boks: hours.get(hour.id).boks,
  }));
  const { items, lost } = await resealed(old, { keys });
  await saveAll(items);
  for (const { id } of old) hours.delete(id);
  return lost + (await openHours(keys, [...hours.values()])).failed;
}

async function ended(lost, hours) {
  const { key, ed } = signers();
  const sig = encode(await ed(`bmo-studio/v1/skift-slut|${key}|${lost}|${hours}`));
  try {
    await post('skift-slut', { tabt: lost, timer: hours, sig });
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'rev') return false;
    throw error;
  }
}

async function move() {
  const stats = await bothKeys();
  const hours = await moveHours(stats);
  for (let round = 0; round < ROUNDS; round += 1) {
    const { bokse } = await get('bokse');
    const { items, lost } = await resealed(bokse, stats);
    await saveAll(items);
    if (items.length === 0 && (await ended(lost, hours))) {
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

/** A run from before the lock stops at its next box. Then this one takes over. */
async function goOn() {
  await moving?.catch(() => {});
  if (hasOlderKey()) await moveBoxes();
}

/** A change that was interrupted goes on the next time this device is unlocked. */
export function watchRotation() {
  subscribe((current, patch) => {
    if ('locked' in patch && !state.locked && hasOlderKey()) goOn().catch(() => {});
  });
}
