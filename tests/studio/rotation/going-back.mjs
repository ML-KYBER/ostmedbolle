import path from 'node:path';
import {
  HOME,
  button,
  call,
  check,
  confirmFor,
  fromText,
  go,
  inPage,
  printOf,
  shared,
  shownPrint,
  waitState,
} from './common.mjs';
import { fits } from './layout.mjs';

const COPY = `require_once getenv('STUDIO_APP') . '/backup.php'; backup_copy($argv[1]);`;

/** What one can do with a copy of the database and a way to write in it. */
const PUT_BACK = `
db_run('ATTACH ? AS kopi', [$argv[1]]);
tx(static function (): void {
    db_run('DELETE FROM hold');
    db_run('INSERT INTO hold SELECT * FROM kopi.hold');
    db_run('UPDATE e2e SET (hold, hold_nr, aftryk) =
        (SELECT k.hold, k.hold_nr, k.aftryk FROM kopi.e2e k WHERE k.passkey = e2e.passkey)');
});`;

const copyOf = name => path.join(shared.t.studio.data, `${name}.sqlite`);
export const keepCopy = name => shared.t.php(COPY, copyOf(name));

async function unlockAnew(page) {
  await inPage(page, ({ keys }) => keys.lock());
  await confirmFor(page, 'laas-op');
}

/** The key before comes back with everything that belonged to it, and the phone still notices. */
export async function theServerGoesBack() {
  const { t, pA } = shared;
  keepCopy('nyeste');
  t.php(PUT_BACK, copyOf('foer'));
  const old = t.stored().hold.find(row => row.nr === 3);
  await go(pA, '#hjem');
  await unlockAnew(pA);
  const asking = await waitState(pA, now => now.reason === 'aeldre');
  check('going back: the phone locks and asks', asking.locked, JSON.stringify(asking));
  const shown = await shownPrint(pA, HOME);
  const print = printOf(fromText(old.ed), fromText(old.ml));
  check('going back: it shows the print of the key it got', shown === print, shown);
  const text = await pA.locator(`${HOME} .kort:has(.aftryk-felt) .sub`).textContent();
  check('going back: it says what has happened', text.includes('ældre nøgle'), text);
  await fits(pA, 'the question about an older key', `${HOME} .kort:has(.aftryk-felt)`);
  const { tjek } = (await call(pA, 'sikkerhed')).body;
  const row = tjek.find(({ id }) => id === 'e2e');
  check('going back: Sikkerhed is red', row.ok === false && row.stat.includes('version 4'), row);

  await button(pA, 'Nej, det er noget andet').click();
  const refused = await waitState(pA, now => now.reason === 'falsk');
  check('going back: "no" keeps it locked', refused.locked, JSON.stringify(refused));
  await unlockAnew(pA);
  await waitState(pA, now => now.reason === 'aeldre');
  await button(pA, 'Ja, de er ens').click();
  const taken = await waitState(pA, now => !now.locked);
  check('going back: "yes" takes it, for a backup one has put back', !taken.locked);

  t.php(PUT_BACK, copyOf('nyeste'));
  await unlockAnew(pA);
  const again = await waitState(pA, now => !now.locked);
  check('going back: the newest key opens without a question', !again.locked, again.reason);
}
