import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { isRefused, needs, networkCode, proofFrom, serveAt } from '../support/api/endpoint.mjs';
import { inDatabase, rowsOf } from '../support/database.mjs';
import { selfSigned, startMailServer } from '../support/api/mail-server.mjs';
import { emptyFolder } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

needs('php', 'PHP');
const { check, finish } = createSuite();

const SUBJECT = 'Du står på listen. Nyhedsbrevet er i ovnen.';
const OLD = 'test-gammel@example.dk';
const MAILBOX = 'kontakt@ostmedbolle.dk';
const PASSWORD = 'hemmelig';
const NEXT_DAY = 90000;
const MAIL_DAY = 200000;

const data = emptyFolder('newsletter');

/** The list as it looked before names were asked for, with one signup in it. */
const writeOldList = () =>
  inDatabase(data, 'nyhed', database => {
    database.exec(
      'CREATE TABLE tilmeldt (noegle TEXT PRIMARY KEY, email TEXT NOT NULL, tid INTEGER NOT NULL, ' +
        'samtykke TEXT NOT NULL, kode TEXT NOT NULL UNIQUE, sendt INTEGER NOT NULL); ' +
        'CREATE TABLE brugt (nonce TEXT PRIMARY KEY, t INTEGER NOT NULL); ' +
        'CREATE TABLE rl (ip TEXT NOT NULL, t INTEGER NOT NULL); CREATE INDEX rl_ip ON rl (ip, t); ' +
        'PRAGMA user_version = 1;',
    );
    database
      .prepare('INSERT INTO tilmeldt VALUES (?, ?, ?, ?, ?, ?)')
      .run(OLD, OLD, 1764800000, '2026-12-04', 'f'.repeat(48), 1764800000);
  });

/**
 * A server at a later moment, and proofs that are old enough for it. Without mail settings the
 * dev server writes each mail into its data folder; both are named so that nothing is inherited.
 */
const openAt = async (shift, { down = false, mailServer = '' } = {}) => {
  const env = { BMO_POST_NEDE: down ? '1' : '0', BMO_SMTP_TEST: mailServer };
  const client = await serveAt(data, 'nyhedsbrev.php', shift, env);
  const earlier = await serveAt(data, 'nyhedsbrev.php', shift - 10, env);
  const proof = () => proofFrom(earlier);
  const signUp = async (email, { ja = true, navn = 'Frida', given } = {}) =>
    client.post({ action: 'tilmeld', email, ja, navn, ...(given ?? (await proof())) });
  const leave = kode => client.post({ action: 'afmeld', kode });
  return { client, proof, signUp, leave };
};

const rows = () =>
  rowsOf(
    data,
    'nyhed',
    'SELECT noegle, email, tid, samtykke, kode, sendt FROM tilmeldt ' +
      'WHERE noegle != ? ORDER BY tid, noegle',
    OLD,
  );

const rowOf = key => rows().filter(row => row.noegle === key);

const mails = () => {
  const folder = path.join(data, 'post');
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter(file => file.endsWith('.eml'))
    .sort()
    .map(file => readFileSync(path.join(folder, file), 'utf8'));
};

const split = text => {
  const at = text.indexOf('\r\n\r\n');
  return [text.slice(0, at), text.slice(at + 4)];
};

/** The headers of a mail, and its parts by type. */
const readMail = message => {
  const [head, body] = split(message);
  const headers = Object.fromEntries(head.split('\r\n').map(line => line.split(/: (.*)/s, 2)));
  const boundary = /boundary="([^"]+)"/.exec(headers['Content-Type'])[1];
  const parts = body
    .split(`--${boundary}`)
    .filter(part => !['', '--'].includes(part.trim()))
    .map(part => {
      const [partHead, content] = split(part.replace(/^[\r\n]+|[\r\n]+$/g, ''));
      return [/Content-Type: ([^;]+)/.exec(partHead)[1], Buffer.from(content, 'base64').toString()];
    });
  return { headers, parts: Object.fromEntries(parts) };
};

