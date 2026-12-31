import { poll } from '../../support/studio/suite.mjs';
import {
  HOME,
  button,
  call,
  check,
  confirmFor,
  faceId,
  go,
  inPage,
  inSheet,
  readDraft,
  shared,
  shownPrint,
  waitState,
} from './common.mjs';
import { theyAreTheSame } from './comparing-prints.mjs';
import {
  NOTES,
  TEXT,
  everythingOpens,
  loadNumbers,
  nothingOpens,
  openedWith,
  storedInOrder,
} from './new-key.mjs';

export async function aMemberComesBack() {
  const { t, pA } = shared;
  t.cli('fjern', 'Test C');
  const { skift } = (await call(pA, 'noegler')).body;
  check('back: a device that never had the key asks for no change', skift === false);
  shared.pB = await t.joinAs('B', 'Test B');
  const { pB } = shared;
  await waitState(pB, now => now.reason === 'venter');
  await go(pA, '#hjem');
  await button(pA, 'Giv adgang').waitFor();
  await theyAreTheSame(await shownPrint(pB, HOME));
  await button(pB, 'Ja, de er ens').click();
  await waitState(pB, now => !now.locked);
  const text = await readDraft(pB, shared.draftA);
  check('back: the draft from before the change opens', text === TEXT.draft, text);
}

/** The phone loses its connection after the new key is in place, before anything is moved. */
export async function theConnectionIsLost() {
  const { pA, pB } = shared;
  await pA.route('**/api.php?h=bokse-gem', route => route.abort());
  await go(pA, '#sikkerhed');
  await pA.locator('[data-skaerm="sikkerhed"] button:has-text("Skift nøglen")').click();
  await inSheet(pA, 'Skift nøglen').click();
  await faceId(pA);
  const message = pA.locator('.ark .besked:not([hidden])', { hasText: 'flyttet over' });
  await message.waitFor({ timeout: 30000 });
  const { hold_nr: nr, forrige } = (await call(pA, 'noegler')).body;
  check('halfway: the new key is there, and so is the old one', nr === 3 && forrige !== null);
  const text = await readDraft(pA, shared.draftA);
  check('halfway: what is not moved can still be read', text === TEXT.draft, text);
  await inSheet(pA, 'Annuller').click();

  const code = await inPage(pB, ({ api }) => api.get('kladder').catch(error => error.code));
  check('halfway: the other phone is refused', code === 'laast', code);
  const other = await waitState(pB, now => now.reason === 'skiftet');
  check('halfway: it locks itself and says why', other.locked, JSON.stringify(other));

  await pA.locator('[data-skaerm="sikkerhed"] button:has-text("Skift nøglen")').click();
  await inSheet(pA, 'Skift nøglen').click();
  await faceId(pA);
  await pA.locator('.ark .besked', { hasText: 'ikke færdigt' }).waitFor({ timeout: 30000 });
  check('halfway: no third key before the second one is done', true);
  await pA.unroute('**/api.php?h=bokse-gem');
}

/** Twice the phone gets its keys anew just as this draft is being moved. */
const swapKeysUnder = (page, draft, prf) =>
  inPage(
    page,
    ({ keys }, [id, bytes]) => {
      const { subtle } = crypto;
      const decrypt = subtle.decrypt.bind(subtle);
      window.swaps = 0;
      subtle.decrypt = async (how, key, box) => {
        const plain = await decrypt(how, key, box);
        const label = new TextDecoder().decode(how.additionalData);
        if (window.swaps < 2 && label.includes(`/kladde|${id}|`)) {
          window.swaps += 1;
          await keys.unlock(Uint8Array.from(bytes));
        }
        return plain;
      };
    },
    [draft, prf],
  );

export async function itGoesOnByItself() {
  const { t, pA } = shared;
  await pA.reload();
  await waitState(pA, now => now.locked);
  await swapKeysUnder(pA, shared.draftA, t.prfOf('A'));
  await confirmFor(pA, 'laas-op');
  const done = await poll(async () => (await call(pA, 'noegler')).body.forrige === null, 20000);
  check('resumed: unlocking is enough to finish it', done);
  const swaps = await pA.evaluate(() => window.swaps);
  check('resumed: also when the keys are swapped under a box, twice', swaps === 2, swaps);
  const secret = t.secretOf('A', shared.passkeyA);
  const stored = storedInOrder();
  const opened = openedWith(secret, stored);
  const isWhole = everythingOpens(opened, NOTES.before);
  check('resumed: all of it opens with the third key', isWhole, opened);
  const withOld = openedWith(shared.secondSecret, stored);
  check('resumed: none of it opens with the second', nothingOpens(withOld), withOld);
  const numbers = await loadNumbers(pA);
  const isSame = JSON.stringify(numbers) === JSON.stringify(shared.numbers);
  check('resumed: the numbers are the same', isSame, numbers);
}
