import { comesTrue } from '../../support/comes-true.mjs';
import { setClock } from '../../support/studio/server.mjs';
import { callAsMember } from '../../support/studio/client.mjs';
import { poll } from '../../support/studio/suite.mjs';
import { check, edit, editor, list, open, place, ready, step, toast, undo } from './common.mjs';
import { uncovered } from './small-things-that-hold.mjs';

export async function deleteSuite(engine, server, page, counters) {
  const find = async name =>
    (await callAsMember(server, 'steder')).steder.find(item => item.navn === name);
  const remove = async () => {
    await editor(page).getByRole('button', { name: 'Slet', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Slet', exact: true }).click();
  };
  await step(`${engine}: delete with a fresh Face ID`, async () => {
    const target = await find('Goose Deli');
    await open(page, server, `#sted/${target.id}`);
    await ready(page, target.id);
    const before = counters.renewals;
    await editor(page).getByRole('button', { name: 'Slet', exact: true }).click();
    const sheet = page.getByRole('dialog');
    check(
      'delete: the sheet asks first',
      (await sheet.getByRole('heading').innerText()).includes('Goose Deli'),
    );
    check('delete: nothing is deleted yet', Boolean(await find('Goose Deli')));
    await sheet.getByRole('button', { name: 'Annuller', exact: true }).click();
    check(
      'delete: cancel keeps the place',
      Boolean(await find('Goose Deli')) && (await page.getByRole('dialog').count()) === 0,
    );
    await remove();
    check('delete: the place left the list', await poll(async () => !(await find('Goose Deli'))));
    check(
      'delete: no Face ID was asked for while fresh',
      counters.renewals === before,
      `${counters.renewals} ${before}`,
    );
    check(
      'delete: the member lands on Steder',
      await comesTrue(page.waitForFunction(() => location.hash === '#steder')),
    );
    const bin = (await callAsMember(server, 'papirkurv')).ting.find(
      item => item.navn === 'Goose Deli',
    );
    check(
      'delete: it is in the bin with 30 days',
      bin?.type === 'sted' && bin.dage === 30,
      JSON.stringify(bin),
    );
    check(
      'delete: the list row is gone',
      await poll(
        async () => (await list(page).locator(`a.rad[data-id="${target.id}"]`).count()) === 0,
      ),
    );
    check(
      'delete: the toast says where it went',
      (await toast(page).innerText()).includes('papirkurven'),
    );
    await undo(page);
    check('delete: undo brings it back', await poll(async () => Boolean(await find('Goose Deli'))));
    check(
      'delete: the row is back',
      await poll(
        async () => (await list(page).locator(`a.rad[data-id="${target.id}"]`).count()) === 1,
      ),
    );
  });
  await step(`${engine}: delete with a stale Face ID`, async () => {
    setClock(server.data, 700);
    const target = await find('Il Buco');
    await open(page, server, `#sted/${target.id}`);
    await ready(page, target.id);
    const before = counters.renewals;
    await remove();
    check(
      'delete stale: the place left the list',
      await poll(async () => !(await find('Il Buco'))),
    );
    check(
      'delete stale: one Face ID round',
      counters.renewals === before + 1,
      `${counters.renewals} ${before}`,
    );
  });
  await step(`${engine}: a save with a stale Face ID`, async () => {
    setClock(server.data, 1400);
    const target = await find('Rondo');
    await open(page, server, `#sted/${target.id}`);
    await ready(page, target.id);
    const before = counters.renewals;
    await edit(page, 'Navn', 'Rondo igen');
    check(
      'save stale: the save landed',
      await poll(async () => (await place(server, target.id)).navn === 'Rondo igen'),
    );
    check(
      'save stale: one Face ID round',
      counters.renewals === before + 1,
      `${counters.renewals} ${before}`,
    );
    await edit(page, 'Navn', 'Rondo');
    check(
      'save stale: the next save asks for nothing',
      (await poll(async () => (await place(server, target.id)).navn === 'Rondo')) &&
        counters.renewals === before + 1,
    );
  });
}

export async function binSuite(engine, server, page) {
  await step(`${engine}: Papirkurv`, async () => {
    await open(page, server, '#papirkurv');
    const rows = page.locator('#indhold [data-skaerm="papirkurv"] .raekker .rad');
    await rows.first().waitFor();
    const bin = (await callAsMember(server, 'papirkurv')).ting;
    check(
      'bin: a row per thing',
      (await rows.count()) === bin.length,
      `${await rows.count()} ${bin.length}`,
    );
    check(
      'bin: the badge shows the days left',
      (await rows.first().locator('.dage b').innerText()) === '30',
    );
    check(
      'bin: a place says how many reviews',
      (await page.locator('#indhold .raekker .sub', { hasText: 'Sted' }).count()) >= 1,
    );
    const visitRow = rows.filter({ hasText: 'Anmeldelse,' });
    check('bin: the deleted visit is listed', (await visitRow.count()) === 1);
    await visitRow.getByRole('button', { name: /^Gendan/ }).click();
    check(
      'bin: the visit is back on its place',
      await poll(async () =>
        (await callAsMember(server, 'papirkurv')).ting.every(item => item.type !== 'besoeg'),
      ),
    );
    check(
      'bin: the row leaves the list',
      await poll(async () => (await rows.count()) === bin.length - 1),
    );
    check(
      'bin: the toast offers undo',
      (await page.locator('#toast button', { hasText: 'Fortryd' }).count()) === 1,
    );
    await undo(page);
    check(
      'bin: undo puts it back',
      await poll(async () =>
        (await callAsMember(server, 'papirkurv')).ting.some(item => item.type === 'besoeg'),
      ),
    );
    await rows
      .filter({ hasText: 'Anmeldelse,' })
      .getByRole('button', { name: /^Gendan/ })
      .click();
    await poll(async () =>
      (await callAsMember(server, 'papirkurv')).ting.every(item => item.type !== 'besoeg'),
    );
    const left = (await callAsMember(server, 'papirkurv')).ting.filter(
      item => item.type === 'sted',
    );
    check('bin: places are waiting', left.length >= 1);
    for (const thing of left) {
      await rows
        .filter({ hasText: thing.navn })
        .getByRole('button', { name: /^Gendan/ })
        .click();
      check(
        'bin: a place is restored',
        await poll(async () =>
          (await callAsMember(server, 'steder')).steder.some(item => item.id === thing.id),
        ),
      );
    }
    check(
      'bin: Udgiv waits in the head after a restore',
      await poll(() => page.locator('#indhold .titel .udgiv-knap').isVisible()),
    );
    check(
      'bin: Udgiv is not under the toast',
      (await toast(page).isVisible()) && (await uncovered(page, '#indhold .titel .udgiv-knap')),
    );
    check('bin: a restore publishes nothing', (await page.locator('.udgiv-ark').count()) === 0);
    check(
      'bin: empty says so',
      await poll(async () => await page.locator('#indhold .tom-kort').isVisible()),
    );
    check(
      'bin: the empty card says so',
      (await page.locator('#indhold .tom-kort').innerText()).includes('Papirkurven er tom'),
    );
    check(
      'bin: the empty card has a 24px radius and centred body text',
      await page.locator('#indhold .tom-kort').evaluate(node => {
        const text = getComputedStyle(node.querySelector('p'));
        return (
          getComputedStyle(node).borderTopLeftRadius === '24px' &&
          text.textAlign === 'center' &&
          text.fontSize === '16px' &&
          node.querySelector('img') !== null
        );
      }),
    );
    check(
      'bin: intro and footnote are 14px',
      await page.evaluate(() =>
        ['#indhold .titel + .sub', '#indhold .note'].every(
          selector => getComputedStyle(document.querySelector(selector)).fontSize === '14px',
        ),
      ),
    );
    check(
      'bin: the footnote wraps pretty',
      await page.evaluate(
        () =>
          !CSS.supports('text-wrap', 'pretty') ||
          getComputedStyle(document.querySelector('#indhold .note')).textWrapStyle === 'pretty',
      ),
    );
  });
}