const subjectOf = headers => Buffer.from(headers.Subject.slice(10, -2), 'base64').toString();
const bothParts = parts => same(Object.keys(parts).sort(), ['text/html', 'text/plain']);
const accepted = answer => same(answer, { status: 200, data: { ok: true } });
const notSent = answer => same(answer, { status: 200, data: { ok: true, post: false } });
const badInput = answer => isRefused(answer, 400, 'input');

const refusesBadRequests = async ({ client, proof }) => {
  const start = { action: 'start' };
  const form = { 'Content-Type': 'application/x-www-form-urlencoded' };
  const long = `{"action":"start","x":"${'a'.repeat(5000)}"}`;
  for (const [name, status, answer] of [
    ['GET is refused', 405, client.send('GET')],
    ['a foreign origin is refused', 403, client.post(start, { Origin: 'https://evil.example' })],
    ['a cross-site fetch is refused', 403, client.post(start, { 'Sec-Fetch-Site': 'cross-site' })],
    ['a form post is refused', 403, client.post('action=start', form)],
    ['an oversized body is refused', 400, client.post(long)],
  ])
    check(name, (await answer).status === status, await answer);
  const unknown = await client.post({ action: 'andet' });
  check('an unknown action is refused', badInput(unknown), unknown);
  const started = await client.post(start);
  check(
    'start hands out a challenge',
    started.status === 200 && started.data.bits === 18 && started.data.c?.startsWith('v1.'),
    started,
  );
  const signup = { action: 'tilmeld', navn: 'Frida', email: 'test-a@example.dk', ja: true };
  const young = await client.post({ ...signup, c: started.data.c, n: 0 });
  check('a proof younger than four seconds is refused', isRefused(young, 400, 'tid'), young);
  check('nothing is stored before a valid signup', rows().length === 0);

  const given = await proof();
  const attempt = async (name, more, email = 'test-a@example.dk') => {
    const answer = await client.post({ ...signup, email, ...given, ...more });
    check(name, badInput(answer), answer);
  };
  await attempt('a bad address is refused', {}, 'ikke-en-adresse');
  await attempt('a signup without the yes is refused', { ja: false });
  await attempt('the yes must be a real true', { ja: 'true' });
  await attempt('a header injection is refused', {}, 'test-a@example.dk\r\nBcc: test-b@example.dk');
  for (const address of [
    '"a b"@example.dk',
    '"a>b"@example.dk',
    '"a\\"b"@example.dk',
    '"a"@example.dk',
    '<a@example.dk>',
    'a\tb@example.dk',
    'a@example.dk\n',
  ])
    await attempt(`the address ${JSON.stringify(address)} is refused`, {}, address);
  await attempt('an overlong address is refused', {}, `${'a'.repeat(250)}@example.dk`);
  for (const [what, navn] of [
    ['a signup without a name', undefined],
    ['an empty name', ''],
    ['a name of only spaces', '   '],
    ['a name with digits', 'R2D2'],
    ['a name with markup', '<b>Frida</b>'],
    ['a name over 50 letters', 'A'.repeat(51)],
    ['a name that is not text', ['Frida']],
    ['a name with a null byte', 'Fri\0da'],
    ['a name with a control character', 'Fri\x07da'],
    ['a name that starts with a dash', '-Frida'],
  ])
    await attempt(`${what} is refused`, { navn });
  const unproven = await client.post(signup);
  check('a signup without proof is refused', isRefused(unproven, 400, 'token'), unproven);
  const wrong = await client.post({ ...signup, c: given.c, n: given.n + 1 });
  check('a wrong answer is refused', isRefused(wrong, 400, 'arbejde'), wrong);
  check('refusals store nothing and send nothing', rows().length === 0 && mails().length === 0);
};

