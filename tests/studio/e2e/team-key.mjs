import { randomBytes } from 'node:crypto';
import { check, shared } from './common.mjs';

export async function makingTheTeamKey() {
  ({
    ref: shared.ref,
    call: shared.call,
    keys: shared.keys,
    faceId: shared.faceId,
    sent: shared.sent,
    lastBody: shared.lastBody,
    buf: shared.buf,
    record: shared.record,
  } = shared.t);
  shared.marker = `hemmelig-kladde-${randomBytes(6).toString('hex')}`;
  shared.noteMarker = `hemmelig-note-${randomBytes(6).toString('hex')}`;
  shared.draftId = randomBytes(16).toString('hex');
  shared.draftValue = {
    id: shared.draftId,
    trin: 2,
    sted: { ny: { navn: 'Testbageriet', by: 'Testby' } },
    detaljer: { note: shared.marker },
  };

  const codeA = shared.t.inviteCode('inviter', 'Test A');
  shared.codeB = shared.t.inviteCode('inviter', 'Test B');
  check('cli: two invites', codeA && shared.codeB);
  shared.pA = await shared.t.open('A');
  await shared.t.join(shared.pA, codeA);
  const stateA = await shared.t.waitState(shared.pA, state => state.locked === false);
  check('first device: unlocks after registering', stateA.locked === false, JSON.stringify(stateA));
  check('first device: stores its device keys', shared.sent('A', 'noegler-gem').length === 1);
  check('first device: makes the team key', shared.sent('A', 'hold-opret').length === 1);
  check(
    'engine: native in Chromium',
    (await shared.keys(shared.pA, m => m.pq.engine())) === 'native',
  );
  shared.meA = (await shared.call(shared.pA, 'mig')).body;
  shared.passkeyA = shared.meA.passkey?.id;
  const keysA = (await shared.call(shared.pA, 'noegler')).body;
  check(
    'noegler: team key 1 with its public keys',
    keysA.hold_nr === 1 && keysA.signatur?.nr === 1 && keysA.min?.hold_nr === 1,
    JSON.stringify(keysA).slice(0, 200),
  );
}

export async function savingADraft() {
  shared.saved = await shared.keys(
    shared.pA,
    async (m, input) => {
      const boks = await m.keys.sealDraft(input.id, input.value);
      const { key, ed } = m.keys.signers();
      const sig = m.b64.encode(await ed(`bmo-studio/v1/kladde|${key}|${input.id}|0|${boks}`));
      const reply = await m.api.post('kladde-gem', { id: input.id, rev: 0, boks, sig });
      return { boks, rev: reply.rev };
    },
    { id: shared.draftId, value: shared.draftValue },
  );
  check('draft: saved with rev 1', shared.saved.rev === 1);

  shared.pB = await shared.t.open('B');
  await shared.t.join(shared.pB, shared.codeB);
  const stateB = await shared.t.waitState(shared.pB, state => state.reason === 'venter');
  check(
    'second device: waits for access',
    stateB.locked === true && stateB.reason === 'venter',
    JSON.stringify(stateB),
  );
  check(
    'second device: stores keys, no team key of its own',
    shared.sent('B', 'noegler-gem').length === 1 && shared.sent('B', 'hold-opret').length === 0,
  );
  shared.passkeyB = (await shared.call(shared.pB, 'mig')).body.passkey?.id;
  const draftsWaiting = await shared.call(shared.pB, 'kladder');
  check(
    'second device: kladder is 403 laast before the grant',
    draftsWaiting.status === 403 && draftsWaiting.body.fejl === 'laast',
  );
  const lockedSeal = await shared.keys(shared.pB, m =>
    m.keys.sealDraft('0'.repeat(32), {}).then(
      () => 'sealed',
      error => `${error.code} ${error.reason}`,
    ),
  );
  check(
    'second device: sealDraft refuses while waiting',
    lockedSeal === 'laast venter',
    lockedSeal,
  );

  const { waiting: pending } = await shared.keys(shared.pA, m => m.grant.teamStatus());
  check(
    'mangler: the second device shows up',
    pending.length === 1 && pending[0].passkey === shared.passkeyB && pending[0].navn === 'Test B',
    JSON.stringify(pending),
  );
  check(
    'mangler: carries the public halves',
    (await shared.call(shared.pA, 'noegler')).body.mangler?.[0]?.k?.length === 2091,
  );
  await givingAccess(pending);
}

