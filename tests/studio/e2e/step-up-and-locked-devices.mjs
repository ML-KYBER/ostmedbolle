import { randomBytes } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { check, shared } from './common.mjs';

const lastLine = () => JSON.parse(shared.t.php('echo json_encode(log_lines(null, 1)[0]);'));

/** A draft save as the page sends it, signed with the team's first key. */
function signed(id, rev, boks) {
  const message = `bmo-studio/v1/kladde|1|${id}|${rev}|${boks}`;
  const sig = shared.ref.edSign(shared.team.edSeed, message).toString('base64url');
  return { id, rev, boks, sig };
}

async function confirm(page, kind) {
  const answer = page.evaluate(
    which => import('/assets/js/keys/step-up.js').then(m => m.stepUp(which)),
    kind,
  );
  await shared.faceId(page);
  return answer;
}

async function badRequestsAreRefused() {
  check('step-up: passes', (await shared.stepped) === true);
  await shared.t.waitState(shared.pA, state => state.locked === false);
  const wrongNr = await shared.call(shared.pA, 'hold-pak', { ...shared.grantBody, hold_nr: 2 });
  check(
    'hold-pak with another hold_nr is 409 rev',
    wrongNr.status === 409 && wrongNr.body.fejl === 'rev',
    JSON.stringify(wrongNr),
  );
  const spent = await shared.call(shared.pA, 'hold-pak', shared.grantBody);
  check(
    'a Face ID for access is good for one hold-pak only',
    spent.status === 403 && spent.body.fejl === 'trin' && spent.body.handling === 'adgang',
    JSON.stringify(spent),
  );
  shared.t.renew('adgang');
  const twice = await shared.call(shared.pA, 'hold-pak', shared.grantBody);
  check(
    'hold-pak for a device that has the key is 409 optaget',
    twice.status === 409 && twice.body.fejl === 'optaget',
    JSON.stringify(twice),
  );
  shared.t.renew('adgang');
  const unknown = await shared.call(shared.pA, 'hold-pak', {
    hold_nr: 1,
    pakker: [{ passkey: 'f'.repeat(16), hold: shared.grantBody.pakker[0].hold }],
  });
  check('hold-pak for an unknown passkey is 404', unknown.status === 404, JSON.stringify(unknown));
  shared.t.renew('adgang');
  const shortWrap = await shared.call(shared.pA, 'hold-pak', {
    hold_nr: 1,
    pakker: [{ passkey: shared.passkeyB, hold: shared.saved.boks }],
  });
  check(
    'hold-pak checks the wrap size',
    shortWrap.status === 422 && shortWrap.body.felt === 'pakker',
    JSON.stringify(shortWrap),
  );
  shared.t.renew('laas-op');
  const badShape = await shared.call(shared.pA, 'noegler-gem', {
    x: shared.noeglerA.x,
    k: shared.noeglerA.x,
    sk: shared.noeglerA.sk,
  });
  check(
    'noegler-gem checks sizes before state',
    badShape.status === 422 && badShape.body.felt === 'k',
    JSON.stringify(badShape),
  );

  const createTwice = await shared.call(
    shared.pA,
    'kladde-gem',
    signed(shared.draftId, 0, shared.saved.boks),
  );
  check(
    'kladde-gem: rev 0 on an existing draft is 409 rev',
    createTwice.status === 409 && createTwice.body.fejl === 'rev',
  );
  const updated = await shared.call(
    shared.pA,
    'kladde-gem',
    signed(shared.draftId, 1, shared.saved.boks),
  );
  check(
    'kladde-gem: an update gives the next rev',
    updated.status === 200 && updated.body.rev === 2,
    JSON.stringify(updated),
  );
  const staleRev = await shared.call(
    shared.pA,
    'kladde-gem',
    signed(shared.draftId, 1, shared.saved.boks),
  );
  check(
    'kladde-gem: a stale rev is 409 rev',
    staleRev.status === 409 && staleRev.body.fejl === 'rev',
  );
  const missing = await shared.call(
    shared.pA,
    'kladde-gem',
    signed(shared.otherId, 4, shared.saved.boks),
  );
  check('kladde-gem: an unknown draft is 404', missing.status === 404);
  const oldKey = shared.buf(shared.saved.boks);
  oldKey[1] = 2;
  const wrongKey = await shared.call(shared.pA, 'kladde-gem', {
    id: shared.otherId,
    rev: 0,
    boks: oldKey.toString('base64url'),
  });
  check(
    'kladde-gem: a box under another hold_nr is 403 laast',
    wrongKey.status === 403 && wrongKey.body.fejl === 'laast',
  );
  const scratch = randomBytes(16).toString('hex');
  await shared.call(shared.pA, 'kladde-gem', signed(scratch, 0, shared.saved.boks));
  const removed = await shared.call(shared.pA, 'kladde-slet', { id: scratch });
  const listed = (await shared.call(shared.pB, 'kladder')).body.kladder ?? [];
  const line = lastLine();
  check(
    'kladde-slet: is a line in the log',
    line.art === 'slet' &&
      line.medlem === shared.meA.medlem.id &&
      line.tekst.tabel === 'kladde' &&
      line.tekst.navn === 'en kladde',
    line,
  );
  check(
    'kladde-slet: removes the draft',
    removed.status === 200 &&
      !listed.some(item => item.id === scratch) &&
      listed.some(item => item.id === shared.draftId && item.rev === 2),
  );
  check(
    'kladder: rows carry id, rev, aendret, medlem, boks',
    listed.every(item => ['id', 'rev', 'aendret', 'medlem', 'boks'].every(key => key in item)),
  );
}

