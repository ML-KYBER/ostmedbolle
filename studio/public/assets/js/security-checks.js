import { get } from './api-client.js';
import { LockedError, openDraft, pinnedKeys, sealDraft, signers } from './e2e-keys.js';
import { verifySnapshot } from './publish.js';
import { state, update } from './state.js';

export const ROWS = [
  ['forbindelse', 'Forbindelse', 'TLS 1.3 med X25519MLKEM768'],
  ['login', 'Login', 'Kun passkeys med Face ID, ingen adgangskoder'],
  ['data', 'Data på serveren', 'XChaCha20-Poly1305 på hvert indholdsfelt'],
  ['e2e', 'Ende til ende', 'WebAuthn PRF, AES-256-GCM, ML-KEM-1024 og X25519'],
  ['udgivelser', 'Udgivelser', 'Merkle-træ, Ed25519 og ML-DSA-87'],
  ['logbog', 'Logbog', 'Hashkæde med BLAKE2b'],
  ['backup', 'Backup', 'ML-KEM-1024 og X25519, XChaCha20-Poly1305'],
].map(([id, label, algo]) => ({ id, label, algo }));

const UNLOCKABLE = new Set(['laast', 'fejl']);
const NO_SNAPSHOT = {
  format: 'Browseren kan ikke læse den underskrevne fil',
  noegle: 'Filen er underskrevet med en anden holdnøgle end den, browseren kender',
  ed: 'Browseren kan ikke bekræfte Ed25519-underskriften',
  ml: 'Browseren kan ikke bekræfte ML-DSA-87-underskriften',
  rod: 'Browseren regner en anden rod ud end den underskrevne',
};

const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

function unlockable() {
  return state.passkey?.prf !== false && UNLOCKABLE.has(state.lockReason ?? 'laast');
}

async function deviceHalf(row, nr) {
  if (row.ok !== true) return row;
  if (state.locked) {
    return {
      ...row,
      ok: null,
      stat: 'Denne enhed er låst, så den kan ikke tjekkes endnu',
      unlock: unlockable(),
    };
  }
  try {
    const id = hex(crypto.getRandomValues(new Uint8Array(16)));
    const proof = { probe: hex(crypto.getRandomValues(new Uint8Array(8))) };
    const back = await openDraft(id, await sealDraft(id, proof));
    if (back?.probe !== proof.probe || (nr !== null && signers().key !== nr))
      throw new Error('nøgle');
  } catch (error) {
    if (error instanceof LockedError) {
      return {
        ...row,
        ok: null,
        stat: 'Denne enhed er låst, så den kan ikke tjekkes endnu',
        unlock: unlockable(),
      };
    }
    return { ...row, ok: false, stat: 'Holdnøglen virker ikke på denne enhed' };
  }
  const pinned = pinnedKeys();
  const print = pinned ? `. Holdets fingeraftryk: ${pinned.aftryk}` : '';
  return {
    ...row,
    stat: `${row.stat}, åbnet på denne enhed${print}`,
    aftryk: pinned?.aftryk ?? null,
  };
}

async function snapshotHalf(row, keys) {
  if (row.ok !== true) return { row, file: null };
  try {
    const { fil } = await get('udgivet');
    if (typeof fil !== 'string' || !keys?.signatur) throw new Error('fil');
    const result = await verifySnapshot(fil, pinnedKeys() ?? keys.signatur);
    if (!result.ok)
      return {
        row: { ...row, ok: false, stat: NO_SNAPSHOT[result.fejl] ?? NO_SNAPSHOT.format },
        file: null,
      };
    if (result.faldet.length > 0) {
      return {
        row: {
          ...row,
          ok: false,
          stat: 'Browseren finder steder, der ikke passer til deres fingeraftryk',
        },
        file: null,
      };
    }
    return { row: { ...row, stat: `${row.stat}, og igen i browseren` }, file: JSON.parse(fil) };
  } catch (error) {
    if (error?.code === 'motor') {
      return {
        row: { ...row, ok: null, stat: 'Denne browser kan ikke tjekke ML-DSA-87 endnu' },
        file: null,
      };
    }
    return {
      row: { ...row, ok: false, stat: 'Browseren kunne ikke hente filen til tjek' },
      file: null,
    };
  }
}

export async function loadChecks() {
  const reply = await get('sikkerhed');
  const keys = await get('noegler').catch(() => null);
  const served = new Map(reply.tjek.map(row => [row.id, row]));
  const rows = ROWS.map(spec => ({
    ...spec,
    ok: null,
    stat: 'Kunne ikke tjekkes',
    ...served.get(spec.id),
  }));
  const at = id => rows.findIndex(row => row.id === id);
  const [device, snapshot] = await Promise.all([
    deviceHalf(rows[at('e2e')], keys ? keys.hold_nr : null),
    snapshotHalf(rows[at('udgivelser')], keys),
  ]);
  rows[at('e2e')] = device;
  rows[at('udgivelser')] = snapshot.row;
  const ok = rows.filter(row => row.ok === true).length;
  update({ checks: { ok, total: rows.length } });
  return { rows, ok, total: rows.length, time: reply.tid, file: snapshot.file };
}