async function givingAccess(pending) {
  await shared.pA.evaluate(() =>
    import('/assets/js/core/shell.js').then(shell => shell.navigate('#hjem')),
  );
  const grantButton = shared.pA.locator('button:has-text("Giv adgang")');
  await grantButton.waitFor({ timeout: 10000 });
  check(
    'Hjem: names the member and the device',
    (await shared.pA.locator('li:has(button:has-text("Giv adgang"))').textContent()).includes(
      'Test B',
    ),
  );
  const getsBefore = shared.record.gets.A;
  const packsBefore = shared.sent('A', 'hold-pak').length;
  await grantButton.click();
  await shared.pA.waitForSelector('#adgang-titel', { timeout: 10000 });
  const shownForB = (await shared.pA.locator('.ark .aftryk-felt').textContent()).trim();
  check(
    'grant: the sheet first shows the print of the waiting device',
    shownForB === pending[0]?.print && (await shared.pA.locator('.trin-ark').count()) === 0,
    shownForB,
  );
  await shared.pA.click('.ark button:has-text("Ja, de er ens")');
  await shared.pA.waitForSelector('.trin-ark', { timeout: 10000 });
  check(
    'grant: asks for Face ID before anything is sent',
    shared.sent('A', 'hold-pak').length === packsBefore,
  );
  const packed = shared.pA.waitForResponse(response => response.url().includes('h=hold-pak'), {
    timeout: 20000,
  });
  await shared.faceId(shared.pA);
  const packResponse = await packed;
  check('grant: hold-pak accepted', packResponse.status() === 200, packResponse.status());
  check(
    'grant: exactly one fresh Face ID',
    shared.record.gets.A === getsBefore + 1,
    shared.record.gets.A - getsBefore,
  );
  const order = shared.record.bodies
    .filter(item => item.who === 'A')
    .map(item => new URL(item.url).searchParams.get('h'));
  check(
    'grant: the step-up comes before the wrap',
    order.lastIndexOf('trin-slut') < order.lastIndexOf('hold-pak'),
  );
  await shared.pA.waitForSelector('.ark:has-text("har fået adgang")', { timeout: 10000 });
  const teamShown = (await shared.pA.locator('.ark .aftryk-felt').textContent()).trim();
  await shared.pA.click('.ark button:has-text("Færdig")');
  await shared.pA
    .waitForSelector('#toast:has-text("Test B har fået adgang")', { timeout: 5000 })
    .catch(() => {});
  check(
    'grant: Hjem says it is done',
    (await shared.pA.locator('#toast').textContent()).includes('Test B'),
  );
  check(
    'mangler: empty after the grant',
    (await shared.call(shared.pA, 'noegler')).body.mangler?.length === 0,
  );

  await shared.pB.locator('button:has-text("Lås op")').click();
  await shared.faceId(shared.pB);
  const askingB = await shared.t.waitState(shared.pB, state => state.reason === 'bekraeft');
  const printB = (
    await shared.pB.locator('[data-skaerm="hjem"] .aftryk-felt').textContent()
  ).trim();
  check(
    'second device: stays locked until the print of the team is compared',
    askingB.locked === true && askingB.reason === 'bekraeft' && printB === teamShown,
    JSON.stringify({ askingB, printB, teamShown }),
  );
  await shared.pB.click('[data-skaerm="hjem"] button:has-text("Ja, de er ens")');
  const openedB = await shared.t.waitState(shared.pB, state => state.locked === false);
  check(
    'second device: one Face ID and the compared print unlock it after the grant',
    openedB.locked === false,
    JSON.stringify(openedB),
  );
  const readByB = await shared.keys(
    shared.pB,
    async (m, id) => {
      const { kladder } = await m.api.get('kladder');
      const row = kladder.find(item => item.id === id);
      return row ? m.keys.openDraft(id, row.boks) : null;
    },
    shared.draftId,
  );
  check(
    'second device: opens the draft the first wrote',
    JSON.stringify(readByB) === JSON.stringify(shared.draftValue),
    JSON.stringify(readByB),
  );

  shared.creation = shared.lastBody('A', 'hold-opret');
  shared.noeglerA = shared.lastBody('A', 'noegler-gem');
  shared.noeglerB = shared.lastBody('B', 'noegler-gem');
  shared.grantBody = shared.lastBody('A', 'hold-pak');
}