async function aStaleFaceId() {
  shared.t.advance(301);
  const staleStore = await shared.call(shared.pA, 'noegler-gem', shared.noeglerA);
  check(
    'noegler-gem with a stale Face ID is 403 trin',
    staleStore.status === 403 && staleStore.body.fejl === 'trin',
    JSON.stringify(staleStore),
  );
  const staleDelete = await shared.call(shared.pA, 'kladde-slet', { id: shared.draftId });
  check(
    'kladde-slet with a stale Face ID is 403 trin and keeps the draft',
    staleDelete.status === 403 &&
      staleDelete.body.fejl === 'trin' &&
      ((await shared.call(shared.pB, 'kladder')).body.kladder ?? []).some(
        item => item.id === shared.draftId,
      ),
    JSON.stringify(staleDelete),
  );
  const unsigned = await shared.call(shared.pA, 'kladde-gem', {
    id: shared.draftId,
    rev: 2,
    boks: shared.saved.boks,
  });
  check(
    "kladde-gem without the team's signature is refused",
    unsigned.status === 422 && unsigned.body.felt === 'sig',
    JSON.stringify(unsigned),
  );
  const staleSave = await shared.call(
    shared.pA,
    'kladde-gem',
    signed(shared.draftId, 2, shared.saved.boks),
  );
  check(
    "kladde-gem needs no fresh Face ID for an own draft, with the team's signature",
    staleSave.status === 200 && staleSave.body.rev === 3,
    JSON.stringify(staleSave),
  );

  await shared.pA.reload();
  await shared.pA.waitForSelector('body[data-klar]', { timeout: 10000 });
  const reloaded = await shared.t.stateOf(shared.pA);
  check(
    'reload: the session stays and the keys are gone',
    (await shared.pA.getAttribute('body', 'data-vis')) === 'app' && reloaded.locked === true,
    JSON.stringify(reloaded),
  );
}

export async function steppingUp() {
  await badRequestsAreRefused();
  await aStaleFaceId();
}

