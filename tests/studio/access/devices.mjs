import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SoftAuthenticator } from '../../support/studio/authenticator.mjs';
import {
  advance,
  check,
  cli,
  cliWith,
  data,
  failure,
  getRoute,
  invite,
  login,
  origin,
  remember,
  request,
  secrets,
  shared,
  strip,
} from './common.mjs';

async function anotherDeviceIsInvited() {
  check(
    'inviter-enhed: excludeCredentials lists the passkeys of the member',
    shared.excluded.length === 1 &&
      Buffer.from(shared.excluded[0].id, 'base64url').equals(shared.authA.credentialId) &&
      shared.deviceStart.json.valg.user.id === shared.valg.user.id,
    shared.deviceStart.json,
  );
  const authA2 = new SoftAuthenticator({ origin, alg: -257 });
  const answerA2 = authA2.register(shared.deviceStart.json.valg);
  const createdA2 = remember(
    await request('opret-slut', {
      body: { kode: shared.device.code, svar: strip(answerA2), prf: false },
    }),
  );
  check(
    'inviter-enhed: a second passkey for the same member',
    createdA2.status === 200 &&
      createdA2.json.medlem.id === shared.me.medlem.id &&
      createdA2.json.passkey.id !== shared.me.passkey.id &&
      !('prf' in createdA2.json.passkey),
    createdA2.text,
  );
  const loginA2 = await login(authA2);
  check(
    'login with the RS256 passkey',
    loginA2.status === 200 && loginA2.json.passkey.id === createdA2.json.passkey.id,
    loginA2.text,
  );
  const list = cli('medlemmer');
  check(
    'cli: medlemmer lists names, devices and last use',
    list.code === 0 &&
      list.out.includes('Test A') &&
      list.out.includes('Test B') &&
      list.out.includes(shared.me.passkey.id) &&
      list.out.includes(createdA2.json.passkey.id) &&
      /sidst brugt \d{4}-\d\d-\d\d/.test(list.out),
    list.out,
  );

  const dropKey = cli('fjern-passkey', createdA2.json.passkey.id);
  const droppedUse = await getRoute('test-ind', loginA2.cookie);
  const keptUse = await getRoute('test-ind', shared.keepA.cookie);
  check(
    'cli: fjern-passkey ends the sessions of that passkey at once',
    dropKey.code === 0 && failure(droppedUse, 401, 'ind') && keptUse.status === 200,
    dropKey.out,
  );
  const droppedLogin = await login(authA2);
  check('a removed passkey cannot log in', failure(droppedLogin, 422, 'ugyldig'));

  const deviceB = invite('inviter-enhed', 'Test B');
  shared.beforeRemove = await getRoute('test-ind', shared.keepB.cookie);
  shared.removed = cli('fjern', 'Test B');
  const deviceBSee = await request('invit-se', { body: { kode: deviceB.code } });
  check(
    'cli: fjern also deletes the waiting device invitation and says so',
    deviceB.exit === 0 &&
      failure(deviceBSee, 404, 'mangler') &&
      /Den ventende invitation til Test B er også slettet/.test(shared.removed.out),
    shared.removed.out,
  );
}

