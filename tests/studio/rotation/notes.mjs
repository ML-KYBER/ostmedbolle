import { check, inPage, shared } from './common.mjs';
import { isStored, theNote, theVisit } from './idle.mjs';

const SAVE = '**/api.php?h=besoeg-gem';
const FIRST = 'Først skrev jeg det her';
const REST = `${FIRST}, og så skrev jeg videre`;
const THEIRS = 'Den anden enheds udgave';
const MINE = 'Min egen udgave';

/** The answer takes its time, and the member writes on in the meantime. */
export async function aNoteWrittenDuringASave() {
  const { pA } = shared;
  let answer;
  const isAnswered = new Promise(resolve => (answer = resolve));
  await pA.route(
    SAVE,
    async route => {
      await isAnswered;
      await route.continue();
    },
    { times: 1 },
  );
  const isSent = pA.waitForRequest(SAVE);
  await theNote().fill(FIRST);
  await theNote().blur();
  await isSent;
  await theNote().fill(REST);
  await theNote().blur();
  answer();
  check('a slow save: what was written meanwhile is saved as well', await isStored(REST));
}

/** The note is saved on another device, and this one does not know it yet. */
export async function aNoteChangedElsewhere() {
  const { t, pA } = shared;
  const { id, uid, rev } = t.stored().besoeg.find(row => row.note !== null);
  const visit = { sted: shared.visit.sted, besoeg: { id, rev } };
  await inPage(
    pA,
    async ({ keys, api }, [body, noteId, text]) => {
      body.besoeg.note = await keys.sealNote(noteId, text);
      await api.post('besoeg-gem', body);
    },
    [visit, uid, THEIRS],
  );
  await theNote().fill(MINE);
  await theNote().blur();
  const message = theVisit().getByText('Noten er ændret et andet sted imens.');
  await pA.locator('.toast, #toast', { hasText: 'ændret af en anden' }).first().waitFor();
  if ((await theNote().count()) === 0) await theVisit().locator('button.rad').click();
  await message.waitFor();
  const kept = await theNote().inputValue();
  check('changed elsewhere: what was written here is still in the field', kept === MINE, kept);

  let saves = 0;
  pA.on('request', request => (saves += request.url().endsWith('h=besoeg-gem') ? 1 : 0));
  await theNote().focus();
  await theNote().blur();
  await pA.waitForTimeout(500);
  const isTheirs = await isStored(THEIRS);
  check('changed elsewhere: leaving the field saves nothing over it', saves === 0 && isTheirs);
  await theVisit().getByRole('button', { name: 'Gem noten' }).click();
  check('changed elsewhere: the button does', await isStored(MINE));
  await message.waitFor({ state: 'hidden' });
}