async function unlockingAfterAReload() {
  const lockedOpen = await shared.keys(
    shared.pA,
    (m, input) =>
      m.keys.openDraft(input.id, input.boks).then(
        () => 'opened',
        error => error.code,
      ),
    { id: shared.draftId, boks: shared.saved.boks },
  );
  check('reload: drafts stay shut', lockedOpen === 'laast', lockedOpen);
  const drafts = shared.pA.locator('.kort:has(h2:text-is("Kladder"))');
  const draftsWhenLocked = await drafts.textContent();
  check(
    'reload: Hjem says that the drafts wait for the key',
    draftsWhenLocked.includes('Kladderne vises, når telefonen er låst op'),
    draftsWhenLocked,
  );
  const getsReload = shared.record.gets.A;
  await shared.pA.locator('button:has-text("Lås op")').click();
  await shared.faceId(shared.pA);
  const unlocked = await shared.t.waitState(shared.pA, state => state.locked === false);
  check(
    'reload: one Face ID unlocks',
    unlocked.locked === false && shared.record.gets.A === getsReload + 1,
    shared.record.gets.A - getsReload,
  );
  await drafts
    .getByText('Testbageriet')
    .waitFor({ timeout: 5000 })
    .catch(() => {});
  const draftsWhenOpen = await drafts.textContent();
  check(
    'reload: Hjem lists the draft as soon as the device is unlocked',
    draftsWhenOpen.includes('Testbageriet'),
    draftsWhenOpen,
  );
  const reopened = await shared.keys(
    shared.pA,
    (m, input) => m.keys.openDraft(input.id, input.boks),
    {
      id: shared.draftId,
      boks: shared.saved.boks,
    },
  );
  check(
    'reload: the draft opens again',
    JSON.stringify(reopened) === JSON.stringify(shared.draftValue),
  );
}

async function aDraftOpenedOnALockedDevice() {
  await shared.keys(shared.pA, m => m.keys.lock());
  await shared.pA.evaluate(id => {
    location.hash = `#ny/${id}/2`;
  }, shared.draftId);
  const screen = shared.pA.locator('main');
  await screen
    .getByText('Kladden er låst')
    .waitFor({ timeout: 5000 })
    .catch(() => {});
  const shut = await screen.innerText();
  check(
    'review: a saved draft on a locked device asks for Face ID and shows no empty form',
    shut.includes('Kladden er låst') && !shut.includes('Testbageriet'),
    shut.slice(0, 200),
  );
  await screen
    .locator('button:has-text("Lås op")')
    .click({ timeout: 5000 })
    .then(() => shared.faceId(shared.pA))
    .catch(() => {});
  await screen
    .getByText('Testbageriet')
    .first()
    .waitFor({ timeout: 5000 })
    .catch(() => {});
  const open = await screen.innerText();
  check(
    'review: and goes on with the draft once it is unlocked',
    open.includes('Testbageriet') && !open.includes('Kladden er låst'),
    open.slice(0, 200),
  );
}

async function aDeviceWithoutPrf() {
  const codeC = shared.t.inviteCode('inviter-enhed', 'Test B');
  const pC = await shared.t.open('C', { hasPrf: false });
  await shared.t.join(pC, codeC);
  await pC.evaluate(() => {
    const link = document.createElement('a');
    link.href = '#login';
    document.body.append(link);
    link.click();
  });
  await pC.waitForSelector('body[data-vis="login"]', { timeout: 15000 });
  await pC.waitForSelector('body[data-klar]', { timeout: 10000 });
  await pC.click('#ind-knap');
  await pC.waitForSelector('body[data-vis="app"]', { timeout: 20000 });
  const meC = (await shared.call(pC, 'mig')).body;
  check('no PRF: logs in', meC.inde === true && !('prf' in meC.passkey), JSON.stringify(meC));
  const draftsC = await shared.call(pC, 'kladder');
  check('no PRF: kladder is 403 laast', draftsC.status === 403 && draftsC.body.fejl === 'laast');
  const saveC = await shared.call(pC, 'kladde-gem', {
    id: shared.otherId,
    rev: 0,
    boks: shared.saved.boks,
  });
  check('no PRF: kladde-gem is 403 laast', saveC.status === 403 && saveC.body.fejl === 'laast');
  const plainC = await shared.keys(pC, async m => ({
    seal: await m.keys.sealDraft('0'.repeat(32), {}).then(
      () => 'sealed',
      error => `${error.code} ${error.reason}`,
    ),
    text: m.reasons.lockMessage(),
    grants: (await m.grant.teamStatus()).waiting,
  }));
  check(
    'no PRF: a plain "this device can not unlock" state',
    plainC.seal === 'laast uden-prf' &&
      plainC.text.startsWith('Denne enhed kan ikke låse op') &&
      plainC.grants.length === 0,
    JSON.stringify(plainC),
  );
  check(
    'no PRF: never in mangler',
    (await shared.call(shared.pA, 'noegler')).body.mangler?.length === 0,
  );
  const storeC = await shared.call(pC, 'noegler-gem', shared.noeglerB);
  check(
    'no PRF: the flag alone does not refuse noegler-gem',
    storeC.status === 200,
    JSON.stringify(storeC),
  );
  shared.t.php(
    'tx(static fn () => db_run("DELETE FROM e2e WHERE passkey = ?", [$argv[1]]));',
    meC.passkey.id,
  );
}

