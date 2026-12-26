import { callAsMember } from '../../support/studio-client.mjs';
import { check, list, open, step } from './common.mjs';

export async function listSuite(engine, server, page) {
  const places = (await callAsMember(server, 'steder')).steder;
  await step(`${engine}: the list`, async () => {
    await open(page, server, '#steder');
    await list(page).locator('ul.raekker a.rad').first().waitFor({ timeout: 8000 });
    const rows = await list(page).locator('ul.raekker a.rad').count();
    check('list: one row per place', rows === places.length, `${rows} of ${places.length}`);
    check(
      'list: the title tag counts the places',
      (await list(page).locator('.titel .tag').innerText()) === `${places.length} steder`,
    );
    const input = list(page).locator('.soeg input');
    await input.fill('rondo');
    check('list: search finds a place', (await list(page).locator('a.rad').count()) === 1);
    check(
      'list: search finds on district too',
      (await (async () => {
        await input.fill('vesterbro');
        return list(page).locator('a.rad').count();
      })()) === places.filter(p => p.by === 'Vesterbro').length,
    );
    await input.fill('zzzz');
    check(
      'list: no match says so',
      (await list(page).locator('.tom').innerText()).includes('Ingen steder'),
    );
    await input.fill('');
    const chips = [
      ['Mangler åbningstider', places.filter(p => !p.tider).length],
      ['Lukket', places.filter(p => p.lukket).length],
      ['Skjult', 0],
      ['Uden anmeldelse', places.filter(p => p.besog === 0).length],
    ];
    for (const [label, expected] of chips) {
      await list(page).getByRole('button', { name: label, exact: true }).click();
      const count = await list(page).locator('ul.raekker a.rad').count();
      check(`list: filter ${label}`, count === expected, `${count} of ${expected}`);
      check(
        `list: filter ${label} is pressed`,
        (await list(page)
          .getByRole('button', { name: label, exact: true })
          .getAttribute('aria-pressed')) === 'true',
      );
    }
    await list(page).getByRole('button', { name: 'Alle', exact: true }).click();
    await list(page).getByRole('button', { name: 'Vesterbro', exact: true }).click();
    check(
      'list: district filter',
      (await list(page).locator('ul.raekker a.rad').count()) ===
        places.filter(p => p.by === 'Vesterbro').length,
    );
    await list(page).getByRole('button', { name: 'Vesterbro', exact: true }).click();
    check(
      'list: a second tap clears the district',
      (await list(page).locator('ul.raekker a.rad').count()) === places.length,
    );
    await open(page, server, '#hjem');
    await page.keyboard.press('/');
    await page.waitForSelector('#indhold > section[data-skaerm="steder"] .soeg input');
    check(
      'list: the / key focuses the search',
      await page.evaluate(() => document.activeElement?.closest('.soeg') !== null),
    );
  });
}
