import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { chromium } from '../../support/browsers.mjs';
import { importPlaces, setClock, startSignedIn } from '../../support/studio-server.mjs';
import { callAsMember } from '../../support/studio-client.mjs';
import { poll } from '../../support/studio-suite.mjs';
import { build, byLabel, check, edit, editor, place, ready, step, toast } from './common.mjs';

const AUTHENTICATOR = {
  protocol: 'ctap2',
  ctap2Version: 'ctap2_1',
  transport: 'internal',
  hasResidentKey: true,
  hasUserVerification: true,
  isUserVerified: true,
  hasPrf: true,
  automaticPresenceSimulation: true,
};

export async function faceIdCase() {
  const server = await startSignedIn();
  const browser = await chromium.launch();
  try {
    importPlaces(server.env);
    const invite = spawnSync(
      'php',
      [path.join(build, 'app', 'studio_admin.php'), 'inviter', 'Test B'],
      {
        env: server.env,
        encoding: 'utf8',
      },
    );
    const code = /#invit=([A-Za-z0-9_-]{43})/.exec(invite.stdout)?.[1];
    check('face id: the invite link is made', Boolean(code), invite.stdout);
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const problems = [];
    page.on('pageerror', error => problems.push(`pageerror ${error.message}`));
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: AUTHENTICATOR });
    await page.goto(`${server.base}/#invit=${code}`);
    await page.waitForSelector('#invit:not([hidden])', { timeout: 10000 });
    await page.click('#invit-knap');
    await page.waitForSelector('body[data-vis="app"]', { timeout: 15000 });
    await page.waitForSelector('body[data-klar]');
    const rondo = (await callAsMember(server, 'steder')).steder.find(
      item => item.navn === 'Rondo',
    ).id;
    const sheet = page.locator('.trin-ark');
    const openVisit = async () => {
      await page.goto(`${server.base}/#sted/${rondo}`);
      await ready(page, rondo);
      await editor(page).locator('.besog-liste > li').first().locator('button.rad').click();
    };

    await step('face id: a private note is sealed and kept', async () => {
      await openVisit();
      const area = editor(page).getByLabel('Privat note', { exact: true });
      await area.waitFor();
      check('face id: the note area is open when unlocked', await area.isEnabled());
      await area.fill('Mit private notat');
      await area.blur();
      check(
        'face id: the note is on the server as a sealed envelope',
        await poll(async () => {
          const note = (await place(server, rondo)).besog[0].note;
          return typeof note === 'string' && note.length > 20 && !note.includes('private');
        }),
      );
      check(
        'face id: the toast says the note is saved',
        await poll(async () => (await toast(page).innerText()).includes('Noten gemt')),
      );
    });

    await step('face id: a stale Face ID opens the sheet, cancel keeps the value', async () => {
      setClock(server.data, 400);
      await edit(page, 'Navn', 'Rondo Face');
      await sheet.waitFor();
      check(
        'face id: the sheet asks',
        (await sheet.locator('h2').innerText()) === 'Bekræft med Face ID',
      );
      await sheet.getByRole('button', { name: 'Annuller' }).click();
      check(
        'face id: the message says it plainly',
        await poll(async () =>
          (await toast(page).innerText()).includes('Face ID blev ikke bekræftet'),
        ),
        await toast(page).innerText(),
      );
      check(
        'face id: the old value is back in the field',
        (await byLabel(page, 'Navn').inputValue()) === 'Rondo',
      );
      check('face id: nothing was saved', (await place(server, rondo)).navn === 'Rondo');
      await edit(page, 'Navn', 'Rondo Face');
      await sheet.waitFor();
      await sheet.getByRole('button', { name: 'Brug Face ID' }).click();
      check(
        'face id: the save lands after the virtual authenticator answers',
        await poll(async () => (await place(server, rondo)).navn === 'Rondo Face'),
      );
      check('face id: the sheet closes', await poll(async () => (await sheet.count()) === 0));
      await edit(page, 'Navn', 'Rondo');
      check(
        'face id: the next save asks for nothing',
        (await poll(async () => (await place(server, rondo)).navn === 'Rondo')) &&
          (await sheet.count()) === 0,
      );
    });

    await step('face id: Udgiv opens the sheet, Signer og udgiv publishes', async () => {
      await page.goto(`${server.base}/#sted/${rondo}`);
      await ready(page, rondo);
      const udgiv = editor(page).locator('.top .udgiv-knap');
      check(
        'face id: saves alone published nothing',
        (await callAsMember(server, 'hjem')).udgivet === null &&
          (await page.locator('.udgiv-ark').count()) === 0,
      );
      check('face id: Udgiv waits in the head', await poll(() => udgiv.isVisible()));
      await poll(async () => !(await toast(page).isVisible()), 14000);
      await udgiv.click();
      const ark = page.locator('.udgiv-ark');
      check(
        'face id: Udgiv opens the signing sheet',
        await poll(async () => {
          if (await sheet.count()) {
            await sheet.getByRole('button', { name: 'Brug Face ID' }).click();
          }
          return (await ark.count()) > 0;
        }, 15000),
      );
      check(
        'face id: the sheet names Rondo',
        (await ark.innerText()).includes('Rondo'),
        await ark.innerText(),
      );
      await ark.getByRole('button', { name: 'Signer og udgiv' }).click();
      check(
        'face id: Signer og udgiv publishes',
        await poll(async () => (await callAsMember(server, 'hjem')).udgivet !== null, 15000),
        await toast(page).innerText(),
      );
      check('face id: the button goes away', await poll(async () => !(await udgiv.isVisible())));
    });

    await step('face id: after a reload the note is locked until Lås op', async () => {
      await page.reload();
      await page.waitForSelector('body[data-klar]');
      await ready(page, rondo);
      await editor(page).locator('.besog-liste > li').first().locator('button.rad').click();
      const locked = editor(page).locator('.hemmelig .laast');
      await locked.waitFor();
      check('face id: locked says so', (await locked.innerText()).includes('Låst'));
      await editor(page).getByRole('button', { name: 'Lås op' }).click();
      await sheet.waitFor();
      await sheet.getByRole('button', { name: 'Brug Face ID' }).click();
      const area = editor(page).getByLabel('Privat note', { exact: true });
      await area.waitFor();
      check(
        'face id: the note reads back after unlocking',
        await poll(async () => (await area.inputValue()) === 'Mit private notat'),
        await area.inputValue(),
      );
    });
    check('face id: no page errors', problems.length === 0, problems.join(' | '));
    await context.close();
  } finally {
    await browser.close();
    server.stop();
  }
}
