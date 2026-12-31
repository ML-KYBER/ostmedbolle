import fs from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import {
  begin,
  approve,
  cancel,
  check,
  confirm,
  edit,
  faceId,
  importPlaces,
  outcome,
  shared,
  sheet,
  startServer,
  verify,
} from './common.mjs';
import { addAuthenticator, call, join, waitState } from '../../support/studio/member-page.mjs';

export async function firstPublishFromTheScreen() {
  check('ui: import of 119 places', importPlaces(shared.site).code === 0);
  shared.stop = await startServer(shared.port, shared.site);
  shared.inviteCode = name =>
    /#invit=([A-Za-z0-9_-]{43})/.exec(shared.site.admin(['inviter', name]).out)?.[1];
  shared.open = async who => {
    const context = await shared.browser.newContext({ viewport: { width: 1280, height: 800 } });
    shared.contexts.push(context);
    await context.exposeBinding('__publishViolation', (source, value) =>
      shared.violations.push(value),
    );
    await context.addInitScript(() =>
      document.addEventListener('securitypolicyviolation', event =>
        window.__publishViolation(`${event.violatedDirective} ${event.blockedURI}`),
      ),
    );
    const page = await context.newPage();
    page.on('pageerror', error => shared.errors.push(`${who}: ${error.message}`));
    await addAuthenticator(page);
    return page;
  };
  shared.fileNr = () => JSON.parse(shared.site.read() ?? '{"nr":0}').nr;

  shared.pageA = await shared.open('A');
  await join(shared.pageA, shared.base, shared.inviteCode('Test A'));
  const unlockedA = await waitState(shared.pageA, state => state.locked === false);
  check(
    'ui: the first device unlocks with the team key',
    unlockedA.locked === false,
    JSON.stringify(unlockedA),
  );
  await shared.pageA.evaluate(() => {
    location.hash = '#hjem';
  });
  const button = shared.pageA.locator('button', { hasText: 'Udgiv nu' });
  await button.waitFor({ timeout: 30000 });
  await button.click();
  const firstSheet = await sheet(shared.pageA);
  check(
    'ui: Hjem "Udgiv nu" opens the sheet as the first publish',
    /Første udgivelse/.test(firstSheet.text),
    firstSheet.text.slice(0, 200),
  );
  check(
    'ui: the first sheet names all 119 places as new',
    firstSheet.items.length === 119 &&
      firstSheet.items.every(item => item.startsWith('Ny på kortet')),
    firstSheet.items.length,
  );
  await shared.pageA.click('.udgiv-ark .knapper .btn:not(.papir)');
  await shared.pageA.waitForSelector('.trin-ark', { timeout: 30000 });
  check('ui: approving the sheet publishes nothing before Face ID', shared.fileNr() === 0);
  const purpose = await faceId(shared.pageA);
  check(
    'ui: then Face ID says it signs and publishes',
    purpose.startsWith('Du signerer kortet og udgiver det.'),
    purpose,
  );
  await shared.pageA.waitForFunction(
    () => document.getElementById('toast')?.textContent.includes('Udgivet'),
    null,
    { timeout: 30000 },
  );
  check('ui: the file exists with nr 1', shared.fileNr() === 1);
  const fileOne = shared.site.read();
  const tjekOne = shared.site.admin(['udgivet', 'tjek']);
  check(
    'ui: udgivet tjek accepts the browser-signed file',
    tjekOne.code === 0 && /Alt passer/.test(tjekOne.out),
    tjekOne.out,
  );
  const leaves = shared.site.php('echo json_encode(public_leaves());');
  check(
    'ui: the file leaves equal public_leaves()',
    JSON.stringify(JSON.parse(fileOne).blade) === JSON.stringify(leaves),
  );
  shared.pinned = (await call(shared.pageA, 'noegler')).body.signatur;
  const verified = await verify(shared.pageA, fileOne, shared.pinned);
  check(
    'ui: verifySnapshot accepts the file',
    verified.ok === true &&
      verified.nr === 1 &&
      verified.faldet.length === 0 &&
      JSON.stringify(verified.blade) === JSON.stringify(leaves),
    JSON.stringify(verified).slice(0, 200),
  );
  const pendingAfter = await waitState(shared.pageA, state => state.pending === 0);
  check(
    'ui: state.pending is 0 after the publish',
    pendingAfter.pending === 0,
    pendingAfter.pending,
  );

  shared.site.advance(1);
  const places = (await call(shared.pageA, 'steder')).body.steder.filter(place => place.besog > 0);
  [shared.placeP, shared.placeQ, shared.placeR, shared.placeS, shared.placeT] = places;
  const editP = await edit(shared.pageA, shared.placeP, { by: 'Testby' });
  check('ui: one place changed through the API', editP.status === 200, JSON.stringify(editP.body));
  shared.runP = await begin(shared.pageA);
  shared.sheetP = await sheet(shared.pageA);
}

