import { ApiError, get, post } from '../core/api-client.js';
import { state } from '../core/state.js';
import { openDraft, sealDraft } from '../keys/e2e-keys.js';
import { hex } from '../keys/bytes.js';
import { today } from './typed-values.js';

const memory = new Map();
const revisions = new Map();
const savedAt = new Map();
const full = new Set();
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

async function learnRevision(id) {
  revisions.set(id, (await savedRows()).find(row => row.id === id)?.rev ?? 0);
}

async function write(id, box) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const reply = await post('kladde-gem', { id, rev: revisions.get(id) ?? 0, boks: box });
      revisions.set(id, reply.rev);
      return;
    } catch (error) {
      if (
        attempt > 0 ||
        !(error instanceof ApiError) ||
        error.status !== 409 ||
        error.code === 'fuld'
      )
        throw error;
      await learnRevision(id);
    }
  }
}

async function persist(draft) {
  if (state.locked) return 'hukommelse';
  try {
    const when = draft.aendret;
    await write(draft.id, await sealDraft(draft.id, draft));
    savedAt.set(draft.id, when);
    full.delete(draft.id);
    return 'gemt';
  } catch (error) {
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
  const job = queue.then(() => persist(draft));
  queue = job.catch(() => null);
  return job;
}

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

export async function loadDraft(id) {
  if (memory.has(id)) return memory.get(id);
  if (state.locked) return null;
  try {
    const row = (await savedRows()).find(item => item.id === id);
    if (!row) return null;
    revisions.set(id, row.rev);
    const draft = complete(await openDraft(id, row.boks), id);
    memory.set(id, draft);
    savedAt.set(id, row.aendret);
    return draft;
  } catch {
    return null;
  }
}

export async function listDrafts() {
  const found = new Map(memory);
  if (!state.locked) {
    try {
      for (const row of await savedRows()) {
        revisions.set(row.id, row.rev);
        if (found.has(row.id)) continue;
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
}
