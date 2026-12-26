import { callAsMember } from '../../support/studio/client.mjs';
import { byLabel, check, editor, list, open, place, ready, step } from './common.mjs';

export async function scriptSuite(engine, server, page) {
  await step(`${engine}: a name with markup stays text`, async () => {
    const name = '<img src=x onerror=alert(1)>';
    const made = await callAsMember(server, 'sted-gem', '', {
      sted: { navn: name, by: '<b>Test</b>', lat: 55.7, lon: 12.5, bun: 2 },
    });
    check('markup: the place was made', Boolean(made.sted?.id), JSON.stringify(made));
    await callAsMember(server, 'besoeg-gem', '', {
      sted: made.sted.id,
      besoeg: {
        dato: '2024-01-02',
        bolle: 4,
        smor: 4,
        ost: 4,
        kaffe: 4,
        sodt: 4,
        ostetype: '<script>alert(2)</script>',
      },
    });
    await open(page, server, '#steder');
    await list(page).locator(`a.rad[data-id="${made.sted.id}"]`).waitFor();
    check(
      'markup: the list shows the text',
      (await list(page).locator(`a.rad[data-id="${made.sted.id}"] .navn`).innerText()) === name,
    );
    check(
      'markup: the district shows as text',
      (await list(page).locator(`a.rad[data-id="${made.sted.id}"] .sub`).innerText()).startsWith(
        '<b>Test</b>',
      ),
    );
    await open(page, server, `#sted/${made.sted.id}`);
    await ready(page, made.sted.id);
    check(
      'markup: the heading shows the text',
      (await editor(page).locator('h1').innerText()) === name,
    );
    check(
      'markup: the name field holds the text',
      (await byLabel(page, 'Navn').inputValue()) === name,
    );
    check(
      'markup: the card shows the text',
      (await editor(page).locator('.o-navn').innerText()) === name,
    );
    await editor(page).locator('.besog-liste button.rad').click();
    check(
      'markup: the cheese type holds the text',
      (await editor(page).getByLabel('Ostetype', { exact: true }).inputValue()) ===
        '<script>alert(2)</script>',
    );
    check(
      'markup: no element was made from it',
      (await page.locator('img[src="x"], #indhold script, #indhold b:text-is("Test")').count()) ===
        0,
    );
    await editor(page).getByRole('button', { name: 'Slet', exact: true }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Slet', exact: true }).click();
    await page.waitForFunction(() => location.hash === '#steder');
    await open(page, server, '#papirkurv');
    const row = page.locator('#indhold .raekker .rad .navn', { hasText: 'onerror' });
    await row.first().waitFor();
    check('markup: the bin shows the text', (await row.first().innerText()) === name);
    check(
      'markup: no element in the bin either',
      (await page.locator('img[src="x"]').count()) === 0,
    );
    const gone = (await callAsMember(server, 'papirkurv')).ting.find(item => item.navn === name);
    await callAsMember(server, 'gendan', '', { type: 'sted', id: gone.id });
    await callAsMember(server, 'slet', '', {
      type: 'sted',
      id: gone.id,
      rev: (await place(server, gone.id)).rev,
    });
  });
}