export async function theSheetSaysWhatChanged() {
  check(
    'ui: the sheet names the changed place',
    shared.sheetP.items.length === 1 &&
      shared.sheetP.items[0].includes(shared.placeP.navn) &&
      shared.sheetP.items[0].startsWith('Ændret'),
    JSON.stringify(shared.sheetP.items),
  );
  await confirm(shared.pageA);
  const doneP = await outcome(shared.pageA, shared.runP);
  check(
    'ui: a second publish has the next nr',
    doneP.ok && doneP.value.nr === 2 && shared.fileNr() === 2,
    JSON.stringify(doneP),
  );

  shared.site.advance(1);
  await edit(shared.pageA, shared.placeQ, { web: 'https://example.com/q' });
  const runCancel = await begin(shared.pageA);
  const sheetQ = await sheet(shared.pageA);
  check(
    'ui: the sheet names the next change',
    sheetQ.items.some(item => item.includes(shared.placeQ.navn)),
    JSON.stringify(sheetQ.items),
  );
  await cancel(shared.pageA);
  const cancelled = await outcome(shared.pageA, runCancel);
  check(
    'ui: a cancelled sheet rejects and publishes nothing',
    cancelled.ok === false && cancelled.code === 'afbrudt' && shared.fileNr() === 2,
    JSON.stringify(cancelled),
  );
  const waiting = await waitState(shared.pageA, state => state.pending > 0);
  check(
    'ui: state.pending counts what waits after a cancel',
    waiting.pending === 1,
    waiting.pending,
  );

  const runOne = await begin(shared.pageA);
  const sheetOne = await sheet(shared.pageA);
  const runTwo = await begin(shared.pageA);
  const runThree = await begin(shared.pageA);
  const sameFollowUp = await shared.pageA.evaluate(
    ([b, c]) => window.__raw[b] === window.__raw[c],
    [runTwo, runThree],
  );
  check('ui: calls during a publish share one follow-up', sameFollowUp === true);
  check('ui: one sheet at a time', sheetOne.sheets === 1);
  await confirm(shared.pageA);
  const doneOne = await outcome(shared.pageA, runOne);
  check(
    'ui: the running publish finishes first',
    doneOne.ok && doneOne.value.nr === 3,
    JSON.stringify(doneOne),
  );
  const doneTwo = await outcome(shared.pageA, runTwo);
  const doneThree = await outcome(shared.pageA, runThree);
  check(
    'ui: the follow-up runs once and stops on an unchanged map without a sheet',
    doneTwo.ok &&
      doneTwo.value.uaendret === true &&
      doneTwo.value.nr === 3 &&
      doneThree.ok &&
      doneThree.value.nr === 3 &&
      shared.fileNr() === 3 &&
      (await shared.pageA.locator('.udgiv-ark, .trin-ark').count()) === 0,
    JSON.stringify([doneTwo, doneThree]),
  );
  const toastSame = await shared.pageA.evaluate(
    () => document.getElementById('toast')?.textContent ?? '',
  );
  check(
    'ui: an unchanged map says so in a toast',
    /Intet nyt at udgive/.test(toastSame),
    toastSame,
  );

  shared.site.advance(1);
  await edit(shared.pageA, shared.placeS, { web: 'https://example.com/s' });
  const runRetry = await begin(shared.pageA);
  await sheet(shared.pageA);
  await edit(shared.pageA, shared.placeR, { web: 'https://example.com/r' });
  await confirm(shared.pageA);
  const sheetRetry = await sheet(shared.pageA);
  check(
    'ui: data changed after start: a new sheet names the change',
    sheetRetry.items.some(item => item.includes(shared.placeR.navn)),
    JSON.stringify(sheetRetry.items),
  );
  await approve(shared.pageA);
  const doneRetry = await outcome(shared.pageA, runRetry);
  check(
    'ui: the retried publish succeeds on the Face ID already given',
    doneRetry.ok &&
      doneRetry.value.nr === 4 &&
      (await shared.pageA.locator('.trin-ark').count()) === 0,
    JSON.stringify(doneRetry),
  );
  shared.fileFour = shared.site.read();

  await edit(shared.pageA, shared.placeT, { web: 'https://example.com/t' });
  shared.site.advance(250);
  shared.runStale = await begin(shared.pageA);
  await shared.pageA.waitForSelector('.trin-ark, .udgiv-ark', { timeout: 30000 });
  shared.faceFirst = await shared.pageA.evaluate(
    () => Boolean(document.querySelector('.trin-ark')) && !document.querySelector('.udgiv-ark'),
  );
}