const checkPart = (type, text, code) => {
  for (const [promise, kept] of [
    ['says they are signed up', text.includes('Du står nu på listen')],
    [
      'says the newsletter is not connected yet',
      text.includes('ikke koblet til endnu') && text.includes('kommer snart'),
    ],
    ['carries the unsubscribe link', text.includes(`https://ostmedbolle.dk/#afmeld=${code}`)],
    ['links to the privacy policy', text.includes('https://ostmedbolle.dk/#privatliv')],
    [
      'says who sends it',
      text.includes('holdet bag ostmedbolle.dk') && text.includes('ikke Bolle med Ost'),
    ],
    [
      'says the first name is stored but does not carry it',
      text.includes('dit fornavn') && !text.includes('Søren'),
    ],
    ['no em dash, no dot divider', !text.includes('\u2014') && !text.includes(' \u00b7 ')],
  ])
    check(`${type}: ${promise}`, kept);
};

const writesTheConfirmation = code => {
  const written = mails();
  check('one mail is written', written.length === 1, written.length);
  const { headers, parts } = readMail(written[0]);
  check('the mail goes to the typed address', headers.To === 'Test-A@Example.dk', headers.To);
  check(
    'the sender is the site',
    headers.From === `ostmedbolle.dk <${MAILBOX}>` && headers['Reply-To'] === MAILBOX,
    headers,
  );
  check(
    'the subject is one short encoded word',
    headers.Subject.length <= 75 && subjectOf(headers) === SUBJECT,
    headers.Subject,
  );
  check('the mail has a text and an html part', bothParts(parts), Object.keys(parts));
  for (const [type, text] of Object.entries(parts)) checkPart(type, text, code);
  check(
    'the html part loads nothing from outside',
    !/<(img|script|link|iframe)\b/.test(parts['text/html']),
  );
  const mode = file => statSync(path.join(data, file)).mode & 0o777;
  check('the database is private', mode('nyhed.sqlite') === 0o600, mode('nyhed.sqlite'));
  check('the mail folder is private', mode('post') === 0o700, mode('post'));
};

/** Returns the proof it spent and the code for leaving again. */
const storesASignup = async ({ proof, signUp }) => {
  const spent = await proof();
  const answer = await signUp('Test-A@Example.dk', {
    navn: ' Søren \t Ærø-Ågård ',
    given: spent,
  });
  check('a signup is accepted', accepted(answer), answer);
  const version = rowsOf(data, 'nyhed', 'PRAGMA user_version')[0].user_version;
  const nameOf = key =>
    rowsOf(data, 'nyhed', 'SELECT email, navn FROM tilmeldt WHERE noegle = ?', key)[0];
  const old = nameOf(OLD);
  check(
    'the old list is upgraded in place and the old signup is kept without a name',
    version === 2 && old.email === OLD && old.navn === null,
    { version, old },
  );
  const stored = nameOf('test-a@example.dk');
  check('the first name is stored trimmed on one line', stored.navn === 'Søren Ærø-Ågård', stored);
  const all = rows();
  check('one row is stored', all.length === 1, all);
  const [row] = all;
  check(
    'the address is stored as typed with a lower-case key',
    row.email === 'Test-A@Example.dk' && row.noegle === 'test-a@example.dk',
    row,
  );
  check(
    'the consent text version and the time are stored',
    row.samtykke === '2026-12-05b' &&
      Math.abs(row.tid - Date.now() / 1000) < 20 &&
      row.sendt === row.tid,
    row,
  );
  check('the unsubscribe code is 48 hex', /^[0-9a-f]{48}$/.test(row.kode), row.kode);
  const networks = rowsOf(data, 'nyhed', 'SELECT DISTINCT ip FROM rl').map(({ ip }) => ip);
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' });
  check(
    'the code of a network is one for signups only',
    same(networks, [networkCode(data, 'nyhed', today)]),
    networks,
  );
  writesTheConfirmation(row.kode);
  return { spent, code: row.kode };
};

