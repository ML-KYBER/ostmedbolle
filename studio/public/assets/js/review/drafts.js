import { ApiError, get, post } from '../core/api-client.js';
import { encode } from '../core/base64url.js';
import { state, subscribe } from '../core/state.js';
import { openDraft, sealDraft, signers } from '../keys/e2e-keys.js';
import { notify } from '../core/shell.js';
import { hex } from '../keys/bytes.js';
import { today } from './typed-values.js';

const memory = new Map();
const revisions = new Map();
const savedAt = new Map();
const full = new Set();
const unsaved = new Map();
const sent = new Map();
let queue = Promise.resolve();

const unix = () => Math.floor(Date.now() / 1000);

export function newDraftId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return hex(bytes);
}

export function emptyDraft(id = newDraftId()) {
  return {
    id,
    trin: 1,
    sted: null,
    karakterer: { bolle: null, smor: null, ost: null, kaffe: null, sodt: null },
    detaljer: { dato: today(), ostetype: '', pris: '', prisKit: '', link: '', note: '' },
    aendret: unix(),
  };
}

function complete(raw, id) {
  const base = emptyDraft(id);
  return {
    ...base,
    ...raw,
    id,
    karakterer: { ...base.karakterer, ...raw?.karakterer },
    detaljer: { ...base.detaljer, ...raw?.detaljer },
  };
}

const savedRows = async () => (await get('kladder')).kladder ?? [];

const contentOf = ({ sted, karakterer, detaljer }) => JSON.stringify([sted, karakterer, detaljer]);

/** Signed with the team's key, so a login alone can't write over what somebody has written. */
async function put(id, rev, boks) {
  const { key, ed } = signers();
  const sig = encode(await ed(`bmo-studio/v1/kladde|${key}|${id}|${rev}|${boks}`));
  return post('kladde-gem', { id, rev, boks, sig });
}

/** Another device saved the draft in the meantime. What it wrote becomes a draft of its own. */
async function keepOther(row, draft) {
  const other = complete(await openDraft(row.id, row.boks), row.id);
  if (contentOf(other) !== contentOf(draft)) {
    const id = newDraftId();
    await put(id, 0, await sealDraft(id, { ...other, id }));
    notify('En anden enhed har også ændret kladden. Den udgave ligger nu for sig selv på Hjem.');
  }
}

async function send(id, box) {
  if (!sent.has(id)) sent.set(id, new Set());
  sent.get(id).add(box);
  const reply = await put(id, revisions.get(id) ?? 0, box);
  revisions.set(id, reply.rev);
  sent.delete(id);
}

async function write(draft, box) {
  const { id } = draft;
  try {
    await send(id, box);
  } catch (error) {
    const isGone = error instanceof ApiError && error.code === 'mangler';
    if (!isGone && !(error instanceof ApiError && error.code === 'rev')) throw error;
    const row = (await savedRows()).find(item => item.id === id);
    // A save can arrive although its answer got lost. Then the newer text is this device's own.
    if (row && !sent.get(id).has(row.boks)) await keepOther(row, draft);
    revisions.set(id, row?.rev ?? 0);
    await send(id, box);
  }
}

async function persist(draft, change) {
  if (state.locked) {
    savedAt.delete(draft.id);
    return 'hukommelse';
  }
  try {
    const when = draft.aendret;
    const box = await sealDraft(draft.id, draft);
    await write(draft, box);
    savedAt.set(draft.id, when);
    full.delete(draft.id);
    if (unsaved.get(draft.id) === change) unsaved.delete(draft.id);
    return 'gemt';
  } catch (error) {
    savedAt.delete(draft.id);
    if (error instanceof ApiError && error.status === 409 && error.code === 'fuld') {
      full.add(draft.id);
      return 'fuld';
    }
    return 'hukommelse';
  }
}

export function saveDraft(draft) {
  draft.aendret = unix();
  memory.set(draft.id, draft);
  const change = Symbol('change');
  unsaved.set(draft.id, change);
  const job = queue.then(() => persist(draft, change));
  queue = job.catch(() => null);
  return job;
}

/** What was written while the device was locked is saved as soon as it is unlocked. */
subscribe((current, patch) => {
  if (!('locked' in patch) || state.locked) return;
  for (const id of unsaved.keys()) saveDraft(memory.get(id));
});

export const draftsSaved = () => queue;

export function draftFull(id) {
  return full.has(id);
}

export function draftStatus(id) {
  return savedAt.get(id) ?? null;
}

/** True for a saved draft that this device cannot read before it is unlocked. */
export async function isLockedAway(id) {
  if (!state.locked || memory.has(id)) return false;
  try {
    return (await savedRows()).some(row => row.id === id);
  } catch {
    return false;
  }
}

/** Whether the server has a text that this device has not seen and has nothing newer than. */
const isNews = ({ id, rev }) =>
  !memory.has(id) || (!unsaved.has(id) && rev > (revisions.get(id) ?? 0));

export async function loadDraft(id) {
  const own = memory.get(id) ?? null;
  if (state.locked || unsaved.has(id)) return own;
  try {
    const row = (await savedRows()).find(item => item.id === id);
    if (!row || !isNews(row)) return own;
    const draft = complete(await openDraft(id, row.boks), id);
    revisions.set(id, row.rev);
    memory.set(id, draft);
    savedAt.set(id, row.aendret);
    return draft;
  } catch {
    return own;
  }
}

export async function listDrafts() {
  const found = new Map(memory);
  if (!state.locked) {
    try {
      for (const row of (await savedRows()).filter(isNews)) {
        try {
          found.set(row.id, complete(await openDraft(row.id, row.boks), row.id));
        } catch {
          continue;
        }
      }
    } catch (error) {
      if (found.size === 0) throw error;
    }
  }
  return [...found.values()]
    .filter(draft => draft.sted !== null)
    .sort((a, b) => b.aendret - a.aendret)
    .map(({ id, trin, sted, aendret }) => ({ id, trin, sted, aendret }));
}

/** Deletes a draft for good. A save that is under way goes first, so it cannot bring the draft back. */
export async function deleteDraft(id) {
  await queue;
  await post('kladde-slet', { id });
  forgetDraft(id);
}

export function forgetDraft(id) {
  full.delete(id);
  memory.delete(id);
  revisions.delete(id);
  savedAt.delete(id);
  unsaved.delete(id);
  sent.delete(id);
}
