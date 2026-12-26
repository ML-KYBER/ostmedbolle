import { randomBytes } from 'node:crypto';
import { b64u } from '../../support/studio-authenticator.mjs';
import {
  check,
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
  check(
    'ind-slut: 5 per 10 minutes per passkey',
    shared.perPasskey.slice(0, 5).every(item => item.status === 200) &&
      shared.perPasskey[5].status === 429 &&
      shared.perPasskey[5].json.fejl === 'ofte',
    shared.perPasskey.map(item => item.status),
  );
  const otherKey = await login(shared.authB);
  check('the passkey limit leaves other passkeys alone', otherKey.status === 200, otherKey.text);

  freshWindow();
  const junk = [];
  for (let i = 0; i < 6; i++)
    junk.push(
      await request('ind-slut', {
        body: { svar: { rawId: b64u(shared.authA.credentialId) } },
        via: otherAddress,
      }),
    );
  check(
    'passkey limit: credential-id junk from another address is counted there',
    junk.slice(0, 5).every(item => failure(item, 422, 'ugyldig')) && junk[5].status === 429,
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
  for (let i = 0; i < 11; i++)
    ownStarts.push(await request('trin-start', { cookie: despiteJunk.cookie }));
  check(
    'trin-start: 10 per 10 minutes per session, not per address',
    ownStarts.slice(0, 9).every(item => item.status === 200) &&
      ownStarts[9].status === 429 &&
      ownStarts[10].status === 429,
    ownStarts.map(item => item.status),
  );
  const secondSession = await login(shared.authB);
  const secondStart = await request('trin-start', { cookie: secondSession.cookie });
  check(
    'trin-start: another session on the same address still starts',
    secondStart.status === 200,
    secondStart.text,
  );
  freshWindow();
  const junkSession = await login(shared.authA);
  const linesBefore = refusalLines();
  const junkSteps = [];
  for (let i = 0; i < 12; i++)
    junkSteps.push(
      await request('trin-slut', {
        cookie: junkSession.cookie,
        body: { svar: { rawId: b64u(randomBytes(16)) } },
      }),
    );
  const linesAfter = refusalLines();
  check(
    'trin-slut: 10 per 10 minutes per session',
    junkSteps.slice(0, 10).every(item => failure(item, 422, 'ugyldig')) &&
      junkSteps.slice(10).every(item => item.status === 429),
    junkSteps.map(item => item.status),
  );
  check(
    'trin-slut: junk posts write at most 10 Logbog lines',
    linesAfter - linesBefore === 10,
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