/** Returns the code of the second address, which stays on the list. */
const limitsSignups = async ({ signUp, leave }, { spent, code }) => {
  const reused = await signUp('test-b@example.dk', { given: spent });
  check('a used proof is refused', isRefused(reused, 400, 'token'), reused);
  const again = await signUp('test-a@example.dk');
  check('the same address again answers the same', accepted(again), again);
  check('and stores and sends nothing new', rows().length === 1 && mails().length === 1);

  const malformed = await leave('ikke-en-kode');
  check('a malformed unsubscribe code is refused', badInput(malformed), malformed);
  const unknown = await leave('0'.repeat(48));
  check('an unknown code answers ok', accepted(unknown), unknown);
  check('and removes nobody', rows().length === 1);

  const other = await signUp('test-b@example.dk');
  check(
    'a second address is accepted',
    other.status === 200 && rows().length === 2 && mails().length === 2,
    other,
  );
  const more = [];
  for (let i = 0; i < 7; i++) more.push((await signUp(`test-${i}@example.dk`)).status);
  check(
    'ten signups in an hour from one network pass',
    same(more, Array(7).fill(200)) && rows().length === 9,
    { more, stored: rows().length },
  );
  const eleventh = await signUp('test-x@example.dk', { given: spent });
  check('the eleventh try is refused', isRefused(eleventh, 429, 'rate'), eleventh);
  check('a refused try stores nothing', rows().length === 9 && mails().length === 9);
  const left = await leave(code);
  check('unsubscribing still works when signups are limited', accepted(left), left);
  check('and the address is gone', rowOf('test-a@example.dk').length === 0);
  return rowOf('test-b@example.dk')[0].kode;
};

const triesAgainWhenTheMailFailed = async (nextDay, code) => {
  let before = mails().length;
  const again = await nextDay.signUp('test-b@example.dk');
  check(
    'after a day the same address gets the mail again',
    again.status === 200 && mails().length === before + 1,
    again,
  );
  const [row] = rowOf('test-b@example.dk');
  check('with the same unsubscribe code', row?.kode === code, row);

  const down = await openAt(NEXT_DAY, { down: true });
  before = mails().length;
  const failed = await down.signUp('test-c@example.dk');
  check('a failed mail still signs up and says so', notSent(failed), failed);
  const marked = rowOf('test-c@example.dk');
  check(
    'and is marked for a new try',
    marked.length === 1 && marked[0].sendt === 0 && mails().length === before,
    marked,
  );
  const retried = await nextDay.signUp('test-c@example.dk');
  check('the next try sends the mail', accepted(retried) && mails().length === before + 1, retried);
};

const holdsMailBackOnAFullDay = async ({ signUp, leave }, code) => {
  const now = Math.floor(Date.now() / 1000) + NEXT_DAY;
  inDatabase(data, 'nyhed', database => {
    const insert = database.prepare('INSERT INTO rl (ip, t) VALUES (?, ?)');
    for (let i = 0; i < 300; i++) insert.run(`filler-${i}`, now);
  });
  const before = mails().length;
  const held = await signUp('test-d@example.dk');
  const row = rowOf('test-d@example.dk');
  check(
    'a full day still signs up and holds the mail back',
    notSent(held) && row.length === 1 && row[0].sendt === 0 && mails().length === before,
    { held, row },
  );
  rowsOf(data, 'nyhed', "DELETE FROM rl WHERE ip LIKE 'filler-%'");
  const sent = await signUp('test-d@example.dk');
  check(
    'the mail goes out at the next try, when the day is over',
    accepted(sent) && mails().length === before + 1,
    sent,
  );
  const left = await leave(code);
  check(
    'but unsubscribing still works',
    left.status === 200 && rowOf('test-b@example.dk').length === 0,
    left,
  );
};

const account = (port, more = {}) =>
  JSON.stringify({ vaert: `127.0.0.1:${port}`, bruger: MAILBOX, kode: PASSWORD, ...more });

const accountFile = path.join(data, 'smtp.json');

