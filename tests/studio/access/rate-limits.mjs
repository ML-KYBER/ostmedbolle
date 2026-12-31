import { randomBytes } from 'node:crypto';
import { b64u } from '../../support/studio/authenticator.mjs';
import {
  check,
  cli,
  failure,
  freshWindow,
  invite,
  login,
  otherAddress,
  refusalLines,
  request,
  sessionRows,
  shared,
  stepUp,
} from './common.mjs';

async function loginAndStepUpAreLimited() {
  // The command shows a hundred lines, and the loops here write more than that.
  shared.logBeforeLimits = cli('logbog', 'vis', '100').out;
  check(
    'passkey limit: 20 per 10 minutes, a login and its step-ups together',
    shared.perPasskey.slice(0, 20).every(item => item.status === 200) &&
      shared.perPasskey[20].status === 429 &&
      shared.perPasskey[20].json.fejl === 'ofte',
    shared.perPasskey.map(item => item.status),
  );
  const otherKey = await login(shared.authB);
  check('the passkey limit leaves other passkeys alone', otherKey.status === 200, otherKey.text);

  freshWindow();
  const junk = [];
  for (let i = 0; i < 11; i++)
    junk.push(
      await request('ind-slut', {
        body: { svar: { rawId: b64u(shared.authA.credentialId) } },
        via: otherAddress,
      }),
    );
  check(
    'ind-slut: credential-id junk from another address is stopped there after 10',
    junk.slice(0, 10).every(item => failure(item, 422, 'ugyldig')) && junk[10].status === 429,
    junk.map(item => item.status),
  );
  const despiteJunk = await login(shared.authA);
  check(
    'passkey limit: junk from another address leaves the login of that passkey alone',
    despiteJunk.status === 200,
    despiteJunk.text,
  );
  const stepDespiteJunk = despiteJunk.cookie
    ? await stepUp(shared.authA, despiteJunk.cookie)
    : despiteJunk;
  check('passkey limit: and its step-up', stepDespiteJunk.status === 200, stepDespiteJunk.text);
  const anonymousStarts = [];
  for (let i = 0; i < 11; i++) anonymousStarts.push(await request('trin-start'));
  check(
    'trin-start: posts without a cookie are 401 and use no budget',
    anonymousStarts.every(item => failure(item, 401, 'ind')),
    anonymousStarts.map(item => item.status),
  );
  const ownStarts = [];
  const body = { handling: 'ret' };
  for (let i = 0; i < 31; i++)
    ownStarts.push(await request('trin-start', { cookie: despiteJunk.cookie, body }));
  check(
    'trin-start: 30 per 10 minutes per session, not per address',
    ownStarts.slice(0, 29).every(item => item.status === 200) &&
      ownStarts.slice(29).every(item => item.status === 429),
    ownStarts.map(item => item.status),
  );
  const secondSession = await login(shared.authB);
  const secondStart = await request('trin-start', { cookie: secondSession.cookie, body });
  check(
    'trin-start: another session on the same address still starts',
    secondStart.status === 200,
    secondStart.text,
  );
  freshWindow();
  const junkSession = await login(shared.authA);
  const linesBefore = refusalLines();
  const junkSteps = [];
  for (let i = 0; i < 32; i++)
    junkSteps.push(
      await request('trin-slut', {
        cookie: junkSession.cookie,
        body: { svar: { rawId: b64u(randomBytes(16)) }, handling: 'ret' },
      }),
    );
  const linesAfter = refusalLines();
  check(
    'trin-slut: 30 per 10 minutes per session',
    junkSteps.slice(0, 30).every(item => failure(item, 422, 'ugyldig')) &&
      junkSteps.slice(30).every(item => item.status === 429),
    junkSteps.map(item => item.status),
  );
  check(
    'trin-slut: junk posts write at most 30 Logbog lines',
    linesAfter - linesBefore === 30,
    linesAfter - linesBefore,
  );
  shared.writer = await login(shared.authB);
  shared.writes = [];
  for (let i = 0; i < 301; i++)
    shared.writes.push(
      (await request('test-trin', { cookie: shared.writer.cookie, body: { tal: i } })).status,
    );
  shared.otherWriter = await request('test-trin', { cookie: junkSession.cookie, body: { tal: 1 } });
}

async function writesAndInvitesAreLimited() {
  check(
    'writes: 300 per 5 minutes per session',
    shared.writes.slice(0, 300).every(status => status === 200) && shared.writes[300] === 429,
    shared.writes.filter(status => status !== 200).length,
  );
  check(
    'writes: another session still writes',
    shared.otherWriter.status === 200,
    shared.otherWriter.text,
  );
  for (let i = 0; i < 4; i++)
    await request('test-trin', { cookie: shared.writer.cookie, body: { tal: i } });
  const sessionsBefore = sessionRows();
  const floodedOut = await request('ud', { cookie: shared.writer.cookie });
  check(
    'writes: after 305 posts on one session ud answers 200 with Clear-Site-Data',
    floodedOut.status === 200 &&
      floodedOut.headers['clear-site-data'] === '"cache", "cookies", "storage"',
    floodedOut.text,
  );
  check(
    'writes: and the session row is gone',
    sessionRows() === sessionsBefore - 1 &&
      (await request('test-ind', { method: 'GET', cookie: shared.writer.cookie })).status === 401,
    sessionRows(),
  );
  freshWindow();
  const invites = [];
  for (let i = 0; i < 11; i++)
    invites.push(await request('invit-se', { body: { kode: b64u(randomBytes(32)) } }));
  check(
    'invit-se: 10 per hour per client',
    invites.slice(0, 10).every(item => item.status === 404) &&
      invites[10].status === 429 &&
      invites[10].json.vent > 0,
  );
  const starts = [];
  for (let i = 0; i < 11; i++)
    starts.push(await request('opret-start', { body: { kode: b64u(randomBytes(32)) } }));
  check(
    'opret-start: 10 per hour per client',
    starts.slice(0, 10).every(item => item.status === 404) && starts[10].status === 429,
  );

  freshWindow();
  shared.keepA = await login(shared.authA);
  shared.keepB = await login(shared.authB);
  shared.device = invite('inviter-enhed', 'Test A');
  shared.deviceStart = await request('opret-start', { body: { kode: shared.device.code } });
  shared.excluded = shared.deviceStart.json?.valg?.excludeCredentials ?? [];
}

export async function limitingAttempts() {
  await loginAndStepUpAreLimited();
  await writesAndInvitesAreLimited();
}
