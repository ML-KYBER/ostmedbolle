import { hash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import {
  createClient,
  isRefused,
  needs,
  networkCode,
  proofFrom,
} from '../support/api/endpoint.mjs';
import { inDatabase, rowsOf } from '../support/database.mjs';
import { selfSigned, startMailServer } from '../support/api/mail-server.mjs';
import { emptyFolder, serve } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

needs('php', 'PHP');
const { check, finish } = createSuite();

const SUBJECT = 'Bekræft din tilmelding til nyhedsbrevet';
const LINK = 'https://ostmedbolle.dk/api/nyhedsbrev.php?bekraeft=';
const OLD = 'test-gammel@example.dk';
const MAILBOX = 'kontakt@ostmedbolle.dk';
const PASSWORD = 'hemmelig';
const NEXT_DAY = 90000;
const TWO_DAYS = 172800;
const MAIL_DAY = 300000;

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
  const log = [];
  const start = async seconds => {
    const env = { BMO_DATA: data, BMO_FORSKYD: String(seconds) };
    const { address } = await serve({
      env: { ...env, BMO_POST_NEDE: down ? '1' : '0', BMO_SMTP_TEST: mailServer },
      onError: text => log.push(String(text)),
    });
    return { address, client: createClient(address, 'nyhedsbrev.php') };
  };
  const { address, client } = await start(shift);
  const earlier = await start(shift - 10);
  const proof = () => proofFrom(earlier.client);
  const signUp = async (email, { ja = true, navn = 'Frida', given } = {}) =>
    client.post({ action: 'tilmeld', email, ja, navn, ...(given ?? (await proof())) });
  const leave = kode => client.post({ action: 'afmeld', kode });
  /** Follows the link of a mail, or presses the button on its page the way a plain form does. */
  const link = async (token, method = 'GET', query = `bekraeft=${token}`) => {
    const response = await fetch(`${address}/api/nyhedsbrev.php?${query}`, {
      method,
      body: method === 'POST' ? new URLSearchParams() : undefined,
    });
    const heading = html => /<h1>(.*)<\/h1>/.exec(html)?.[1];
    const html = await response.text();
    return { status: response.status, headers: response.headers, html, heading: heading(html) };
  };
  return { client, proof, signUp, leave, link, press: token => link(token, 'POST'), log };
};

const listed = () =>
  rowsOf(data, 'nyhed', 'SELECT * FROM tilmeldt WHERE noegle != ? ORDER BY tid, noegle', OLD);
const waiting = () =>
  rowsOf(data, 'nyhed', 'SELECT * FROM venter ORDER BY tid, rowid').map(row => ({ ...row }));
const waitsFor = email => waiting().filter(row => row.email === email).length === 1;
const version = () => rowsOf(data, 'nyhed', 'PRAGMA user_version')[0].user_version;
const untouched = () => listed().length === 0 && waiting().length === 0;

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
const tokenIn = text => /\?bekraeft=([0-9a-f]+)/.exec(text)?.[1];
const newestToken = () => tokenIn(readMail(mails().at(-1)).parts['text/plain']);
const mailsTo = address => mails().filter(mail => mail.includes(`To: ${address}\r\n`));
const tokenFor = address => tokenIn(readMail(mailsTo(address).at(-1)).parts['text/plain']);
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
  check('nothing is stored before a valid signup', untouched());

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
  check('refusals store nothing and send nothing', untouched() && mails().length === 0);
};

const checkPart = (type, text, token) => {
  for (const [promise, kept] of [
    ['says why it came', text.includes('er skrevet op til nyhedsbrevet på ostmedbolle.dk')],
    ['carries the link to confirm with', text.includes(LINK + token)],
    [
      'says what happens to somebody who does nothing',
      text.includes('48 timer') && text.includes('Gør du ingenting, kommer du ikke på listen'),
    ],
    [
      'says who sends it',
      text.includes('holdet bag ostmedbolle.dk') && text.includes('ikke Bolle med Ost'),
    ],
    ['does not carry the name', !text.includes('Søren')],
    ['advertises nothing', !/anmeldelser|Bollekortet|Folkets/.test(text)],
    ['no em dash, no dot divider', !text.includes('\u2014') && !text.includes(' \u00b7 ')],
  ])
    check(`${type}: ${promise}`, kept);
};

const writesTheConfirmation = token => {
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
  for (const [type, text] of Object.entries(parts)) checkPart(type, text, token);
  check(
    'the html part loads nothing from outside',
    !/<(img|script|link|iframe)\b/.test(parts['text/html']),
  );
  const mode = file => statSync(path.join(data, file)).mode & 0o777;
  check('the database is private', mode('nyhed.sqlite') === 0o600, mode('nyhed.sqlite'));
  check('the mail folder is private', mode('post') === 0o700, mode('post'));
};