const deliversThroughTheMailServer = async (site, mail) => {
  const before = mails().length;
  const answer = await site.signUp('test-e@example.dk');
  const row = rowOf('test-e@example.dk');
  const session = mail.sessions.at(-1) ?? {};
  check(
    'smtp: a signup goes out through the mail server',
    accepted(answer) && Boolean(session.data),
    { answer, session },
  );
  check(
    'smtp: the login happens inside TLS with the mailbox',
    session.tls && session.loggedIn && session.user === MAILBOX,
    session,
  );
  check(
    'smtp: the envelope is from the site to the address',
    session.from === `<${MAILBOX}>` && session.to === '<test-e@example.dk>',
    session,
  );
  const { headers, parts } = readMail(session.data);
  check(
    'smtp: the message has a date and an id',
    /^\w{3}, \d/.test(headers.Date) &&
      /^<[0-9a-f]{32}@ostmedbolle\.dk>$/.test(headers['Message-ID']),
    headers,
  );
  check(
    'smtp: to, from and subject are set',
    headers.To === 'test-e@example.dk' &&
      headers.From === `ostmedbolle.dk <${MAILBOX}>` &&
      subjectOf(headers) === SUBJECT,
    headers,
  );
  const link = `https://ostmedbolle.dk/#afmeld=${row[0]?.kode}`;
  check(
    "smtp: both parts carry this address's unsubscribe link",
    row.length === 1 && bothParts(parts) && Object.values(parts).every(text => text.includes(link)),
    Object.keys(parts),
  );
  check('smtp: nothing lands in the local test folder', mails().length === before);
};

const saysSoWhenTheAccountFails = async (site, mail) => {
  writeFileSync(accountFile, account(mail.port, { kode: 'forkert' }));
  const refused = await site.signUp('test-f@example.dk');
  check(
    'smtp: a refused login signs up and says the mail did not go',
    notSent(refused) && mail.sessions.at(-1).data === null,
    refused,
  );
  const row = rowOf('test-f@example.dk');
  check('smtp: and marks the address for a new try', row.length === 1 && row[0].sendt === 0, row);

  const connections = mail.sessions.length;
  for (const [name, text] of [
    ['without a host', JSON.stringify({ bruger: MAILBOX, kode: PASSWORD })],
    ['that is broken', '{'],
    ['that is missing', null],
  ]) {
    if (text === null) rmSync(accountFile);
    else writeFileSync(accountFile, text);
    rowsOf(data, 'nyhed', "DELETE FROM tilmeldt WHERE noegle = 'test-g@example.dk'");
    const answer = await site.signUp('test-g@example.dk');
    check(
      `smtp: with an account ${name} the mail counts as not sent`,
      notSent(answer) && mail.sessions.length === connections,
      answer,
    );
  }
};

const speaksOnlyWithATrustedServer = async () => {
  const mail = await startMailServer(local, PASSWORD);
  writeFileSync(accountFile, account(mail.port));
  const trusting = await openAt(MAIL_DAY, { mailServer: `|${local.certificate}` });
  await deliversThroughTheMailServer(trusting, mail);
  await saysSoWhenTheAccountFails(trusting, mail);

  writeFileSync(accountFile, account(mail.port));
  const wary = await openAt(MAIL_DAY, { mailServer: `|${selfSigned().certificate}` });
  const connections = mail.sessions.length;
  const distrusted = await wary.signUp('test-g@example.dk');
  check(
    'smtp: a server with a certificate we do not trust gets no login',
    notSent(distrusted) && mail.sessions.slice(connections).every(one => one.user === null),
    { distrusted, sessions: mail.sessions.slice(connections) },
  );

  mail.stop();
  const unreachable = await trusting.signUp('test-h@example.dk');
  check(
    'smtp: an unreachable server still signs up and says so',
    notSent(unreachable),
    unreachable,
  );
};

const local = selfSigned();
writeOldList();
const today = await openAt(0);
await refusesBadRequests(today);
const signup = await storesASignup(today);
const staying = await limitsSignups(today, signup);
const nextDay = await openAt(NEXT_DAY);
await triesAgainWhenTheMailFailed(nextDay, staying);
await holdsMailBackOnAFullDay(nextDay, staying);
await speaksOnlyWithATrustedServer();
finish();