async function aMemberIsRemoved() {
  const waitingC = invite('inviter', 'Test C');
  const removedC = cli('fjern', 'Test C');
  const waitingCSee = await request('invit-se', { body: { kode: waitingC.code } });
  check(
    'cli: fjern of an unopened invitation deletes it and says so',
    waitingC.exit === 0 &&
      removedC.code === 0 &&
      /Invitationen til Test C er slettet/.test(removedC.out) &&
      failure(waitingCSee, 404, 'mangler'),
    removedC.out,
  );
  const afterRemove = await getRoute('test-ind', shared.keepB.cookie);
  const removedMe = await getRoute('mig', shared.keepB.cookie);
  check(
    'cli: after fjern the cookie of the member gets 401',
    shared.beforeRemove.status === 200 &&
      shared.removed.code === 0 &&
      failure(afterRemove, 401, 'ind') &&
      removedMe.json.inde === false,
    shared.removed.out,
  );
  const removedLogin = await login(shared.authB);
  check('a removed member cannot log in', failure(removedLogin, 422, 'ugyldig'));
  check('cli: fjern of an unknown name fails', cli('fjern', 'Test Z').code === 1);
  check('cli: fjern-passkey refuses a bad id', cli('fjern-passkey', 'xyz').code === 2);

  const out = await request('ud', { cookie: shared.keepA.cookie });
  check(
    'ud: clears the site',
    out.status === 200 &&
      out.headers['clear-site-data'] === '"cache", "cookies", "storage"' &&
      /^studio=; Max-Age=0;/.test(out.line ?? ''),
    out.headers,
  );
  const afterOut = await getRoute('test-ind', shared.keepA.cookie);
  check('ud: the cookie is dead', failure(afterOut, 401, 'ind'));
  const outAgain = await request('ud', { cookie: shared.keepA.cookie });
  check('ud needs a session', failure(outAgain, 401, 'ind'));

  const verify = cli('logbog', 'tjek');
  check(
    'logbog: the chain verifies',
    verify.code === 0 && verify.out.startsWith('Logbogen er hel'),
    verify.out,
  );
  const lines = shared.logBeforeLimits + cli('logbog', 'vis', '100').out;
  const kinds = new Set([...lines.matchAll(/^\s*\d+\s+\S+ \S+\s+(\S+)/gm)].map(match => match[1]));
  for (const kind of ['invit', 'opret', 'ind', 'trin', 'ud', 'afvist', 'fjern']) {
    check(`logbog: has ${kind} lines`, kinds.has(kind), [...kinds]);
  }
  check('logbog: the counter refusal says klon', /afvist\s+\S+\s+\{"grund":"klon"/.test(lines));
  for (const reason of [
    'udfordring',
    'oprindelse',
    'rpid',
    'uv',
    'signatur',
    'haandtag',
    'ukendt',
    'invit',
  ]) {
    check(`logbog: afvist ${reason}`, lines.includes(`"grund":"${reason}"`));
  }
  const leaked = [...secrets].filter(secret => lines.includes(secret));
  check(
    'logbog: no codes, cookies or challenges',
    secrets.size > 20 && leaked.length === 0,
    leaked.length,
  );

  shared.keysDir = path.join(data, 'noegler');
  shared.keyFiles = () =>
    fs
      .readdirSync(shared.keysDir)
      .filter(name => !name.startsWith('._'))
      .sort();
}

export async function devicesAndRemoval() {
  await anotherDeviceIsInvited();
  await aMemberIsRemoved();
}

export async function rotatingTheKeys() {
  const versionNow = Math.max(
    ...shared
      .keyFiles()
      .map(name => /^master-(\d+)\.key$/.exec(name)?.[1])
      .filter(Boolean)
      .map(Number),
  );
  const leftover = path.join(shared.keysDir, `master-${versionNow + 1}.key`);
  fs.writeFileSync(leftover, randomBytes(32).toString('hex'), { mode: 0o600 });
  advance(601);
  const withLeftover = await login(shared.authA);
  check(
    'rotation: a key file left by a rotation that died before its commit leaves login working',
    withLeftover.status === 200,
    withLeftover.text,
  );
  fs.rmSync(leftover);
  for (const step of ['locked', 'key-written', 'resealed', 'renamed', 'committed']) {
    const stopped = cliWith({ STUDIO_TEST_STOP: step }, 'noegler', 'roter');
    advance(601);
    const after = await login(shared.authA);
    const whole = cli('logbog', 'tjek');
    check(
      `rotation stopped at ${step}: login works and the Logbog is whole`,
      stopped.signal === 'SIGKILL' && after.status === 200 && whole.code === 0,
      [stopped.code, stopped.signal, after.text, whole.out],
    );
  }
  const finished = cli('noegler', 'roter');
  const finalVersion = /nøgle (\d+)/.exec(finished.out)?.[1];
  advance(601);
  const afterFinish = await login(shared.authA);
  const retired = fs.existsSync(path.join(shared.keysDir, 'udgaaet'))
    ? fs.readdirSync(path.join(shared.keysDir, 'udgaaet'))
    : [];
  check(
    'rotation: after the stops the next rotation finishes and retires every older key',
    finished.code === 0 &&
      afterFinish.status === 200 &&
      cli('logbog', 'tjek').code === 0 &&
      shared.keyFiles().join(',') === `master-${finalVersion}.key,udgaaet` &&
      retired.includes('master-1.key') &&
      !shared.keyFiles().some(name => name.endsWith('.ny')),
    [finished.out + finished.err, shared.keyFiles(), retired],
  );
}
