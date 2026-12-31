import { makeTeam } from '../../support/studio/team.mjs';
import { call, check, confirmFor, faceId, fromText, go, inSheet, ref, shared } from './common.mjs';
import { newId } from './new-key.mjs';

const b64u = bytes => Buffer.from(bytes).toString('base64url');
const GRADES = { bolle: 4, smor: 4, ost: 4, kaffe: 4, sodt: 4 };
const HOURS = 2500;

/** More closed hours than the server gives in one load, with one page view in each. */
const MANY_HOURS = `
require_once getenv('STUDIO_APP') . '/stats.php';
$conn = stats_db(true);
$pk = stats_key($conn);
$add = $conn->prepare('INSERT INTO time (t, boks) VALUES (?, ?)');
$conn->exec('BEGIN');
for ($i = 0; $i < (int) $argv[1]; $i++) {
    $t = stats_hour(now()) - (100 + $i) * 3600;
    $add->bindValue(1, $t, PDO::PARAM_INT);
    $add->bindValue(2, stats_seal($pk, $t, ['side' => ['forside' => 1]]), PDO::PARAM_LOB);
    $add->execute();
}
$conn->exec('COMMIT');`;

/** What somebody who is about to leave can put in the way, with the key in hand. */
async function boxesInTheWay(secret, nr) {
  const { pA, visit } = shared;
  const { draftKey } = ref.teamKeys(secret);
  const uid = newId();
  const note = b64u(ref.sealValue('note', draftKey, uid, nr, ''));
  await confirmFor(pA, 'ret');
  const besoeg = { uid, dato: '2026-11-02', ...GRADES, note };
  const empty = await call(pA, 'besoeg-gem', { sted: visit.sted, besoeg });

  const id = newId();
  const boks = b64u(Buffer.concat([Buffer.of(1, nr), Buffer.alloc(60, 7)]));
  const sig = makeTeam(secret).ed(`bmo-studio/v1/kladde|${nr}|${id}|0|${boks}`);
  const broken = await call(pA, 'kladde-gem', { id, rev: 0, boks, sig });
  check('in the way: the server takes them', empty.status === 200 && broken.status === 200);
  return { uid, id };
}

const opens = (secret, { t, boks }) => {
  try {
    return ref.openHour(secret, t, fromText(boks)).taeller.side.forside > 0;
  } catch {
    return false;
  }
};

export async function nothingStopsAChange() {
  const { t, pA } = shared;
  const before = t.secretOf('A', shared.passkeyA);
  const { uid, id } = await boxesInTheWay(before, 3);
  t.php(MANY_HOURS, String(HOURS));
  const count = t.stored().timer.length;
  // The hours stay as they are, as when the statistics cannot be saved first.
  await pA.route('**/api.php?h=statistik-gem', route => route.abort());
  await go(pA, '#sikkerhed');
  await pA.locator('[data-skaerm="sikkerhed"] button:has-text("Skift nøglen")').click();
  await inSheet(pA, 'Skift nøglen').click();
  await faceId(pA);
  await inSheet(pA, 'Færdig').waitFor({ timeout: 90000 });
  await inSheet(pA, 'Færdig').click();
  await pA.unroute('**/api.php?h=statistik-gem');

  const { hold_nr: nr, forrige } = (await call(pA, 'noegler')).body;
  check('in the way: the change is made to its end', nr === 4 && forrige === null, nr);
  const stored = t.stored();
  const secret = t.secretOf('A', shared.passkeyA);
  const { draftKey } = ref.teamKeys(secret);
  const { note } = stored.besoeg.find(row => row.uid === uid);
  check(
    'in the way: an empty note has moved',
    ref.openValue('note', draftKey, uid, fromText(note)) === '',
  );
  const left = fromText(stored.kladde.find(row => row.id === id).boks);
  check('in the way: a box nobody can open stays as it was', left[1] === 3, left[1]);
  const moved = stored.timer.filter(hour => opens(secret, hour)).length;
  check('in the way: every one of the hours has moved', count > HOURS && moved === count, moved);
  const { linjer } = (await call(pA, 'logbog', null, '&antal=20')).body;
  const line = linjer.find(({ tekst }) => tekst.omlagt === true && tekst.hold === 4);
  check('in the way: the log says that one was lost', line?.tekst.tabt === 1, line);
}
