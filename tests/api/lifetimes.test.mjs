import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createClient, needs, serveAt } from '../support/api/endpoint.mjs';
import { inDatabase, rowsOf } from '../support/database.mjs';
import { ROOT } from '../support/paths.mjs';
import { emptyFolder, serve } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

needs('php', 'PHP');
const { check, begin, finish } = createSuite();

const many = (count, make) => Array.from({ length: count }, (_, i) => make(i));

const openSite = async name => {
  const data = emptyFolder(name);
  let log = '';
  const onError = text => (log += text);
  const { address } = await serve({ env: { BMO_DATA: data }, workers: 8, onError });
  return {
    data,
    ask: endpoint => createClient(address, endpoint).get(),
    failures: () => log.split('\n').filter(line => line.includes('ostmedbolle: ')),
  };
};

/** Whether the text can be read in the files of a database, deleted or not. */
const canBeRead = (data, name, text) =>
  readdirSync(data)
    .filter(file => file.startsWith(`${name}.sqlite`))
    .some(file => readFileSync(path.join(data, file)).includes(text));

const cleansTheFileOnce = async () => {
  begin('a file from before');
  const { data, ask, failures } = await openSite('lifetimes-file');
  await ask('score.php');
  const add = (db, from, count) => {
    const insert = db.prepare(
      'INSERT INTO navne (fold, navn, kode, oprettet, sidst) VALUES (?, ?, ?, 1, 1)',
    );
    for (let i = from; i < from + count; i++) insert.run(`fold${i}`, `Kendt${i}x`, 'k');
  };
  inDatabase(data, 'navne', db => {
    db.exec('PRAGMA secure_delete = OFF; PRAGMA application_id = 0; BEGIN');
    add(db, 0, 5000);
    db.exec("DELETE FROM navne WHERE fold <> 'fold7'; COMMIT");
  });
  check('holds what was deleted', canBeRead(data, 'navne', 'Kendt4321x'));

  const answers = await Promise.all(many(16, () => ask('score.php')));
  check(
    '16 at the same time get their answer',
    answers.every(({ status }) => status === 200),
    answers.map(({ status }) => status),
  );
  check('nothing went wrong', failures().length === 0, failures());
  check('what was deleted is gone', !canBeRead(data, 'navne', 'Kendt4321x'));
  const kept = rowsOf(data, 'navne', 'SELECT navn FROM navne');
  check('what was not deleted is still there', kept.length === 1 && kept[0].navn === 'Kendt7x');
  check(
    'the file is marked',
    rowsOf(data, 'navne', 'PRAGMA application_id')[0].application_id === 1,
  );
};

const DAY = 86400;
const seconds = (...moment) => Date.UTC(...moment) / 1000;
/** Noon in the middle of a month, and a moment after the vote of that month has closed. */
const NOON = seconds(2027, 0, 15, 11);
const CLOSED = seconds(2027, 0, 31, 19, 1);

const STATISTICS =
  'require "studio/app/config.php"; require "studio/app/stats.php"; stats_db(true);';

const NEWSLETTER = 'require "site/api/lib/newsletter.php"; newsletter_database();';

const score = (n, s, d) => ({ n, s, d, t: 1 });
const CONSENT = { id: 'visitor_visitor_visito', valg: 'ja', v: 1 };

/** The site at a moment, with its files made by the endpoints and Studio themselves. */
const openSiteAt = async (name, moment) => {
  const data = emptyFolder(name);
  const env = { ...process.env, BMO_DATA: data };
  for (const made of [STATISTICS, NEWSLETTER])
    execFileSync('php', ['-r', made], { cwd: ROOT, env });
  const at = (endpoint, time) => serveAt(data, endpoint, time - Date.now() / 1000);
  for (const endpoint of ['bedom.php', 'stem.php']) await (await at(endpoint, moment)).get();
  await (await at('samtykke.php', moment)).post(CONSENT);
  return {
    data,
    lists: time => at('steder.php', time),
    write: (file, sql) => inDatabase(data, file, db => db.exec(sql)),
    left: (file, sql) => rowsOf(data, file, sql).map(row => String(Object.values(row)[0])),
    isDueAgain: () => writeFileSync(path.join(data, 'expiry.last'), '0'),
  };
};

