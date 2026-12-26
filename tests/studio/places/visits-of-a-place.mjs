import { callAsMember } from '../../support/studio/client.mjs';
import { poll } from '../../support/studio/suite.mjs';
import { check, editor, open, place, ready, step, undo } from './common.mjs';

export async function visitsSuite(engine, server, page, id) {
  await step(`${engine}: visits`, async () => {
    await open(page, server, `#sted/${id}`);
    await ready(page, id);
    const rows = editor(page).locator('.besog-liste > li');
    check('visits: both listed', (await rows.count()) === 2);
    const first = rows.nth(0);
    const panel = first.locator('.besog-ret');
    check('visits: closed at first', !(await panel.isVisible()));
    await first.locator('button.rad').click();
    check('visits: a click opens the visit', await panel.isVisible());
    check(
      'visits: aria-expanded follows',
      (await first.locator('button.rad').getAttribute('aria-expanded')) === 'true',
    );
    const visit = async () => (await place(server, id)).besog[0];
    const mark = (label, value) =>
      step(`${engine}: visit ${label} ${value} is refused`, async () => {
        const field = panel.getByLabel(label, { exact: true });
        const before = (await visit()).rev;
        await field.fill(value);
        await field.blur();
        check(
          `visit ${label} ${value}: marked invalid`,
          (await field.getAttribute('aria-invalid')) === 'true',
        );
        check(`visit ${label} ${value}: nothing saved`, (await visit()).rev === before);
      });
    await panel.getByLabel('Dato', { exact: true }).fill('2023-11-28');
    await panel.getByLabel('Dato', { exact: true }).blur();
    check('visit: date saved', await poll(async () => (await visit()).dato === '2023-11-28'));
    await mark('Dato', '2999-01-01');
    await panel.locator('[role="slider"][aria-label="Bollen"] .b').nth(2).click();
    check('visit: a grade saved', await poll(async () => (await visit()).bolle === 3));
    const after = await visit();
    check(
      'visit: the row shows the new BMO score',
      await poll(
        async () =>
          (await first.locator('button.rad .pille').innerText()) ===
          String(after.bmo.toFixed(1)).replace('.', ','),
      ),
      `${after.bmo} ${await first.locator('button.rad .pille').innerText()}`,
    );
    check(
      'visit: the score line follows',
      await poll(async () =>
        (await panel.locator('.visit-score').innerText()).includes(
          String(after.bmo.toFixed(1)).replace('.', ','),
        ),
      ),
    );
    await panel.getByLabel('Bolle med ost', { exact: true }).fill('36,5');
    await panel.getByLabel('Bolle med ost', { exact: true }).blur();
    check('visit: price saved', await poll(async () => (await visit()).pris === 36.5));
    await mark('Bolle med ost', 'x');
    await mark('Bolle med ost', '12,345');
    await panel.getByLabel('Med kaffe og sødt', { exact: true }).fill('');
    await panel.getByLabel('Med kaffe og sødt', { exact: true }).blur();
    check(
      'visit: price with coffee cleared',
      await poll(async () => (await visit()).prisKit === null),
    );
    await panel.getByLabel('Ostetype', { exact: true }).fill('Gouda');
    await panel.getByLabel('Ostetype', { exact: true }).blur();
    check('visit: cheese type saved', await poll(async () => (await visit()).ostetype === 'Gouda'));
    await mark('Link til Instagram', 'https://example.com/p/abcde');
    await panel
      .getByLabel('Link til Instagram', { exact: true })
      .fill('instagram.com/p/AbCdEf123/?utm=1');
    await panel.getByLabel('Link til Instagram', { exact: true }).blur();
    check(
      'visit: link normalised',
      await poll(async () => (await visit()).link === 'https://www.instagram.com/p/AbCdEf123/'),
    );
    await panel
      .getByLabel('Link til Instagram', { exact: true })
      .fill('https://www.instagram.com/bolle_med_ost/reel/GhIjKl456/');
    await panel.getByLabel('Link til Instagram', { exact: true }).blur();
    check(
      'visit: a link with the user in front is taken too',
      await poll(async () => (await visit()).link === 'https://www.instagram.com/reel/GhIjKl456/'),
    );
    check(
      'visit: the note is locked without keys',
      (await panel.locator('.hemmelig .laast').innerText()).includes('Låst'),
    );
    check(
      'visit: a button offers to unlock',
      (await panel.getByRole('button', { name: 'Lås op' }).count()) === 1,
    );
    const cardLater = editor(page).locator('.sted-c .offentlig .tidl');
    check('visit: the card shows the older visit', (await cardLater.count()) === 1);
    await panel.getByRole('button', { name: 'Skjul', exact: true }).click();
    check('visit: hidden', await poll(async () => (await visit()).skjult === 1));
    check(
      'visit: the row shows the badge',
      await poll(async () => await first.locator('button.rad .tag').isVisible()),
    );
    check(
      'visit: the card drops the hidden visit',
      await poll(async () => (await cardLater.count()) === 0),
    );
    await undo(page);
    check('visit: hide undone', await poll(async () => (await visit()).skjult === 0));
    check(
      'visit: the card shows it again',
      await poll(async () => (await cardLater.count()) === 1),
    );
    await panel.getByRole('button', { name: 'Slet', exact: true }).click();
    const sheet = page.getByRole('dialog');
    check('visit: delete asks first', await sheet.isVisible());
    check('visit: the sheet names what goes', (await sheet.innerText()).includes('papirkurven'));
    await sheet.getByRole('button', { name: 'Slet', exact: true }).click();
    check('visit: deleted', await poll(async () => (await place(server, id)).besog.length === 1));
    check(
      'visit: the row goes',
      await poll(async () => (await editor(page).locator('.besog-liste > li').count()) === 1),
    );
    const bin = (await callAsMember(server, 'papirkurv')).ting;
    check(
      'visit: it is in the bin',
      bin.some(item => item.type === 'besoeg'),
      JSON.stringify(bin),
    );
  });
}
