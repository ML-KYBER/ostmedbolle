import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { chromium } from '../../support/browsers.mjs';
import { comesTrue } from '../../support/comes-true.mjs';
import { startSignedIn } from '../../support/studio/server.mjs';
import { addAuthenticator, join } from '../../support/studio/member-page.mjs';
import { poll } from '../../support/studio/suite.mjs';
import { build, check, finish, hashOf, skaerm, step, text } from './common.mjs';

const server = await startSignedIn();
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const phone = await context.newPage();
const troubles = [];

const isSave = url => url.pathname === '/api.php' && url.searchParams.get('h') === 'kladde-gem';
const status = page => text(page, '.kladde .gemt');
const savedDrafts = async () =>
  (
    await phone.evaluate(async () =>
      (await fetch('/api.php?h=kladder', { headers: { 'Sec-Fetch-Site': 'same-origin' } })).json(),
    )
  ).kladder;
const isSaved = page =>
  comesTrue(
    page.waitForFunction(
      () => document.querySelector('.kladde .gemt')?.textContent.startsWith('Krypteret kladde'),
      null,
      { timeout: 8000 },
    ),
  );
const write = async (page, field, value) => {
  const answer = page.waitForResponse(response => isSave(new URL(response.url())));
  await page.fill(field, value);
  await answer;
  await page.waitForTimeout(600);
};
const names = async () => {
  await phone.evaluate(() => (location.hash = '#hjem'));
  await skaerm(phone, 'hjem');
  await phone.waitForSelector('a.rad[href^="#ny/"]');
  return phone.locator('a.rad[href^="#ny/"] .navn').allInnerTexts();
};
const openNamed = async name => {
  await phone.locator('a.rad[href^="#ny/"]').filter({ hasText: name }).first().click();
  await skaerm(phone, 'ny-sted');
  return { name: await phone.inputValue('#f-navn'), area: await phone.inputValue('#f-by') };
};

/**
 * The other device: the same code a second time, with a memory of its own. The passkey of the
 * pretended phone cannot be moved, so a second browser would stay locked.
 */
const onLaptop = (id, changes) =>
  phone.evaluate(
    async ([draftId, place]) => {
      const { loadDraft, saveDraft, forgetDraft } =
        await import('/assets/js/review/drafts.js?laptop');
      forgetDraft(draftId);
      const draft = await loadDraft(draftId);
      const read = draft.sted.ny.navn;
      Object.assign(draft.sted.ny, place);
      return { read, answer: await saveDraft(draft) };
    },
    [id, changes],
  );
const idOf = async page => /^#ny\/([^/]+)/.exec(await hashOf(page))[1];

const signUp = async () => {
  const invite = spawnSync(
    'php',
    [path.join(build, 'app', 'studio_admin.php'), 'inviter', 'Test B'],
    { env: server.env, encoding: 'utf8' },
  );
  const code = /#invit=([A-Za-z0-9_-]{43})/.exec(invite.stdout)?.[1];
  await addAuthenticator(phone);
  await join(phone, server.base, code);
};

try {
  phone.on('pageerror', error => troubles.push(error.message));
  await signUp();

  await step('a draft is saved', async () => {
    await phone.goto(`${server.base}/#ny`);
    await skaerm(phone, 'ny-sted');
    await phone.getByRole('button', { name: 'Nyt sted' }).click();
    await write(phone, '#f-navn', 'Første Bageri');
    check('the phone says it is saved', await isSaved(phone), await status(phone));
  });

  await step('both write in it', async () => {
    const other = await onLaptop(await idOf(phone), { navn: 'Laptoppens Bageri' });
    check('the laptop reads the draft', other.read === 'Første Bageri', other);
    check('and saves its own text', other.answer === 'gemt', other);
    await phone.fill('#f-by', 'Valby');
    await phone.waitForSelector('#toast :text("En anden enhed")', { timeout: 8000 });
    check('the phone says it is saved', await isSaved(phone), await status(phone));
    check('there are two drafts', (await savedDrafts()).length === 2, (await savedDrafts()).length);
    const seen = (await names()).sort();
    check('Hjem has both texts', seen.join() === 'Første Bageri,Laptoppens Bageri', seen.join());
    const own = await openNamed('Første Bageri');
    check("the phone's text is whole", own.area === 'Valby', own);
  });

  await step('only the laptop writes', async () => {
    const id = await idOf(phone);
    await names();
    await onLaptop(id, { by: 'Vanløse' });
    await names();
    const read = await openNamed('Første Bageri');
    check('the phone reads the newer text from Hjem', read.area === 'Vanløse', read);
    await write(phone, '#f-lat', '55.66');
    check('and makes no third draft', (await savedDrafts()).length === 2);
  });

  await step('an answer that gets lost is no other device', async () => {
    const lost = new Promise(resolve => {
      phone.route(isSave, async route => {
        await route.fetch();
        await route.abort();
        resolve();
      });
    });
    await phone.fill('#f-by', 'Rødovre');
    await lost;
    check(
      'a save without an answer is not called saved',
      await poll(async () => !(await status(phone)).includes('gemt ')),
      await status(phone),
    );
    await phone.unroute(isSave);
    await write(phone, '#f-by', 'Hvidovre');
    check('the next one is', await isSaved(phone), await status(phone));
    check('and there are still two drafts', (await savedDrafts()).length === 2);
  });
  check('no page errors', !troubles.length, troubles.join(' | '));
} catch (error) {
  check('the suite runs to the end', false, error.message);
} finally {
  await browser.close();
  server.stop();
}
finish();