async function aFalseTeamKeyIsRefused() {
  const codeD = shared.t.inviteCode('inviter-enhed', 'Test B');
  shared.pD = await shared.t.open('D');
  await shared.t.join(shared.pD, codeD);
  const waitingD = await shared.t.waitState(shared.pD, state => state.reason === 'venter');
  check('attack a: a new device waits', waitingD.reason === 'venter', JSON.stringify(waitingD));
  const passkeyD = (await shared.call(shared.pD, 'mig')).body.passkey?.id;
  await confirm(shared.pA, 'adgang');
  const targetD = (await shared.call(shared.pA, 'noegler')).body.mangler?.find(
    item => item.passkey === passkeyD,
  );
  const thiefSecret = randomBytes(32);
  const thiefWrap = shared.ref.wrap(
    thiefSecret,
    { x: shared.buf(targetD?.x ?? ''), k: shared.buf(targetD?.k ?? '') },
    shared.ref.aad.hold(1, passkeyD),
  );
  const thiefGrant = await shared.call(shared.pA, 'hold-pak', {
    hold_nr: 1,
    pakker: [{ passkey: passkeyD, hold: thiefWrap.toString('base64url') }],
  });
  check('attack a: the thief grants a secret of his own', thiefGrant.status === 200);
  await confirm(shared.pD, 'laas-op');
  const fooledD = await shared.t.waitState(
    shared.pD,
    state => state.reason === 'falsk' || state.locked === false,
  );
  check(
    'attack a: the device refuses the false team key and stays locked',
    fooledD.locked === true && fooledD.reason === 'falsk',
    JSON.stringify(fooledD),
  );
  const sealD = await shared.keys(shared.pD, m =>
    m.keys.sealDraft('1'.repeat(32), { x: 1 }).then(
      () => 'sealed',
      error => `${error.code} ${error.reason}`,
    ),
  );
  check('attack a: no draft is sealed under the false key', sealD === 'laast falsk', sealD);
  check(
    'attack a: the device hands the wrap back',
    shared.sent('D', 'hold-retur').length === 1 &&
      (await shared.call(shared.pD, 'noegler')).body.min?.hold === null,
  );
  check(
    'attack a: and shows up in mangler again',
    (await shared.call(shared.pA, 'noegler')).body.mangler?.some(
      item => item.passkey === passkeyD,
    ) === true,
  );
  await shared.pB.reload();
  await shared.pB.locator('button:has-text("Lås op")').click();
  await shared.faceId(shared.pB);
  const waiting = shared.pB.locator('li:has(button:has-text("Giv adgang"))');
  await waiting.waitFor({ timeout: 5000 }).catch(() => {});
  check(
    'Hjem names the device that waits as soon as another is unlocked',
    (await waiting.count()) === 1,
    await waiting.count(),
  );
  check(
    'attack a: the hand-back is a noegle line',
    /noegle/.test(shared.t.cli('logbog', 'vis', '3').out),
  );
  const regrant = shared.keys(
    shared.pA,
    async (m, id) => {
      const { waiting } = await m.grant.teamStatus();
      await m.grant.grant(waiting.find(item => item.passkey === id));
      return 'given';
    },
    passkeyD,
  );
  await shared.faceId(shared.pA);
  const regranted = await regrant.catch(error => error.message);
  check('attack a: the device can be granted again', regranted === 'given', regranted);
  await confirm(shared.pD, 'laas-op');
  const askingD = await shared.t.waitState(shared.pD, state => state.reason === 'bekraeft');
  check(
    'attack a: the true key waits for the print to be compared',
    askingD.locked === true && shared.sent('D', 'aftryk-gem').length === 0,
    JSON.stringify(askingD),
  );
  await shared.keys(shared.pD, m => m.keys.confirmTeam(true));
  const openedD = await shared.t.waitState(shared.pD, state => state.locked === false);
  check('attack a: after a true grant the device opens', openedD.locked === false);
  const readByD = await shared
    .keys(
      shared.pD,
      async (m, id) => {
        const { kladder } = await m.api.get('kladder');
        const row = kladder.find(item => item.id === id);
        return row ? m.keys.openDraft(id, row.boks) : null;
      },
      shared.draftId,
    )
    .catch(() => null);
  check(
    'attack a: and reads the team draft',
    JSON.stringify(readByD) === JSON.stringify(shared.draftValue),
  );
  check(
    'pin: written once, after the first good unlock',
    shared.sent('D', 'aftryk-gem').length === 1,
  );
  const signaturD = (await shared.call(shared.pD, 'noegler')).body.signatur;
  const printD = shared.ref
    .teamPrint(shared.buf(signaturD.ed), shared.buf(signaturD.ml))
    .subarray(0, 16)
    .toString('hex');
  const shownD = await shared.keys(shared.pD, m => m.keys.pinnedKeys?.()?.aftryk ?? null);
  check(
    'pin: 32 hex characters in groups of four, from the public keys',
    shownD === printD.replace(/(.{4})(?=.)/g, '$1 '),
    shownD,
  );
  shared.thiefTeam = shared.ref.teamKeys(thiefSecret);
  shared.emptyRoot = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
}

