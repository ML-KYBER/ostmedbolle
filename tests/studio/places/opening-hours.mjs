import { poll } from '../../support/studio/suite.mjs';
import { check, editor, hoursOf, list, open, place, ready, step, undo } from './common.mjs';

const shared = {};

async function oneTimeAsItIsTyped() {
  await open(shared.page, shared.server, `#sted/${shared.id}`);
  await ready(shared.page, shared.id);
  check('hours: Monday starts closed', (await hoursOf(shared.server, shared.id))[0].length === 0);
  check(
    'hours: three modes',
    (await editor(shared.page).locator('.tider-ret .chip').count()) === 3,
  );
  await editor(shared.page).getByRole('button', { name: 'Åbn mandag', exact: true }).click();
  await shared.day('Mandag fra').fill('20.00');
  await shared.day('Mandag fra').blur();
  check(
    'hours: half a row saves nothing',
    (await hoursOf(shared.server, shared.id))[0].length === 0,
  );
  await shared.day('Mandag til').fill('02.00');
  await shared.day('Mandag til').blur();
  check(
    'hours: closing past midnight',
    await poll(
      async () => JSON.stringify((await hoursOf(shared.server, shared.id))[0]) === '[[1200,1560]]',
    ),
    JSON.stringify((await hoursOf(shared.server, shared.id))[0]),
  );
  check(
    'hours: the row says it closes after midnight',
    await editor(shared.page).locator('.efter:not([hidden])').first().isVisible(),
  );
  const before = (await place(shared.server, shared.id)).rev;
  for (const value of ['25.00', '12.99', 'abc']) {
    await shared.day('Mandag fra').fill(value);
    await shared.day('Mandag fra').blur();
    check(
      `hours: ${value} is refused on the field`,
      (await shared.day('Mandag fra').getAttribute('aria-invalid')) === 'true',
    );
  }
  check(
    'hours: refused input saves nothing',
    (await place(shared.server, shared.id)).rev === before,
  );
  await shared.day('Mandag fra').fill('2000');
  await shared.day('Mandag fra').blur();
  check(
    'hours: four digits are read as a time',
    (await shared.day('Mandag fra').inputValue()) === '20.00' &&
      (await shared.day('Mandag fra').getAttribute('aria-invalid')) === null,
  );
}

async function severalTimesADay() {
  await shared.day('Tirsdag fra').fill('20.00');
  await shared.day('Tirsdag fra').blur();
  await shared.day('Tirsdag til').fill('07.00');
  await shared.day('Tirsdag til').blur();
  check(
    'hours: closing after 06.00 the next day is refused',
    (await shared.day('Tirsdag til').getAttribute('aria-invalid')) === 'true' &&
      (await editor(shared.page).getByText('Lukker senest 06.00 næste dag.').isVisible()),
  );
  await shared.day('Tirsdag fra').fill('07.30');
  await shared.day('Tirsdag fra').blur();
  await shared.day('Tirsdag til').fill('17.00');
  await shared.day('Tirsdag til').blur();
  await editor(shared.page)
    .getByRole('button', { name: 'Tilføj en tid for tirsdag', exact: true })
    .click();
  await shared.day('Tirsdag fra').nth(1).fill('18.00');
  await shared.day('Tirsdag fra').nth(1).blur();
  await shared.day('Tirsdag til').nth(1).fill('19.00');
  await shared.day('Tirsdag til').nth(1).blur();
  await editor(shared.page)
    .getByRole('button', { name: 'Tilføj en tid for tirsdag', exact: true })
    .click();
  await shared.day('Tirsdag fra').nth(2).fill('21.00');
  await shared.day('Tirsdag fra').nth(2).blur();
  await shared.day('Tirsdag til').nth(2).fill('22.00');
  await shared.day('Tirsdag til').nth(2).blur();
  check(
    'hours: three intervals on one day',
    await poll(
      async () =>
        JSON.stringify((await hoursOf(shared.server, shared.id))[1]) ===
        '[[450,1020],[1080,1140],[1260,1320]]',
    ),
    JSON.stringify((await hoursOf(shared.server, shared.id))[1]),
  );
  check(
    'hours: no fourth interval is offered',
    (await editor(shared.page)
      .getByRole('button', { name: 'Tilføj en tid for tirsdag', exact: true })
      .count()) === 0,
  );
  await editor(shared.page)
    .getByRole('button', { name: 'Tilføj en tid for onsdag', exact: true })
    .click();
  await shared.day('Onsdag fra').nth(1).fill('10.00');
  await shared.day('Onsdag fra').nth(1).blur();
  await shared.day('Onsdag til').nth(1).fill('11.00');
  await shared.day('Onsdag til').nth(1).blur();
  check(
    'hours: overlapping intervals are refused',
    (await editor(shared.page).getByText('Tiderne overlapper.').isVisible()) &&
      (await hoursOf(shared.server, shared.id))[2].length === 1,
  );
  await editor(shared.page).getByRole('button', { name: 'Fjern tiden for onsdag' }).nth(1).click();
  await editor(shared.page).getByRole('button', { name: 'Fjern tiden for onsdag' }).first().click();
  check(
    'hours: removing the last interval closes the day',
    await poll(async () => (await hoursOf(shared.server, shared.id))[2].length === 0),
  );
  check(
    'hours: a closed day shows Lukket',
    await editor(shared.page).getByRole('button', { name: 'Åbn onsdag', exact: true }).isVisible(),
  );
  await editor(shared.page).getByRole('button', { name: 'Samme hver dag', exact: true }).click();
}

async function sameTimesEveryDay() {
  check(
    'hours: same every day copies the first open day',
    await poll(async () => {
      const t = await hoursOf(shared.server, shared.id);
      return t.every(item => JSON.stringify(item) === JSON.stringify(t[0])) && t[0].length > 0;
    }),
  );
  check(
    'hours: one row of fields for all days',
    (await editor(shared.page).locator('.dag-blok').count()) === 1,
  );
  await shared.day('alle dage fra').fill('09.00');
  await shared.day('alle dage fra').blur();
  check(
    'hours: editing the shared row changes every day',
    await poll(async () =>
      (await hoursOf(shared.server, shared.id)).every(item => item[0][0] === 540),
    ),
  );
  await editor(shared.page).getByRole('button', { name: 'Ved ikke', exact: true }).click();
  check(
    'hours: unknown saves null',
    await poll(async () => (await hoursOf(shared.server, shared.id)) === null),
  );
  check(
    'hours: the list says hours are missing',
    await poll(
      async () =>
        (await list(shared.page).locator(`a.rad[data-id="${shared.id}"] .sub.mangler`).count()) ===
        1,
    ),
  );
  await undo(shared.page);
  check(
    'hours: undo restores the week',
    await poll(async () => (await hoursOf(shared.server, shared.id)) !== null),
  );
  check(
    'hours: the editor shows the restored week',
    await poll(
      async () =>
        (await editor(shared.page).locator('.dag-blok').count()) === 1 ||
        (await editor(shared.page).locator('.dag-blok').count()) === 7,
    ),
  );
}

export async function hoursSuite(engine, server, page, id) {
  const day = name => editor(page).getByLabel(name, { exact: true });
  await step(`${engine}: opening hours`, async () => {
    shared.page = page;
    shared.server = server;
    shared.id = id;
    shared.day = day;
    await oneTimeAsItIsTyped();
    await severalTimesADay();
    await sameTimesEveryDay();
  });
}
