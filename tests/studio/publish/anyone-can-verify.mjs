import { begin, check, flipHex, flipSig, outcome, shared, verify } from './common.mjs';
import { join, waitState } from '../../support/studio/member-page.mjs';

export async function othersVerifyTheFile() {
  shared.cases.push([
    'one byte in a leaf drops only that place',
    shared.mutate(file => {
      file.blade[3] = file.blade[3].replace('"navn":"', '"navn":"Y');
    }),
    shared.pinned,
    result =>
      result.ok &&
      result.faldet.length === 1 &&
      result.faldet[0] === 3 &&
      result.blade.length === result.antal - 1,
  ]);
  shared.cases.push([
    'a changed hash entry refuses the file',
    shared.mutate(file => {
      file.hash[2] = flipHex(file.hash[2]);
    }),
    shared.pinned,
    result => !result.ok && result.fejl === 'rod',
  ]);
  shared.cases.push([
    'a changed rod refuses the file',
    shared.mutate(file => {
      file.rod = flipHex(file.rod);
    }),
    shared.pinned,
    result => !result.ok && result.fejl === 'ed',
  ]);
  shared.cases.push([
    'a changed Ed25519 signature refuses the file',
    shared.mutate(file => {
      file.sig.ed25519 = flipSig(file.sig.ed25519, 5);
    }),
    shared.pinned,
    result => !result.ok && result.fejl === 'ed',
  ]);
  shared.cases.push([
    'a changed ML-DSA-87 signature refuses the file',
    shared.mutate(file => {
      file.sig.mldsa87 = flipSig(file.sig.mldsa87, 99);
    }),
    shared.pinned,
    result => !result.ok && result.fejl === 'ml',
  ]);
  shared.cases.push([
    'another key number refuses the file',
    shared.sixText,
    { ...shared.pinned, nr: 2 },
    result => !result.ok && result.fejl === 'noegle',
  ]);
  shared.cases.push([
    'a broken file refuses',
    '{"v":1',
    shared.pinned,
    result => !result.ok && result.fejl === 'format',
  ]);
  if (shared.fromApi) {
    shared.cases.push([
      'another team key refuses the file',
      shared.sixText,
      shared.fromApi.keys,
      result => !result.ok && result.fejl === 'noegle',
    ]);
    shared.cases.push([
      'a pinned page refuses a good file under keys other than its own',
      shared.fromApi.file,
      shared.fromApi.keys,
      result => !result.ok && result.fejl === 'noegle',
    ]);
  }
  for (const [label, text, keys, test] of shared.cases) {
    const result = await verify(shared.pageA, text, keys);
    check(
      `verifySnapshot: ${label}`,
      test(result),
      JSON.stringify({ ...result, blade: result.blade?.length }),
    );
  }
  if (shared.fromApi) {
    const looseContext = await shared.browser.newContext();
    shared.contexts.push(looseContext);
    const loose = await looseContext.newPage();
    await loose.goto(shared.base);
    const nodeSigned = await verify(loose, shared.fromApi.file, shared.fromApi.keys);
    check(
      'verifySnapshot: a server-written, Node-signed file verifies where no pin is held',
      nodeSigned.ok && nodeSigned.nr === 5 && nodeSigned.faldet.length === 0,
      JSON.stringify({ ...nodeSigned, blade: nodeSigned.blade?.length }),
    );
    await loose.close();
  }

  const pageB = await shared.open('B');
  await join(pageB, shared.base, shared.inviteCode('Test B'));
  const waitingB = await waitState(pageB, state => state.reason === 'venter');
  check(
    'ui: a second device waits for the team key',
    waitingB.reason === 'venter',
    JSON.stringify(waitingB),
  );
  const runB = await begin(pageB);
  const lockedB = await outcome(pageB, runB);
  check(
    'ui: without the team key publishNow leaves the changes waiting',
    lockedB.ok === false && lockedB.code === 'laast' && lockedB.name === 'LockedError',
    JSON.stringify(lockedB),
  );
  const toastB = await pageB.evaluate(() => document.getElementById('toast')?.textContent ?? '');
  check('ui: and says so', /venter på at blive udgivet/.test(toastB), toastB);
}

export async function aWaitingDevice() {
  check('ui: nothing published from the waiting device', shared.fileNr() === 5);

  const finalCheck = shared.site.admin(['udgivet', 'tjek']);
  check('ui: udgivet tjek accepts the last file', finalCheck.code === 0, finalCheck.out);
  check('ui: no page errors', shared.errors.length === 0, shared.errors.join(' | '));
  check(
    'ui: no content policy violations',
    shared.violations.length === 0,
    shared.violations.join(' | '),
  );
}
