import fs from 'node:fs';
import path from 'node:path';
import { comesTrue } from '../../support/comes-true.mjs';
import { answerAsMember } from '../../support/studio/client.mjs';
import { columnsCheck } from './the-card-fits.mjs';
import { check, downloadOf, eventually, objectUrlsClean } from './common.mjs';

export async function exportSuite(label, page, server) {
  await page.goto('about:blank');
  await page.goto(`${server.base}/#eksport`);
  await page.waitForSelector('section[data-skaerm="eksport"] h1');
  await columnsCheck(label, page, [1200, 1440]);
  await page.setViewportSize({ width: 390, height: 844 });
  const [one, two] = [
    await page.locator('.eksport-liste .kort').nth(0).boundingBox(),
    await page.locator('.eksport-liste .kort').nth(1).boundingBox(),
  ];
  check(
    `${label}: at 390 px the cards stay in one column`,
    Math.abs(one.x - two.x) <= 1 && two.y >= one.y + one.height,
    JSON.stringify([one, two]),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  const reply = (await answerAsMember(server, 'eksport', '&format=csv')).body;
  const rows = reply.indhold.trimEnd().split('\n').length - 1;
  const csv = await downloadOf(page, 'Hent CSV');
  const text = csv.buffer.toString('utf8');
  check(`${label}: the CSV is what the server sent`, text === reply.indhold, text.slice(0, 80));
  check(
    `${label}: the CSV file name`,
    /^bmo-anmeldelser-\d{4}-\d{2}-\d{2}\.csv$/.test(csv.name),
    csv.name,
  );
  const status = page.locator('section[data-skaerm="eksport"] [role="status"]').first();
  await eventually(async () => (await status.innerText()).includes('Hentet'));
  const said = await status.innerText();
  check(`${label}: the CSV card counts the reviews`, said.includes(`${rows} anmeldelser`), said);

  const fake = JSON.stringify({
    v: 1,
    nr: 7,
    tid: '2026-12-03T14:02:00Z',
    noegle: 1,
    rod: 'ab'.repeat(32),
    log: 'cd'.repeat(32),
    sig: { ed25519: 'x', mldsa87: 'y' },
    hash: ['00', '01'],
    blade: [
      JSON.stringify({ navn: 'Test A', besog: [{ dato: '2026-12-01' }, { dato: '2026-11-01' }] }),
      JSON.stringify({ navn: 'Test B', besog: [{ dato: '2026-10-01' }] }),
    ],
  });
  const signedPath = path.join(server.data, 'udgivet.json');
  fs.writeFileSync(signedPath, fake);
  const live = await answerAsMember(server, 'udgivet');
  const real = live.status === 200 && live.body.fil === fake;
  if (!real) {
    await page.route('**/api.php?h=udgivet', route =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, fil: fake }),
      }),
    );
  }
  const signed = await downloadOf(page, 'Hent JSON');
  const body = signed.buffer.toString('utf8');
  check(`${label}: the signed file is passed on untouched`, body === fake, body.slice(0, 60));
  check(
    `${label}: the signed file name carries the number`,
    signed.name === 'bmo-udgivet-7.json',
    signed.name,
  );
  const second = page.locator('section[data-skaerm="eksport"] [role="status"]').nth(1);
  await eventually(async () => (await second.innerText()).includes('Hentet'));
  const line = await second.innerText();
  check(
    `${label}: the signed card counts reviews and places`,
    line.includes('3 anmeldelser') && line.includes('2 steder') && line.includes('udgivelse 7'),
    line,
  );
  if (!real) await page.unroute('**/api.php?h=udgivet');
  fs.rmSync(signedPath, { force: true });
  await page.route('**/api.php?h=udgivet', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, fil: null }),
    }),
  );
  await page.getByRole('button', { name: 'Hent JSON' }).click();
  check(
    `${label}: nothing published says so`,
    await comesTrue(page.getByText('Der er ikke udgivet noget endnu.').waitFor()),
  );
  await page.unroute('**/api.php?h=udgivet');

  await objectUrlsClean(`${label} export page`, page);

  const formats = await page.evaluate(async () => {
    const { formatCsv } = await import('/assets/js/core/csv-format.js');
    const sample = 'Navn,By,Bolle,Ost\n"A; B, C",C,5.5,4\n';
    const plain = formatCsv(sample);
    const danish = formatCsv(sample, { separator: ';', decimal: ',', byteOrderMark: true });
    return { same: plain.text === sample, rows: plain.rows.length, danish: danish.text };
  });
  check(`${label}: the CSV keeps its text by default`, formats.same && formats.rows === 2);
  check(
    `${label}: the CSV can switch to semicolon, decimal comma and a byte order mark`,
    formats.danish === '\ufeffNavn;By;Bolle;Ost\n"A; B, C";C;5,5;4\n',
    JSON.stringify(formats.danish),
  );
}