const carriesTheOldListOver = () => {
  const old = rowsOf(data, 'nyhed', 'SELECT * FROM tilmeldt WHERE noegle = ?', OLD);
  const kept = {
    noegle: OLD,
    email: OLD,
    tid: 1764800000,
    samtykke: '2026-12-04',
    kode: 'f'.repeat(48),
    sendt: 1764800000,
    navn: null,
    bevis: null,
  };
  check(
    'a list from before is upgraded once, and who was on it stays on it',
    version() === 3 && old.length === 1 && same({ ...old[0] }, kept),
    { version: version(), old },
  );
};

/** Returns the proof it spent and what the link in the mail carries. */
const waitsForTheOwner = async ({ proof, signUp }) => {
  const spent = await proof();
  const answer = await signUp('Test-A@Example.dk', {
    navn: ' Søren \t Ærø-Ågård ',
    given: spent,
  });
  check('a signup is accepted', accepted(answer), answer);
  carriesTheOldListOver();
  check('a signup is not on the list', listed().length === 0, listed());
  const [row, ...others] = waiting();
  check('it waits, with the address as typed', others.length === 0 && row.email, row);
  check('one mailbox waits once', row.postkasse === 'test-a@example.dk', row);
  check('the first name is stored trimmed on one line', row.navn === 'Søren Ærø-Ågård', row);
  check(
    'the consent text version and the time are stored',
    row.samtykke === '2026-12-28' && Math.abs(row.tid - Date.now() / 1000) < 20,
    row,
  );
  const token = newestToken();
  check('the link carries 192 random bits', /^[0-9a-f]{48}$/.test(token), token);
  check('the database has the hash of it', row.bevis === hash('sha256', token), row);
  const files = readdirSync(data).filter(file => file.startsWith('nyhed.sqlite'));
  check(
    'and never the link itself',
    files.every(file => !readFileSync(path.join(data, file)).includes(token)),
    files,
  );
  const networks = rowsOf(data, 'nyhed', 'SELECT DISTINCT ip FROM rl').map(({ ip }) => ip);
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' });
  check(
    'the code of a network is one for signups only',
    same(networks, [networkCode(data, 'nyhed', today)]),
    networks,
  );
  writesTheConfirmation(token);
  return { spent, token };
};

const checkPage = (name, page, status, heading) => {
  check(`${name}: answers ${status}`, page.status === status, page.status);
  check(`${name}: says so`, page.heading === heading, page.heading);
  check(
    `${name}: a page that is not kept and not cached`,
    /^text\/html/.test(page.headers.get('content-type')) &&
      page.headers.get('cache-control') === 'no-store',
  );
  check(
    `${name}: nothing the content policy refuses`,
    !/<script|<style|\sstyle=|\son\w+=/.test(page.html),
    page.html,
  );
};

/** Returns the code for leaving again. */
const confirmsOnThePress = async ({ link, press }, token) => {
  const before = waiting();
  checkPage('opening the link', await link(token), 200, 'Vil du have nyhedsbrevet?');
  const again = await link(token);
  await link(token, 'HEAD');
  check(
    'a link that is opened, however often, confirms nothing',
    again.status === 200 && listed().length === 0 && same(waiting(), before),
  );
  check(
    'the page has a form that works without a script',
    again.html.includes(`<form method="post" action="/api/nyhedsbrev.php?bekraeft=${token}">`),
  );

  const pressed = await press(token);
  checkPage('the press', pressed, 200, 'Du står på listen');
  const [row, ...others] = listed();
  check(
    'the press moves the signup to the list',
    others.length === 0 && waiting().length === 0 && row?.noegle === 'test-a@example.dk',
    { row, waiting: waiting() },
  );
  check(
    'with everything it said, and the time of both',
    row.email === before[0].email &&
      row.navn === before[0].navn &&
      row.samtykke === before[0].samtykke &&
      row.sendt === before[0].tid &&
      row.tid >= before[0].tid,
    row,
  );
  check('the unsubscribe code is 48 hex', /^[0-9a-f]{48}$/.test(row.kode), row.kode);
  check('and is not the link', row.kode !== token);
  const leaving = `<a href="/#afmeld=${row.kode}">`;
  check('the page has the way off the list again', pressed.html.includes(leaving), pressed.html);

  const second = await press(token);
  checkPage('a second press', second, 410, 'Linket er brugt');
  const reopened = await link(token);
  checkPage('a used link', reopened, 410, 'Linket er brugt');
  check('has the way off the list too', reopened.html.includes(leaving), reopened.html);
  check('and changes nothing', same(listed(), [row]) && waiting().length === 0);
  return row.kode;
};

