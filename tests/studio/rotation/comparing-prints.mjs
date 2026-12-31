import {
  HOME,
  PRINT,
  button,
  call,
  check,
  faceId,
  fromText,
  go,
  inSheet,
  printOf,
  shared,
  shownPrint,
  waitState,
} from './common.mjs';
import { fits } from './layout.mjs';

const LOCKED = `${HOME} .kort:has(.aftryk-felt)`;

/** The first member makes the key, so there is nobody to compare it with. */
export async function theFirstMember() {
  const { t } = shared;
  shared.pA = await t.joinAs('A', 'Test A');
  const state = await waitState(shared.pA, now => !now.locked);
  check('first: unlocked without a question', !state.locked, JSON.stringify(state));
  shared.passkeyA = (await call(shared.pA, 'mig')).body.passkey.id;
  const me = (await call(shared.pA, 'mig')).body;
  check('first: the server says nothing about PRF', !('prf' in me.passkey), JSON.stringify(me));
  check('first: a login is good for unlocking only', me.handling === 'laas-op', me.handling);
  const { signatur, skift, forrige } = (await call(shared.pA, 'noegler')).body;
  shared.teamPrint = printOf(fromText(signatur.ed), fromText(signatur.ml));
  check('first: no change is needed or under way', skift === false && forrige === null);
}

async function theyDiffer() {
  const { pA, pB } = shared;
  await button(pA, 'Giv adgang').click();
  await pA.waitForSelector('#adgang-titel');
  await fits(pA, 'the sheet for comparing', '.ark');
  await fits(pB, 'the phone that waits', LOCKED);
  await inSheet(pA, 'Nej, det er noget andet').click();
  await pA.waitForSelector('#adgang-titel', { state: 'detached' });
  const { mangler } = (await call(pA, 'noegler')).body;
  check('grant: "no" gives nothing away', mangler.length === 1);
  const ownPrint = await shownPrint(pB, HOME);
  const { x, k } = mangler[0];
  check('waiting: it shows its own print, of 128 bits', PRINT.test(ownPrint), ownPrint);
  check(
    'waiting: the print is of its own two keys',
    ownPrint === printOf(fromText(x), fromText(k)),
  );
  return ownPrint;
}

/** A compares the print of B's phone and gives it the key, and B's phone takes it. */
export async function theyAreTheSame(ownPrint) {
  const { pA, pB } = shared;
  await button(pA, 'Giv adgang').click();
  await pA.waitForSelector('#adgang-titel');
  const print = await shownPrint(pA, '.ark');
  check('grant: the sheet shows the same print as the new phone', print === ownPrint, print);
  await inSheet(pA, 'Ja, de er ens').click();
  const asked = await faceId(pA);
  check('grant: Face ID says what it is for', asked.startsWith('Du giver en ny enhed'), asked);
  await pA.waitForSelector('.ark:has-text("har fået adgang")');
  const team = await shownPrint(pA, '.ark');
  check('grant: then it shows the print of the team', team === shared.teamPrint, team);
  await inSheet(pA, 'Færdig').click();
  await pA.waitForSelector('#adgang-titel', { state: 'detached' });
  check('grant: the device is off the list', (await button(pA, 'Giv adgang').count()) === 0);

  await button(pB, 'Lås op').click();
  await faceId(pB);
  return waitState(pB, now => now.reason === 'bekraeft');
}

async function unlockAgain(page) {
  await button(page, 'Lås op').click();
  await faceId(page);
}

export async function theSecondMember() {
  const { t } = shared;
  shared.pB = await t.joinAs('B', 'Test B');
  const { pA, pB } = shared;
  await waitState(pB, now => now.reason === 'venter');
  shared.passkeyB = (await call(pB, 'mig')).body.passkey.id;
  await go(pA, '#hjem');
  const asking = await theyAreTheSame(await theyDiffer());
  check('first unlock: the key waits for an answer', asking.locked, JSON.stringify(asking));
  const seen = await shownPrint(pB, HOME);
  check('first unlock: it shows the print of the team', seen === shared.teamPrint, seen);
  check('first unlock: no print is kept before the answer', (await pinOf('B')) === null);
  await fits(pB, 'the question at the first unlock', LOCKED);

  await button(pB, 'Nej, det er noget andet').click();
  const refused = await waitState(pB, now => now.reason === 'falsk');
  check('first unlock: "no" locks it', refused.locked, JSON.stringify(refused));
  const { min } = (await call(pB, 'noegler')).body;
  check('first unlock: "no" hands the key back', min.hold === null && min.hold_nr === null);

  await unlockAgain(pB);
  await waitState(pB, now => now.reason === 'venter');
  await go(pA, '#hjem');
  await button(pA, 'Giv adgang').waitFor();
  await theyAreTheSame(await shownPrint(pB, HOME));
  await button(pB, 'Ja, de er ens').click();
  const opened = await waitState(pB, now => !now.locked);
  check('first unlock: "yes" opens it', !opened.locked, JSON.stringify(opened));
  check('first unlock: the print is kept, sealed', (await pinOf('B'))?.length === 82);

  await pB.reload();
  await waitState(pB, now => now.locked);
  await unlockAgain(pB);
  const again = await waitState(pB, now => !now.locked);
  check('next unlock: the print is known, so nobody is asked', !again.locked);
}

async function pinOf(who) {
  const passkey = shared[`passkey${who}`];
  return shared.t.stored().e2e.find(row => row.passkey === passkey).aftryk;
}

/** The server swaps the keys of a waiting device while the two members look at the sheet. */
export async function aSwappedKey() {
  const { t, pA } = shared;
  shared.pC = await t.joinAs('C', 'Test C');
  await waitState(shared.pC, now => now.reason === 'venter');
  await go(pA, '#hjem');
  await button(pA, 'Giv adgang').click();
  await pA.waitForSelector('#adgang-titel');
  await pA.route('**/api.php?h=noegler', async route => {
    const headers = { ...route.request().headers(), 'sec-fetch-site': 'same-origin' };
    const response = await route.fetch({ headers });
    const body = await response.json();
    const other = body.min;
    for (const device of body.mangler) Object.assign(device, { x: other.x, k: other.k });
    await route.fulfill({ response, json: body });
  });
  await inSheet(pA, 'Ja, de er ens').click();
  await faceId(pA);
  await pA.waitForSelector('.ark .besked:not([hidden])');
  const said = await pA.textContent('.ark .besked');
  check('swap: other keys than the compared ones get nothing', said.includes('nye nøgler'), said);
  await pA.unrouteAll({ behavior: 'wait' });
  await inSheet(pA, 'Nej, det er noget andet').click();
  const passkey = (await call(shared.pC, 'mig')).body.passkey.id;
  const row = t.stored().e2e.find(item => item.passkey === passkey);
  check('swap: the device is still without the key', row.hold === null);
}