export async function faceIdBeforePublishing() {
  check('ui: with a stale Face ID the approval sheet still comes first', !shared.faceFirst);
  await sheet(shared.pageA);
  await confirm(shared.pageA);
  const doneStale = await outcome(shared.pageA, shared.runStale);
  check(
    'ui: the publish after the Face ID succeeds',
    doneStale.ok && doneStale.value.nr === 5,
    JSON.stringify(doneStale),
  );

  const fileSix = shared.site.read();
  fs.writeFileSync(shared.site.file(), shared.fileFour);
  const runRollback = await begin(shared.pageA);
  const sheetRollback = await sheet(shared.pageA);
  check(
    'ui: an older snapshot put back is flagged in the sheet',
    /ældre/.test(sheetRollback.problem),
    sheetRollback.problem,
  );
  await cancel(shared.pageA);
  await outcome(shared.pageA, runRollback);
  fs.writeFileSync(shared.site.file(), fileSix);

  shared.cases = [];
  shared.sixText = fileSix;
  shared.mutate = change => {
    const file = JSON.parse(shared.sixText);
    change(file);
    return JSON.stringify(file);
  };
}

/** Hides the last visible place with its own button and publishes while "Fortryd" still stands. */
export async function nothingLeftToPublish() {
  const page = shared.pageA;
  const before = shared.site.read();
  const last = shared.placeS;
  shared.site.sql('UPDATE sted SET skjult = 1 WHERE id <> ?', [last.id]);
  await page.evaluate(id => {
    location.hash = `#sted/${id}`;
  }, last.id);
  const card = page.locator('.kort', { hasText: 'Fjern fra kortet' }).last();
  await card.getByRole('button', { name: 'Skjul', exact: true }).click();
  const undo = page.locator('#toast button', { hasText: 'Fortryd' });
  const couldUndo = await undo.waitFor({ timeout: 10000 }).then(
    () => true,
    () => false,
  );
  const run = await begin(page);
  const done = await Promise.race([outcome(page, run), pause(15000, { code: 'no answer' })]);
  const text = await page.locator('#toast').textContent();
  check(
    'ui: a map without places is not published',
    done.ok === false && done.code === 'tom' && shared.site.read() === before,
    JSON.stringify(done),
  );
  check(
    'ui: and the screen says why, also while the last place can still be undone',
    couldUndo && text === 'Kortet skal have mindst ét sted. Intet er udgivet.',
    JSON.stringify([couldUndo, text]),
  );
}
