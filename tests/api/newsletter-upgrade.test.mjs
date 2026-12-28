import { existsSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { createClient, needs, proofFrom } from '../support/api/endpoint.mjs';
import { inDatabase, rowsOf } from '../support/database.mjs';
import { emptyFolder, serve } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

needs('php', 'PHP');
const { check, finish } = createSuite();

const THREE_DAYS = 3 * 86400;
const data = emptyFolder('newsletter-upgrade');
const now = Math.floor(Date.now() / 1000);

/** The list as the site made it until 28 December 2026: everybody in it counted at once. */
const BEFORE = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS tilmeldt (
                noegle TEXT PRIMARY KEY,
                email TEXT NOT NULL,
                tid INTEGER NOT NULL,
                samtykke TEXT NOT NULL,
                kode TEXT NOT NULL UNIQUE,
                sendt INTEGER NOT NULL,
                navn TEXT
            );
  CREATE TABLE IF NOT EXISTS brugt (nonce TEXT PRIMARY KEY, t INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS rl (ip TEXT NOT NULL, t INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS rl_ip ON rl (ip, t);
  PRAGMA user_version = 2;
`;
const person = (email, tid, samtykke, letter, sendt, navn) => ({
  noegle: email.toLowerCase(),
  email,
  tid,
  samtykke,
  kode: letter.repeat(48),
  sendt,
  navn,
});
const PEOPLE = [
  person('gammel@example.dk', 1764800000, '2026-12-04', 'a', 1764800000, null),
  person('Frida@Example.dk', now - 30 * 86400, '2026-12-05b', 'b', now - 30 * 86400, 'Frida'),
  // Her mail never went out.
  person('ida+brev@example.dk', now - 60, '2026-12-05b', 'c', 0, 'Søren Ærø-Ågård'),
];

inDatabase(data, 'nyhed', database => {
  database.exec(BEFORE);
  const add = database.prepare('INSERT INTO tilmeldt VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const one of PEOPLE) add.run(...Object.values(one));
  database.prepare('INSERT INTO brugt VALUES (?, ?)').run('0123456789abcdef', now - 60);
  database.prepare('INSERT INTO rl VALUES (?, ?)').run('f'.repeat(32), now - 60);
});

const openAt = async shift => {
  const env = { BMO_DATA: data, BMO_FORSKYD: String(shift), BMO_POST_NEDE: '0', BMO_SMTP_TEST: '' };
  const { address } = await serve({ env });
  return createClient(address, 'nyhedsbrev.php');
};
const plain = rows => rows.map(row => ({ ...row }));
const all = table => plain(rowsOf(data, 'nyhed', `SELECT * FROM ${table} ORDER BY rowid`));
const everything = () => ({
  version: rowsOf(data, 'nyhed', 'PRAGMA user_version')[0].user_version,
  shape: plain(rowsOf(data, 'nyhed', 'SELECT name, sql FROM sqlite_master ORDER BY name')),
  rows: ['tilmeldt', 'venter', 'brugt', 'rl'].map(all),
});
const noMail = () => !existsSync(path.join(data, 'post'));
const accepted = answer => same(answer, { status: 200, data: { ok: true } });
const leave = (client, kode) => client.post({ action: 'afmeld', kode });
const NOBODY = '0'.repeat(48);
const carried = PEOPLE.map(one => ({ ...one, bevis: null }));

const first = await openAt(0);
const opened = await leave(first, NOBODY);
const after = everything();
check('the new code opens the list', accepted(opened) && after.version === 3, opened);
check('everybody is still on it, field for field', same(after.rows[0], carried), after.rows[0]);
check('nobody has to confirm again', after.rows[1].length === 0, after.rows[1]);
check(
  'used proofs and the counts of the limits are kept',
  after.rows[2].length === 1 && after.rows[3].length === 1,
  after.rows,
);
check('and no mail goes out', noMail());

const second = await openAt(0);
await leave(second, NOBODY);
check('a second open changes nothing', same(everything(), after), everything());

const earlier = await openAt(-10);
for (const { email, navn } of PEOPLE) {
  const proof = await proofFrom(earlier);
  const signup = { action: 'tilmeld', email, navn: navn ?? 'Frida', ja: true, ...proof };
  const again = await second.post(signup);
  check(`${email} counts as listed when it signs up again`, accepted(again), again);
}
check('which sends nothing', noMail() && all('venter').length === 0, all('venter'));

const later = await openAt(THREE_DAYS);
await leave(later, NOBODY);
check('nobody is cleared away after two days', same(all('tilmeldt'), carried), all('tilmeldt'));

for (const [index, { email, kode }] of PEOPLE.entries()) {
  const left = await leave(later, kode);
  check(
    `the unsubscribe link of ${email} still works, for that address alone`,
    accepted(left) && same(all('tilmeldt'), carried.slice(index + 1)),
    all('tilmeldt'),
  );
}
finish();
