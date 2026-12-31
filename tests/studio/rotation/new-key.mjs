import { randomBytes } from 'node:crypto';
import {
  call,
  check,
  confirmFor,
  faceId,
  fromText,
  go,
  inPage,
  inSheet,
  ref,
  shared,
  shownPrint,
} from './common.mjs';
import { fits } from './layout.mjs';

export const TEXT = { draft: 'Kladde fra Test A', other: 'Kladde fra Test B' };
export const NOTES = { before: 'Noten, før den blev rettet', after: 'Noten, som den er nu' };

export const newId = () => randomBytes(16).toString('hex');

/** Counted page views in hours that have closed: two today, and three on earlier days. */
const COUNTED = `
require_once getenv('STUDIO_APP') . '/stats.php';
$conn = stats_db(true);
$add = $conn->prepare('INSERT INTO taeller (t, felt, vaerdi, n) VALUES (?, ?, ?, ?)');
foreach (['9:00', '10:00', '14:00 -1 day', '10:00 -3 days', '21:00 -3 days'] as $i => $at) {
    $t = strtotime($at, now());
    foreach ([['side', 'forside', $i + 2], ['besoeg', '', $i + 1]] as [$field, $value, $n]) {
        $add->execute([$t, $field, $value, $n]);
    }
}`;

export const saveDraft = (page, id, navn) =>
  inPage(
    page,
    async ({ keys, api }, draft) => {
      const boks = await keys.sealDraft(draft.id, draft);
      const { key, ed } = keys.signers();
      const signed = await ed(`bmo-studio/v1/kladde|${key}|${draft.id}|0|${boks}`);
      const sig = signed.toBase64({ alphabet: 'base64url', omitPadding: true });
      return api.post('kladde-gem', { id: draft.id, rev: 0, boks, sig });
    },
    { id, navn },
  );

export const loadNumbers = page =>
  inPage(page, async ({ stats }) => {
    const { ready, failed, days } = await stats.loadStats({ days: 0 });
    return { ready, failed, days: [...(days ?? [])] };
  });

/** One visit whose note is written, and then corrected, so the old one is kept for "undo". */
export async function saveNoteTwice(page, uid) {
  await confirmFor(page, 'ret');
  const place = (await call(page, 'steder')).body.steder[0];
  const grades = { bolle: 4, smor: 4, ost: 4, kaffe: 4, sodt: 4 };
  const seal = text => inPage(page, ({ keys }, [id, note]) => keys.sealNote(id, note), [uid, text]);
  const first = { uid, dato: '2026-11-01', ...grades, note: await seal(NOTES.before) };
  const { besoeg } = (await call(page, 'besoeg-gem', { sted: place.id, besoeg: first })).body;
  const next = { id: besoeg.id, rev: besoeg.rev, note: await seal(NOTES.after) };
  const saved = await call(page, 'besoeg-gem', { sted: place.id, besoeg: next });
  return { sted: place.id, change: saved.body.aendring };
}

/** Everything sealed with the team's secret, and what one secret makes of it. */
export function openedWith(secret, stored) {
  const { draftKey } = ref.teamKeys(secret);
  const attempt = open => {
    try {
      return open();
    } catch {
      return null;
    }
  };
  const uidOf = new Map(stored.besoeg.map(visit => [visit.id, visit.uid]));
  return {
    drafts: stored.kladde.map(row =>
      attempt(() => ref.openValue('kladde', draftKey, row.id, fromText(row.boks)).navn),
    ),
    notes: stored.besoeg
      .filter(row => row.note !== null)
      .map(row => attempt(() => ref.openValue('note', draftKey, row.uid, fromText(row.note)))),
    undo: stored.aendring
      .filter(row => row.foer?.note)
      .map(row =>
        attempt(() =>
          ref.openValue('note', draftKey, uidOf.get(row.raekke), fromText(row.foer.note)),
        ),
      ),
    days: stored.dage.map(row =>
      attempt(() => ref.openDay(secret, row.dag, fromText(row.boks)).taeller.side.forside),
    ),
    hours: stored.timer.map(row =>
      attempt(() => ref.openHour(secret, row.t, fromText(row.boks)).taeller.side.forside),
    ),
  };
}

export const everythingOpens = (opened, note = NOTES.after) =>
  JSON.stringify(opened) ===
  JSON.stringify({
    drafts: [TEXT.draft, TEXT.other],
    notes: [note],
    undo: [NOTES.before],
    days: [11, 4],
    hours: [2, 3],
  });

export const nothingOpens = opened =>
  Object.values(opened).every(list => list.every(x => x === null));

/** What is stored, with the draft of A before the one of B. */
export function storedInOrder() {
  const stored = shared.t.stored();
  const own = row => (row.id === shared.draftA ? 0 : 1);
  return { ...stored, kladde: [...stored.kladde].sort((a, b) => own(a) - own(b)) };
}

