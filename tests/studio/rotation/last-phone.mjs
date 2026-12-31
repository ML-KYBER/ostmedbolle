import { call, check, confirmFor, inPage, shared, waitState } from './common.mjs';
import { newId, saveDraft } from './new-key.mjs';

/** The only phone with the key is gone for good, and the others go on without it. */
export async function theLastPhoneIsGone() {
  const { t, pB } = shared;
  const asked = t.cli('fjern', 'Test A');
  check('last phone: it is not removed by accident', asked.includes('--alligevel'), asked);
  const waiting = await waitState(pB, now => now.locked);
  check('last phone: the other one waits', waiting.locked, JSON.stringify(waiting));
  const said = t.cli('fjern', 'Test A', '--alligevel');
  check('last phone: it is when one insists', said.includes('er fjernet'), said);

  await confirmFor(pB, 'laas-op');
  const opened = await waitState(pB, now => !now.locked);
  check('last phone: the next one makes a new key', !opened.locked, JSON.stringify(opened));
  const { hold_nr: nr, mistet } = (await call(pB, 'noegler')).body;
  check('last phone: with a number of its own', nr === 5 && mistet === false, nr);
  const id = newId();
  await saveDraft(pB, id, 'Efter den sidste');
  const names = await inPage(
    pB,
    async ({ keys, api }, which) => {
      const { kladder } = await api.get('kladder');
      const read = row =>
        keys.openDraft(row.id, row.boks).then(
          ({ navn }) => navn,
          () => null,
        );
      return Promise.all(which.map(one => read(kladder.find(row => row.id === one))));
    },
    [id, shared.draftA],
  );
  check('last phone: new drafts can be read', names[0] === 'Efter den sidste', names);
  check('last phone: the old ones are kept, but closed', names[1] === null, names);
}