const refusesOtherLinks = async ({ link, press }) => {
  const OLD_LINK = 'Linket virker ikke længere';
  checkPage('an unknown link', await link('0'.repeat(48)), 410, OLD_LINK);
  checkPage('a press on it', await press('0'.repeat(48)), 410, OLD_LINK);
  checkPage('a cut link', await link('abc'), 410, OLD_LINK);
  checkPage('a list for a link', await link('', 'GET', 'bekraeft[]=a'), 410, OLD_LINK);
  const markup = await link(encodeURIComponent('"><b>'));
  check('nothing from the address gets into the page', !markup.html.includes('<b>'), markup.html);
  check('no other link confirms anybody', listed().length === 1);
};

const answersTheSame = async ({ signUp }) => {
  const known = await signUp('test-a@example.dk');
  const fresh = await signUp('test-b@example.dk');
  const pending = await signUp('test-b@example.dk');
  const alias = await signUp('Test-B+1@example.dk');
  check(
    'the form hears the same for a new, a waiting and a listed address',
    [known, fresh, pending, alias].every(accepted),
    { known, fresh, pending, alias },
  );
  check('who is on the list gets no mail', mailsTo('test-a@example.dk').length === 0);
  check(
    'who waits gets no second one, and an alias is the same mailbox',
    mails().length === 2 && waiting().length === 1 && listed().length === 1,
    { mails: mails().length, waiting: waiting() },
  );
};

const limitsSignups = async ({ signUp, leave }, { spent, code }) => {
  const reused = await signUp('test-c@example.dk', { given: spent });
  check('a used proof is refused', isRefused(reused, 400, 'token'), reused);
  const more = [];
  for (let i = 0; i < 5; i++) more.push((await signUp(`test-${i}@example.dk`)).status);
  check(
    'ten signups in an hour from one network pass',
    same(more, Array(5).fill(200)) && waiting().length === 6,
    { more, stored: waiting().length },
  );
  const eleventh = await signUp('test-x@example.dk', { given: spent });
  check('the eleventh try is refused', isRefused(eleventh, 429, 'rate'), eleventh);
  check('a refused try stores nothing', waiting().length === 6 && mails().length === 7);

  const malformed = await leave('ikke-en-kode');
  check('a malformed unsubscribe code is refused', badInput(malformed), malformed);
  const unknown = await leave('0'.repeat(48));
  check('an unknown code answers ok', accepted(unknown), unknown);
  check('and removes nobody', listed().length === 1);
  const left = await leave(code);
  check('unsubscribing still works when signups are limited', accepted(left), left);
  check('and the address is gone', listed().length === 0);
};

const goneAfterSigningOff = async ({ link }, token) =>
  checkPage('its link', await link(token), 410, 'Linket virker ikke længere');

const sendsAgainTheNextDay = async nextDay => {
  const first = tokenFor('test-b@example.dk');
  const again = await nextDay.signUp('test-b@example.dk');
  const second = tokenFor('test-b@example.dk');
  check(
    'after a day an address that waits gets a new mail',
    accepted(again) && mailsTo('test-b@example.dk').length === 2 && first !== second,
    again,
  );
  check('and still waits once', waitsFor('test-b@example.dk') && waiting().length === 6);
  checkPage('the older mail', await nextDay.link(first), 410, 'Linket virker ikke længere');
  checkPage('the newer mail', await nextDay.link(second), 200, 'Vil du have nyhedsbrevet?');

  const down = await openAt(NEXT_DAY, { down: true });
  const failed = await down.signUp('test-c@example.dk');
  check('a mail that fails answers the same', accepted(failed), failed);
  check('and leaves nobody waiting for it', !waitsFor('test-c@example.dk'));
  const lines = down.log.join('').match(/ostmedbolle: .*/g) ?? [];
  check(
    'the log says so, without the address',
    lines.length === 1 && lines[0].includes('mail was not sent') && !lines[0].includes('test-c'),
    lines,
  );
  const retried = await nextDay.signUp('test-c@example.dk');
  check(
    'the next try sends the mail',
    accepted(retried) && mailsTo('test-c@example.dk').length === 1,
    retried,
  );
};

