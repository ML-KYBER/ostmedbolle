import { callAsMember } from '../../support/studio-client.mjs';
import { poll } from '../../support/studio-suite.mjs';
import {
  byLabel,
  check,
  edit,
  editor,
  list,
  open,
  place,
  ready,
  step,
  toast,
  undo,
} from './common.mjs';

export async function fieldsSuite(engine, server, page, id) {
  const bad = (label, value) =>
    step(`${engine}: ${label} ${value} is refused`, async () => {
      const before = await place(server, id);
      const field = byLabel(page, label);
      await field.fill(value);
      await field.blur();
      check(
        `${label} ${value}: marked invalid`,
        (await field.getAttribute('aria-invalid')) === 'true',
      );
      check(
        `${label} ${value}: a message shows`,
        (await field.locator('xpath=following-sibling::small').innerText()).length > 5,
      );
      const after = await place(server, id);
      check(`${label} ${value}: the server value is unchanged`, after.rev === before.rev);
    });

  await step(`${engine}: the editor opens`, async () => {
    await open(page, server, `#sted/${id}`);
    await ready(page, id);
    check('editor: h1 names the place', (await editor(page).locator('h1').innerText()) === 'Rondo');
    check(
      'editor: both panes side by side',
      await page.evaluate(() => {
        const a = document.querySelector('[data-skaerm="steder"]').getBoundingClientRect();
        const b = document.querySelector('[data-skaerm="sted"]').getBoundingClientRect();
        return a.right <= b.left + 1 && Math.abs(a.top - b.top) < 40;
      }),
    );
    check(
      'editor: the list marks the open place',
      (await list(page).locator(`a.rad[data-id="${id}"].aaben`).count()) === 1,
    );
    check('editor: name field', (await byLabel(page, 'Navn').inputValue()) === 'Rondo');
    check('editor: district field', (await byLabel(page, 'Bydel').inputValue()) === 'Nørrebro');
    check(
      'editor: the web address is shown locked',
      (await editor(page).locator('.slug').innerText()) === 'rondo',
    );
    check(
      'editor: the card shows the name',
      (await editor(page).locator('.o-navn').innerText()) === 'Rondo',
    );
  });

  await step(`${engine}: name`, async () => {
    const field = byLabel(page, 'Navn');
    await field.fill('Rondo live');
    check(
      'name: the card follows while typing',
      (await editor(page).locator('.o-navn').innerText()) === 'Rondo live',
    );
    await field.blur();
    check('name: saved', await poll(async () => (await place(server, id)).navn === 'Rondo live'));
    check('name: the toast says so', (await toast(page).innerText()).includes('Navn gemt'));
    check(
      'name: the toast offers undo',
      (await page.locator('#toast button', { hasText: 'Fortryd' }).count()) === 1,
    );
    check(
      'name: the list row follows',
      await poll(
        async () =>
          (await list(page).locator(`a.rad[data-id="${id}"] .navn`).innerText()) === 'Rondo live',
      ),
    );
    check(
      'name: the heading follows',
      await poll(async () => (await editor(page).locator('h1').innerText()) === 'Rondo live'),
    );
    check(
      'name: the slug stays on a published place',
      (await editor(page).locator('.slug').innerText()) === 'rondo',
    );
    await undo(page);
    check(
      'name: undo restores the value',
      await poll(async () => (await place(server, id)).navn === 'Rondo'),
    );
    check(
      'name: undo restores the field',
      await poll(async () => (await byLabel(page, 'Navn').inputValue()) === 'Rondo'),
    );
    await bad('Navn', '   ');
    check(
      'name: the field stops at 60 characters',
      (await byLabel(page, 'Navn').getAttribute('maxlength')) === '60',
    );
  });

  await step(`${engine}: district`, async () => {
    await edit(page, 'Bydel', 'Frederiksberg');
    check(
      'district: saved',
      await poll(async () => (await place(server, id)).by === 'Frederiksberg'),
    );
    await undo(page);
    check('district: undo', await poll(async () => (await place(server, id)).by === 'Nørrebro'));
    check(
      'district: undo restores the field',
      await poll(async () => (await byLabel(page, 'Bydel').inputValue()) === 'Nørrebro'),
    );
  });

  await step(`${engine}: position`, async () => {
    await bad('Breddegrad', 'abc');
    await bad('Breddegrad', '91');
    await bad('Længdegrad', '181');
    await edit(page, 'Breddegrad', '55,7');
    await edit(page, 'Længdegrad', '12.6');
    check(
      'position: both saved with a comma or a dot',
      await poll(async () => {
        const p = await place(server, id);
        return p.lat === 55.7 && p.lon === 12.6;
      }),
    );
    check(
      'position: the field shows a comma',
      await poll(async () => (await byLabel(page, 'Længdegrad').inputValue()) === '12,6'),
    );
  });

  await step(`${engine}: bun art`, async () => {
    await editor(page).getByRole('button', { name: 'Bolle 4', exact: true }).click();
    check('bun: saved', await poll(async () => (await place(server, id)).bun === 4));
    check(
      'bun: marked pressed',
      await poll(
        async () =>
          (await editor(page)
            .getByRole('button', { name: 'Bolle 4', exact: true })
            .getAttribute('aria-pressed')) === 'true',
      ),
    );
    check(
      'bun: the card shows it',
      await poll(async () =>
        (await editor(page).locator('.o-top img').getAttribute('src')).endsWith('bun-4.svg'),
      ),
    );
  });

  await step(`${engine}: links`, async () => {
    await edit(page, 'Hjemmeside', 'rondo.dk');
    check(
      'web: https added',
      await poll(async () => (await place(server, id)).web === 'https://rondo.dk'),
    );
    check(
      'web: the field shows it',
      await poll(
        async () => (await byLabel(page, 'Hjemmeside').inputValue()) === 'https://rondo.dk',
      ),
    );
    await bad('Hjemmeside', 'http://rondo.dk');
    await bad('Menukort', 'ikke en adresse med mellemrum');
    await edit(page, 'Menukort', 'https://rondo.dk/menu');
    check(
      'menu: saved',
      await poll(async () => (await place(server, id)).menu === 'https://rondo.dk/menu'),
    );
    await edit(page, 'Hjemmeside', '');
    check('web: empty clears', await poll(async () => (await place(server, id)).web === null));
  });

  await step(`${engine}: closed and hidden`, async () => {
    const closed = editor(page).getByRole('switch');
    await closed.click();
    check('closed: saved', await poll(async () => (await place(server, id)).lukket === 1));
    check(
      'closed: switch on',
      await poll(async () => (await closed.getAttribute('aria-checked')) === 'true'),
    );
    check(
      'closed: the card carries the Lukket sticker',
      await poll(async () => (await editor(page).locator('.o-top .tag').innerText()) === 'Lukket'),
    );
    check(
      'closed: the list row is greyed',
      await poll(
        async () => (await list(page).locator(`a.rad[data-id="${id}"] img.graa`).count()) === 1,
      ),
    );
    await closed.click();
    check('closed: off again', await poll(async () => (await place(server, id)).lukket === 0));
    await editor(page).getByRole('button', { name: 'Skjul', exact: true }).first().click();
    check('hide: saved', await poll(async () => (await place(server, id)).skjult === 1));
    check(
      'hide: the list shows the badge',
      await poll(
        async () =>
          (await list(page).locator(`a.rad[data-id="${id}"] .tag`).innerText()) === 'Skjult',
      ),
    );
    check(
      'hide: the header says so',
      await poll(
        async () => (await editor(page).locator('header.top .tag').innerText()) === 'Skjult',
      ),
    );
    await undo(page);
    check('hide: undo', await poll(async () => (await place(server, id)).skjult === 0));
    check(
      'hide: the badge goes',
      await poll(
        async () => (await list(page).locator(`a.rad[data-id="${id}"] .tag`).count()) === 0,
      ),
    );
  });

  await step(`${engine}: stale rev`, async () => {
    const current = await place(server, id);
    const other = await callAsMember(server, 'sted-gem', '', {
      sted: { id, rev: current.rev, navn: 'Andet navn' },
    });
    check(
      'stale: the other write landed',
      other.sted?.navn === 'Andet navn',
      JSON.stringify(other),
    );
    await edit(page, 'Navn', 'Mit navn');
    check(
      'stale: the toast says it was changed',
      await poll(async () => (await toast(page).innerText()).includes('ændret af en anden')),
      await toast(page).innerText(),
    );
    check(
      'stale: the row is reloaded',
      await poll(async () => (await byLabel(page, 'Navn').inputValue()) === 'Andet navn'),
    );
    check(
      'stale: the server keeps the other value',
      (await place(server, id)).navn === 'Andet navn',
    );
    await edit(page, 'Navn', 'Rondo');
    check(
      'stale: a second try with the new rev lands',
      await poll(async () => (await place(server, id)).navn === 'Rondo'),
    );
  });
}