async function aSwappedKeyRowIsRefused() {
  const fakeTime = '2026-12-04T00:00:00Z';
  const fakeMessage = [
    'bmo-studio/v1/udgivet',
    '1',
    fakeTime,
    '1',
    shared.emptyRoot,
    '0'.repeat(64),
  ].join('\n');
  const fakeFile = JSON.stringify({
    v: 1,
    nr: 1,
    tid: fakeTime,
    noegle: 1,
    rod: shared.emptyRoot,
    log: '0'.repeat(64),
    sig: {
      ed25519: shared.ref.edSign(shared.thiefTeam.edSeed, fakeMessage).toString('base64url'),
      mldsa87: shared.ref.dsaSign(shared.thiefTeam.mlSeed, fakeMessage).toString('base64url'),
    },
    hash: [],
    blade: [],
  });
  const fakeCheck = await shared.pD.evaluate(
    ([text, given]) =>
      import('/assets/js/publish/publish.js')
        .then(m => m.verifySnapshot(text, given))
        .then(r => r.fejl ?? 'ok'),
    [
      fakeFile,
      {
        nr: 1,
        ed: shared.thiefTeam.edPublic.toString('base64url'),
        ml: shared.thiefTeam.mlPublic.toString('base64url'),
      },
    ],
  );
  check(
    'pin: verifySnapshot refuses keys other than the pinned ones',
    fakeCheck === 'noegle',
    fakeCheck,
  );
  const originalEd = shared.t.php(
    'echo base64_encode(db_run("SELECT ed FROM hold WHERE nr = 1")->fetchColumn());',
  );
  shared.t.php(
    'tx(static fn () => db_run("UPDATE hold SET ed = ? WHERE nr = 1", [seal("hold", "ed", "1", $argv[1])]));',
    shared.thiefTeam.edPublic.toString('base64url'),
  );
  await shared.pD.reload();
  await shared.pD.waitForSelector('body[data-klar]', { timeout: 10000 });
  await confirm(shared.pD, 'laas-op');
  const swappedD = await shared.t.waitState(
    shared.pD,
    state => state.reason === 'aftryk' || state.locked === false,
  );
  check(
    'attack b: a swapped public key row makes a pinned device refuse',
    swappedD.locked === true && swappedD.reason === 'aftryk',
    JSON.stringify(swappedD),
  );
  check('attack b: and it keeps its wrap', shared.sent('D', 'hold-retur').length === 1);
  shared.t.php(
    'tx(static fn () => db_run("UPDATE hold SET ed = ? WHERE nr = 1", [base64_decode($argv[1])]));',
    originalEd,
  );

  shared.draftRev = (await shared.call(shared.pA, 'kladder')).body.kladder?.find(
    item => item.id === shared.draftId,
  )?.rev;
  shared.t.advance(301);
}