const refusesEverybodyOnAFullDay = async ({ signUp, press, leave }) => {
  const now = Math.floor(Date.now() / 1000) + NEXT_DAY;
  inDatabase(data, 'nyhed', database => {
    const insert = database.prepare('INSERT INTO rl (ip, t) VALUES (?, ?)');
    for (let i = 0; i < 300; i++) insert.run(`filler-${i}`, now);
  });
  const before = mails().length;
  const answers = [];
  for (const email of [OLD, 'test-c@example.dk', 'test-d@example.dk'])
    answers.push(await signUp(email));
  check(
    'a full day refuses a listed, a waiting and a new address alike',
    answers.every(answer => isRefused(answer, 429, 'post')),
    answers,
  );
  check(
    'and stores and sends nothing',
    !waitsFor('test-d@example.dk') && mails().length === before,
  );
  const pressed = await press(tokenFor('test-c@example.dk'));
  check('but confirming still works', pressed.status === 200 && listed().length === 1, pressed);
  const left = await leave(listed()[0].kode);
  check('and so does unsubscribing', accepted(left) && listed().length === 0, left);
  rowsOf(data, 'nyhed', "DELETE FROM rl WHERE ip LIKE 'filler-%'");
  const sent = await signUp('test-d@example.dk');
  check('the mail goes out when the day is over', mails().length === before + 1, sent);
};

const forgetsAfterTwoDays = async () => {
  const token = tokenFor('test-0@example.dk');
  const early = await openAt(TWO_DAYS - 120);
  const kept = await early.link(token);
  check(
    'a link holds for two days',
    kept.status === 200 && waitsFor('test-0@example.dk'),
    kept.heading,
  );
  const late = await openAt(TWO_DAYS + 5);
  checkPage('a press after two days', await late.press(token), 410, 'Linket virker ikke længere');
  const left = waiting().map(row => row.email);
  check(
    'by then name and address are gone, and only younger ones wait',
    same(left, ['test-b@example.dk', 'test-d@example.dk']) && listed().length === 0,
    left,
  );
  carriesTheOldListOver();
};

const account = (port, more = {}) =>
  JSON.stringify({ vaert: `127.0.0.1:${port}`, bruger: MAILBOX, kode: PASSWORD, ...more });

const accountFile = path.join(data, 'smtp.json');

const deliversThroughTheMailServer = async (site, mail) => {
  const before = mails().length;
  const answer = await site.signUp('test-e@example.dk');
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
  const [row] = waiting().filter(({ email }) => email === 'test-e@example.dk');
  const tokens = Object.values(parts).map(tokenIn);
  check(
    'smtp: both parts carry the link of this address',
    bothParts(parts) && tokens.every(token => hash('sha256', token) === row?.bevis),
    tokens,
  );
  check('smtp: nothing lands in the local test folder', mails().length === before);
};

const saysSoWhenTheAccountFails = async (site, mail) => {
  writeFileSync(accountFile, account(mail.port, { kode: 'forkert' }));
  const refused = await site.signUp('test-f@example.dk');
  check(
    'smtp: a refused login answers the same and leaves nobody waiting',
    accepted(refused) && mail.sessions.at(-1).data === null && !waitsFor('test-f@example.dk'),
    refused,
  );

  const connections = mail.sessions.length;
  for (const [name, text] of [
    ['without a host', JSON.stringify({ bruger: MAILBOX, kode: PASSWORD })],
    ['that is broken', '{'],
    ['that is missing', null],
  ]) {
    if (text === null) rmSync(accountFile);
    else writeFileSync(accountFile, text);
    const answer = await site.signUp('test-g@example.dk');
    check(
      `smtp: with an account ${name} the mail counts as not sent`,
      accepted(answer) && mail.sessions.length === connections && !waitsFor('test-g@example.dk'),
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
    !waitsFor('test-g@example.dk') &&
      mail.sessions.length > connections &&
      mail.sessions.slice(connections).every(one => one.user === null),
    { distrusted, sessions: mail.sessions.slice(connections) },
  );

  mail.stop();
  const unreachable = await trusting.signUp('test-h@example.dk');
  check(
    'smtp: an unreachable server answers the same and leaves nobody waiting',
    accepted(unreachable) && !waitsFor('test-h@example.dk'),
    unreachable,
  );
};

const local = selfSigned();
writeOldList();
const today = await openAt(0);
await refusesBadRequests(today);
const { spent, token } = await waitsForTheOwner(today);
const code = await confirmsOnThePress(today, token);
await refusesOtherLinks(today);
await answersTheSame(today);
await limitsSignups(today, { spent, code });
await goneAfterSigningOff(today, token);
const nextDay = await openAt(NEXT_DAY);
await sendsAgainTheNextDay(nextDay);
await refusesEverybodyOnAFullDay(nextDay);
await forgetsAfterTwoDays();
await speaksOnlyWithATrustedServer();
finish();
