import { HOME, check, finish, open, screenIs, shared, step, stubbing } from './common.mjs';

export async function publishingNow() {
  await step(
    `${shared.label}: Udgiv nu handles locked, stopped, failed, unchanged and done`,
    async () => {
      const stub = `
import { LockedError } from '../keys/lock-reasons.js';
export async function publishNow() {
  window.calls = (window.calls || 0) + 1;
  const mode = window.mode;
  if (mode === 'locked') throw new LockedError('venter');
  if (mode === 'stopped') {
    const stopped = new Error('Udgivelsen blev afbrudt.');
    stopped.name = 'PublishStopped';
    throw stopped;
  }
  if (mode === 'net') throw new Error('net');
  if (mode === 'same') return { nr: 7, uaendret: true };
  return { nr: 8 };
}
`;
      const mine = { ...shared.table, hjem: { ...HOME } };
      const handle = await open(shared.browser, shared.server, {
        viewport: shared.viewport,
        table: mine,
        setup: stubbing({ '**/assets/js/publish/publish.js': stub }),
      });
      const { page } = handle;
      await screenIs(page, 'hjem');
      await page.waitForSelector('[data-skaerm="hjem"] .tal');
      await page.evaluate(() => {
        document.querySelector('[data-skaerm="hjem"]').dataset.mark = 'kept';
      });
      const press = async mode => {
        await page.evaluate(next => {
          window.mode = next;
          document.getElementById('toast').replaceChildren();
        }, mode);
        await page.click('[data-skaerm="hjem"] button:has-text("Udgiv nu")');
        await page.waitForTimeout(400);
        return page.evaluate(() => ({
          toast: document.getElementById('toast').textContent.trim(),
          note: [...document.querySelectorAll('[data-skaerm="hjem"] .kort p[role="status"]')]
            .filter(node => !node.hidden)
            .map(node => node.textContent),
          calls: window.calls,
          enabled: !document.querySelector('[data-skaerm="hjem"] .kort > button.btn:not([hidden])')
            ?.disabled,
          card: [...document.querySelectorAll('[data-skaerm="hjem"] .kort')].some(node =>
            node.textContent.includes('Ændringer venter'),
          ),
          text: document.querySelector('[data-skaerm="hjem"]').textContent,
        }));
      };
      const locked = await press('locked');
      check(
        `${shared.label}: Udgiv nu, locked: the error's own message sits in the card, no toast`,
        locked.note.length === 1 &&
          locked.note[0].includes('venter på adgang') &&
          locked.toast === '',
        JSON.stringify([locked.note, locked.toast]),
      );
      const stopped = await press('stopped');
      check(
        `${shared.label}: Udgiv nu, stopped: no extra toast or note, button free again`,
        stopped.toast === '' && stopped.note.length === 0 && stopped.enabled,
        JSON.stringify([stopped.toast, stopped.note, stopped.enabled]),
      );
      const failed = await press('net');
      check(
        `${shared.label}: Udgiv nu, other failure: the general text`,
        failed.toast.includes('Det lykkedes ikke at udgive') && failed.enabled,
        failed.toast,
      );
      mine.hjem = { ...HOME, venter: 0 };
      const same = await press('same');
      check(
        `${shared.label}: Udgiv nu, nothing new: no toast from Hjem, the card follows venter`,
        same.toast === '' && !same.card && same.text.includes('Alt er udgivet'),
        JSON.stringify([same.toast, same.card]),
      );
      mine.hjem = { ...HOME };
      await handle.idle();
      await page.reload();
      await screenIs(page, 'hjem');
      await page.waitForSelector('[data-skaerm="hjem"] button:has-text("Udgiv nu")');
      mine.hjem = { ...HOME, venter: 0 };
      const done = await press('done');
      check(
        `${shared.label}: Udgiv nu, done: one toast "Udgivet", the card follows venter`,
        done.toast === 'Udgivet' && !done.card && done.calls === 1,
        JSON.stringify([done.toast, done.card, done.calls]),
      );
      await finish(`${shared.label} Udgiv nu`, handle);
    },
  );
}