/** For each promise in the privacy text: what is stored, one row too old and one that is not. */
const PROMISES = [
  [
    'the network of a rating, after a day',
    'bedom',
    `INSERT INTO rl VALUES ('old', 'x', ${NOON - DAY - 1}), ('new', 'x', ${NOON - DAY + 60})`,
    'SELECT ip FROM rl',
  ],
  [
    'the network of a vote, after a day',
    'stem',
    `INSERT INTO rl VALUES ('old', ${NOON - DAY - 1}), ('new', ${NOON - DAY + 60})`,
    'SELECT ip FROM rl',
  ],
  [
    'the votes of a month that is over',
    'stem',
    `INSERT INTO stemme VALUES ('2026-12', 'old', 'x', 1, '2026-12-31'),
       ('2027-01', 'new', 'x', 1, '2027-01-02')`,
    'SELECT ejer FROM stemme',
  ],
  [
    'the traces of a month whose votes were all taken back',
    'stem',
    "INSERT INTO spor VALUES ('2026-11', 'old', 1), ('2027-01', 'new', 1)",
    'SELECT nogle FROM spor',
  ],
  [
    'the network of a sign-up, after a day',
    'nyhed',
    `INSERT INTO rl VALUES ('old', ${NOON - DAY - 1}), ('new', ${NOON - DAY + 60})`,
    'SELECT ip FROM rl',
  ],
  [
    'a sign-up nobody confirmed, after 48 hours',
    'nyhed',
    `INSERT INTO venter VALUES ('old', 'gone@example.com', 'x', ${NOON - 2 * DAY}, 'x', 'old'),
       ('new', 'kept@example.com', 'x', ${NOON - 2 * DAY + 60}, 'x', 'new')`,
    'SELECT postkasse FROM venter',
  ],
  [
    'an answer about statistics, after 25 months',
    'samtykke',
    `INSERT INTO samtykke VALUES ('old', ${seconds(2024, 11, 15, 10)}, 'ja', 1),
       ('new', ${seconds(2024, 11, 16)}, 'ja', 1)`,
    "SELECT id FROM samtykke WHERE id IN ('old', 'new')",
  ],
  [
    'the views of a minute, after an hour',
    'stat',
    `INSERT INTO minut VALUES (${NOON / 60 - 61}, 1), (${NOON / 60 - 59}, 2)`,
    `SELECT CASE n WHEN 1 THEN 'old' ELSE 'new' END FROM minut`,
  ],
  [
    'a day of statistics, after 25 months',
    'stat',
    "INSERT INTO dag VALUES ('2024-12-14', 'old', 1, 1), ('2024-12-16', 'new', 1, 1)",
    'SELECT boks FROM dag',
  ],
];

const keepsThePromises = async () => {
  begin('when the time is up');
  const site = await openSiteAt('lifetimes', NOON);
  const scores = path.join(site.data, 'scores.json');
  const shown = () => JSON.parse(readFileSync(scores, 'utf8')).e_ost.map(({ n }) => n);
  for (const [, file, sql] of PROMISES) site.write(file, sql);
  const best = many(200, i => score('best', 300 - i, '2027-01-14'));
  const list = [...best, score('old', 2, '2027-01-14'), score('new', 1, '2027-01-15')];
  writeFileSync(scores, JSON.stringify({ e_ost: list, rl: {} }));

  site.isDueAgain();
  // A few seconds past noon, so the rounding of the server's clock cannot fall before it.
  const lists = await site.lists(NOON + 5);
  const { status } = await lists.get();
  check('the list of places answers as before', status === 204, status);
  for (const [promise, file, , sql] of PROMISES) {
    const left = site.left(file, sql);
    check(`${promise} is gone and nothing else`, left.join() === 'new', left);
  }
  check(
    'a score of yesterday outside the 200 best is gone and nothing else',
    shown().length === 201 && shown().at(-1) === 'new',
    shown().slice(-3),
  );
  check('and cannot be read in the file', !canBeRead(site.data, 'bedom', 'old'));
  check(
    'nor can the address nobody confirmed',
    !canBeRead(site.data, 'nyhed', 'gone@example.com') &&
      canBeRead(site.data, 'nyhed', 'kept@example.com'),
  );

  const again = () => {
    site.write('stem', `INSERT INTO rl VALUES ('late', ${NOON - 2 * DAY})`);
    return () => site.left('stem', 'SELECT ip FROM rl').includes('late');
  };
  const isLeft = again();
  await lists.get();
  check('it is not looked at twice in five minutes', isLeft());
  await (await site.lists(NOON + 306)).get();
  check('but after them', !isLeft());
};

const closesTheVote = async () => {
  begin('when the vote has closed');
  const site = await openSiteAt('lifetimes-vote', CLOSED - 3600);
  site.write(
    'stem',
    `INSERT INTO stemme VALUES ('2027-01', 'a', 'x', 1, '2027-01-31');
     INSERT INTO spor VALUES ('2027-01', 'a', 1);
     INSERT INTO rl VALUES ('a', ${CLOSED - 120})`,
  );
  await (await site.lists(CLOSED)).get();
  const left = ['stemme', 'spor', 'rl'].map(table => site.left('stem', `SELECT * FROM ${table}`));
  check('every code is gone, with nobody back to vote', left.flat().length === 0, left);
  check('the count is kept', site.left('stem', 'SELECT sted FROM resultat').join() === 'x');
};

const startsFromNothing = async () => {
  begin('a site without data');
  const { data, ask, failures } = await openSite('lifetimes-empty');
  await ask('steder.php');
  check('makes no database for it', !existsSync(path.join(data, 'bedom.sqlite')));
  check('and has nothing to complain about', failures().length === 0, failures());
};

await cleansTheFileOnce();
await keepsThePromises();
await closesTheVote();
await startsFromNothing();
finish();