async function draftsOfOtherMembers() {
  const overOther = await shared.call(
    shared.pB,
    'kladde-gem',
    signed(shared.draftId, shared.draftRev, shared.saved.boks),
  );
  check(
    "drafts: saving over another member's draft with a stale Face ID is 403 trin",
    overOther.status === 403 && overOther.body.fejl === 'trin',
    JSON.stringify(overOther),
  );
  const memberB = (await shared.call(shared.pB, 'mig')).body.medlem?.id;
  const ownBefore = (await shared.call(shared.pB, 'kladder')).body.kladder?.filter(
    item => item.medlem === memberB,
  ).length;
  const capIds = Array.from({ length: 101 - (ownBefore ?? 0) }, () =>
    randomBytes(16).toString('hex'),
  );
  const capReplies = await shared.pB.evaluate(
    async bodies => {
      const out = [];
      for (const body of bodies) {
        const reply = await fetch('/api.php?h=kladde-gem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        out.push(`${reply.status} ${(await reply.json()).fejl ?? ''}`.trim());
      }
      return out;
    },
    capIds.map(id => signed(id, 0, shared.saved.boks)),
  );
  check(
    'drafts: 100 per member, the next save is 409 fuld',
    capReplies.slice(0, -1).every(item => item === '200') && capReplies.at(-1) === '409 fuld',
    capReplies.slice(-3).join(','),
  );
  await confirm(shared.pB, 'ret');
  const freed = await shared.call(shared.pB, 'kladde-slet', { id: capIds[0] });
  const afterFree = await shared.call(
    shared.pB,
    'kladde-gem',
    signed(capIds.at(-1), 0, shared.saved.boks),
  );
  check(
    'drafts: a deleted draft frees its place under the cap',
    freed.status === 200 && afterFree.status === 200,
    JSON.stringify(afterFree),
  );
  const foreign = randomBytes(16).toString('hex');
  await shared.call(shared.pA, 'kladde-gem', signed(foreign, 0, shared.saved.boks));
  await shared.call(shared.pB, 'kladde-slet', { id: foreign });
  const line = lastLine();
  check(
    "drafts: deleting another member's draft is a line in the log that says whose it was",
    line.tekst.raekke === foreign &&
      line.medlem === memberB &&
      /^en kladde fra ./.test(line.tekst.navn),
    line,
  );
  await shared.call(shared.pB, 'kladde-slet', { id: foreign });
  check('drafts: deleting nothing writes no line', lastLine().nr === line.nr);
  const overFresh = await shared.call(
    shared.pB,
    'kladde-gem',
    signed(shared.draftId, shared.draftRev, shared.saved.boks),
  );
  check(
    "drafts: with a fresh Face ID another member's draft can be saved",
    overFresh.status === 200,
    JSON.stringify(overFresh),
  );

  await pause(300);
}

export async function reloadingAndNoPrf() {
  await unlockingAfterAReload();
  await aDraftOpenedOnALockedDevice();
  await aDeviceWithoutPrf();
  await aFalseTeamKeyIsRefused();
  await aSwappedKeyRowIsRefused();
  await draftsOfOtherMembers();
}
