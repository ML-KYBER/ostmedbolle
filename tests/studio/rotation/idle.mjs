import { setClock } from '../../support/studio/server.mjs';
import { poll } from '../../support/studio/suite.mjs';
import { check, confirmFor, faceId, go, inPage, shared, waitState } from './common.mjs';
import { openedWith, storedInOrder } from './new-key.mjs';

const ALMOST = '04:50';
const FIVE_MINUTES = '05:01';
const NOTE = 'En note, som ingen gik fra';

/** Lets time pass for the page, and for the server too. */
async function wait(time) {
  const { t, pA } = shared;
  const [minutes, seconds] = time.split(':').map(Number);
  t.offset += minutes * 60 + seconds;
  setClock(t.studio.data, t.offset);
  await pA.clock.fastForward(time);
}

export async function aTouchKeepsItOpen() {
  const { pA } = shared;
  await pA.clock.install();
  await pA.reload();
  await waitState(pA, now => now.locked);
  await confirmFor(pA, 'laas-op');
  await waitState(pA, now => !now.locked);
  await wait(ALMOST);
  await pA.keyboard.press('Shift');
  await wait(ALMOST);
  const state = await waitState(pA, now => !now.locked);
  check('idle: a touch within five minutes keeps Studio open', !state.locked, state.reason);
}

export async function aNoteThatNobodyLeft() {
  const { t, pA } = shared;
  await go(pA, `#sted/${shared.visit.sted}`);
  const page = pA.locator('[data-skaerm="sted"]');
  const visit = page.locator('.besog-liste > li', { hasText: '1. november' });
  await visit.locator('button.rad').click();
  const area = visit.getByLabel('Privat note', { exact: true });
  await area.fill(NOTE);
  await wait(FIVE_MINUTES);
  const idle = await waitState(pA, now => now.locked);
  check('idle: after five minutes the keys are gone', idle.reason === 'stille', idle.reason);
  await faceId(pA);
  const isSaved = await poll(() =>
    openedWith(t.secretOf('A', shared.passkeyA), storedInOrder()).notes.includes(NOTE),
  );
  check('idle: the note in the open field is saved all the same', isSaved);
}

export async function aDraftOnTheScreen() {
  const { pA } = shared;
  await go(pA, '#ny');
  await pA.getByRole('button', { name: 'Nyt sted' }).click();
  await pA.fill('#f-navn', 'Hvile');
  await wait(FIVE_MINUTES);
  const idle = await waitState(pA, now => now.locked);
  check('idle: a review on the screen is no reason to stay open', idle.reason === 'stille');
  check('idle: what is written stays', (await pA.inputValue('#f-navn')) === 'Hvile');
  await pA.fill('#f-navn', 'Hvile Bageri');
  await pA.clock.fastForward('00:02');
  const status = pA.locator('.kladde .gemt');
  const waits = await status.textContent();
  check('idle: Studio says that it is not saved yet', waits.includes('når telefonen'), waits);
  await pA.locator('.kladde button:has-text("Lås op")').click();
  await faceId(pA);
  await status.filter({ hasText: 'Krypteret kladde, gemt' }).waitFor();
  const id = await pA.evaluate(() => location.hash.split('/')[1]);
  const name = await inPage(
    pA,
    async ({ keys, api }, which) => {
      const { kladder } = await api.get('kladder');
      const { boks } = kladder.find(row => row.id === which);
      return (await keys.openDraft(which, boks)).sted.ny.navn;
    },
    id,
  );
  check('idle: and saves it when it is unlocked', name === 'Hvile Bageri', name);
}

/** The private note of a review leaves the screen with the keys, and comes back with them. */
export async function aPrivateNoteOnTheScreen() {
  const { pA } = shared;
  await go(pA, (await pA.evaluate(() => location.hash)).replace(/1$/, '3'));
  const area = pA.locator('[data-skaerm="ny-detaljer"] textarea');
  await area.fill(NOTE);
  await wait(FIVE_MINUTES);
  await waitState(pA, now => now.locked);
  check('idle: the private note is off the screen', (await area.count()) === 0);
  await pA.locator('.kladde button:has-text("Lås op")').click();
  await faceId(pA);
  await area.waitFor();
  check('idle: and is back when it is unlocked', (await area.inputValue()) === NOTE);
}