export async function dataUnderTheFirstKey() {
  const { t, pA, pB } = shared;
  shared.draftA = newId();
  shared.draftB = newId();
  shared.note = newId();
  t.php(COUNTED);
  await saveDraft(pA, shared.draftA, TEXT.draft);
  await saveDraft(pB, shared.draftB, TEXT.other);
  shared.visit = await saveNoteTwice(pA, shared.note);
  shared.numbers = await loadNumbers(pA);
  const { ready, failed, days } = shared.numbers;
  check('before: the numbers are there', ready && failed === 0 && days.length >= 3);
  shared.firstSecret = t.secretOf('A', shared.passkeyA);
  const opened = openedWith(shared.firstSecret, storedInOrder());
  check('before: all of it opens with the first key', everythingOpens(opened), opened);
}

export async function aMemberIsRemoved() {
  const { t, pA } = shared;
  const said = t.cli('fjern', 'Test B');
  check('removed: the server says the key has to be changed', said.includes('skal skiftes'), said);
  check('removed: Studio knows it', (await call(pA, 'noegler')).body.skift === true);
  await go(pA, '#sikkerhed');
  const row = pA.locator('[data-skaerm="sikkerhed"] li.tjek', { hasText: 'er fjernet' });
  await row.waitFor();
  const mark = await row.locator('.ok').getAttribute('aria-label');
  check('removed: a red row on Sikkerhed', mark === 'Rød', mark);
  await fits(pA, 'the row on Sikkerhed', '[data-skaerm="sikkerhed"] li.tjek:has(.aftryk-felt)');
  await go(pA, '#hjem');
  await pA.waitForSelector('[data-skaerm="hjem"] .kort.advarsel button');
  check('removed: a card on Hjem', true);
}

export async function theKeyIsChanged() {
  const { t, pA } = shared;
  await pA.click('[data-skaerm="hjem"] .kort.advarsel button');
  await pA.waitForSelector('#skift-titel');
  await fits(pA, 'the sheet for a new key', '.ark');
  await inSheet(pA, 'Skift nøglen').click();
  await pA.waitForSelector('.trin-ark');
  await fits(pA, 'the sheet for Face ID', '.trin-ark');
  const asked = await faceId(pA);
  check('change: Face ID says what it is for', asked.includes('holdets nøgle'), asked);
  await inSheet(pA, 'Færdig').waitFor({ timeout: 30000 });
  const print = await shownPrint(pA, '.ark');
  await fits(pA, 'the sheet with the new print', '.ark');
  await inSheet(pA, 'Færdig').click();
  await pA.waitForSelector('#skift-titel', { state: 'detached' });
  check('change: the team has a new print', print !== shared.teamPrint, print);
  shared.teamPrint = print;
  const { hold_nr: nr, skift, forrige } = (await call(pA, 'noegler')).body;
  check('change: it is key number 2', nr === 2, nr);
  check('change: nothing more to do', skift === false && forrige === null);

  const stored = storedInOrder();
  const secret = t.secretOf('A', shared.passkeyA);
  const opened = openedWith(secret, stored);
  check('change: all of it opens with the new key', everythingOpens(opened), opened);
  const withOld = openedWith(shared.firstSecret, stored);
  check('change: none of it opens with the old one', nothingOpens(withOld), withOld);
  const old = stored.hold.find(row => row.nr === 2).forrige;
  check('change: the server has let go of the old key', old === null);
  const holders = stored.e2e.filter(row => row.hold !== null).map(row => row.passkey);
  check('change: only this phone has the new key', holders.join() === shared.passkeyA, holders);
  const pk = ref.statsPublic(secret).toString('base64url');
  check('change: new hours are sealed to the new key', stored.statistik === pk);
  shared.secondSecret = secret;
}

export async function nothingIsLost() {
  const { pA } = shared;
  const numbers = await loadNumbers(pA);
  check(
    'after: the numbers are the same',
    JSON.stringify(numbers) === JSON.stringify(shared.numbers),
    numbers,
  );
  await confirmFor(pA, 'ret');
  await call(pA, 'fortryd', { aendring: shared.visit.change });
  const { besog } = (await call(pA, 'sted', null, `&id=${shared.visit.sted}`)).body.sted;
  const visit = besog.find(item => item.uid === shared.note);
  const text = await inPage(pA, ({ keys }, { uid, note }) => keys.openNote(uid, note), visit);
  check('after: "undo" brings the first note back, readable', text === NOTES.before, text);
  const { linjer } = (await call(pA, 'logbog', null, '&antal=20')).body;
  const lines = linjer.filter(line => line.art === 'noegle' && line.tekst.hold === 2);
  check(
    'after: the log has the change and its end, with nothing lost',
    lines.length === 2 && lines.some(line => line.tekst.omlagt === true && line.tekst.tabt === 0),
    lines,
  );
}
