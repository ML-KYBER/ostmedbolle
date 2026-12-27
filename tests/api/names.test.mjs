import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { createTool } from '../support/api/endpoint.mjs';
import { rowsOf } from '../support/database.mjs';
import { openScores } from '../support/api/score-runs.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const YEAR = 366 * 86400;
const seconds = () => Math.floor(Date.now() / 1000);
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' });

const newKey = () =>
  Array.from({ length: 16 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');

const scoreFile = data => path.join(data, 'scores.json');

const scoresWith = (data, edit) => {
  const scores = JSON.parse(readFileSync(scoreFile(data), 'utf8'));
  if (edit) {
    edit(scores);
    writeFileSync(scoreFile(data), JSON.stringify(scores));
  }
  return scores;
};

// Two names from before names had owners: one from today, one a year old.
const oldBoard = data => {
  const e_ost = [
    { n: 'ABC', s: 3, d: today, t: seconds() - 100 },
    { n: 'ZZT', s: 2, d: '2025-01-01', t: seconds() - YEAR },
  ];
  writeFileSync(scoreFile(data), JSON.stringify({ e_ost, rl: {} }));
};

const site = await openScores('names', oldBoard);
const { data, post, submit } = site;

const sql = (query, ...values) => rowsOf(data, 'navne', query, ...values);
const exists = fold => sql('SELECT 1 FROM navne WHERE fold = ?', fold).length > 0;
const nameCount = () => sql('SELECT COUNT(*) AS n FROM navne')[0].n;
const wrongKeys = () => sql('SELECT COUNT(*) AS n FROM fejl')[0].n;
const save = (run, name, kode, more) => submit('ost', run.token, name, kode, more);
const error = answer => answer.data.error;
const shown = async (part = 'day') => (await site.board())[part].map(entry => entry.n);
const namesOf = (kode, med) => post({ action: 'navne', kode, ...(med !== undefined && { med }) });
const places = (navne, game = 'ost', more = {}) => post({ action: 'plads', navne, game, ...more });

/** Lets a name look as if nobody has used it for a year. */
const age = name => {
  sql(
    'UPDATE navne SET sidst = sidst - ?, oprettet = oprettet - ? WHERE navn = ?',
    YEAR,
    YEAR,
    name,
  );
  scoresWith(data, scores => {
    for (const entry of scores.e_ost) if (entry.n === name) entry.t -= YEAR;
  });
};

const tool = createTool('names', data);

/** Finished games with at least one point, sent in and ready to be saved under a name. */
const finishedRuns = async count => {
  const ready = [];
  while (ready.length < count) {
    const { token, run } = await site.newRun();
    if (!run.over || run.score < 1) continue;
    const sent = await site.stream('ost', token, run.chunks);
    if (sent.status !== 200) throw new Error(JSON.stringify(sent.data));
    ready.push({ token: sent.token, score: run.score });
  }
  return ready;
};

const refusesNamesAndKeys = async () => {
  const { token } = await site.start();
  const run = { token };
  const key = newKey();
  for (const name of [
    ...['FUK', 'fuck1', 'Sh1t', 'F-U-C-K', 'admin', 'Adm1n', 'BMO', 'b-mo', 'Bolle', 'OST'],
    ...['Nazi', 'Hitler88', 'Neger', 'p0rno'],
  ])
    check(
      `blocked or reserved name '${name}' refused`,
      error(await save(run, name, key)) === 'name',
    );
  for (const name of [
    ...['ab', 'abcdefghijklm', ' abc', 'abc ', 'a b c', 'a--b', '-abc', 'ab_c', 'Ost 🧀'],
    ...[123, null],
  ])
    check(
      `malformed name ${JSON.stringify(name)} refused`,
      error(await save(run, name, key)) === 'name',
    );
  for (const name of [
    ...['Lasse', 'Pikachu', 'Bollefan', 'Ostemad', 'Æble', 'Über', 'René', 'Bo Bo', 'x1-2'],
    'ＡＢＣ',
  ])
    check(
      `allowed name '${name}' passes the name check`,
      error(await save(run, name, 'X')) === 'kode',
    );
  for (const kode of [null, '', 'ABCD', 'ABCDEFGHIJKLMNOP', 'ABCDEFGHJKLMNPQ0', 12345])
    check(
      `malformed key ${JSON.stringify(kode)} refused`,
      error(await save(run, 'Gyldig', kode)) === 'kode',
    );
  const forged = token.slice(0, -1) + (token.endsWith('0') ? '1' : '0');
  check(
    'forged token refused before the name is looked at',
    error(await save({ token: forged }, 'Gyldig', key)) === 'token',
  );
};

const givesANameToOneKey = async (runs, keys) => {
  const [a, b] = keys;
  const first = await save(runs[0], 'Kaj', a, { score: 999999 });
  check(
    'first save claims Kaj with the replayed score, sent score ignored',
    first.status === 200 && first.data.score === runs[0].score,
    first,
  );
  check('the board shows Kaj as typed', (await shown()).includes('Kaj'));
  check('the same run cannot be saved twice', error(await save(runs[0], 'Kaj', a)) === 'token');
  for (const name of ['KAJ', 'kaj', 'Ka-j', 'ka j'])
    check(
      `a second browser gets optaget for '${name}'`,
      error(await save(runs[1], name, b)) === 'optaget',
    );
  const other = await save(runs[1], 'Bo-Bo', b);
  check('the refused run is still usable for another name', other.status === 200, other);
  check('Olle claimed as the second name', (await save(runs[2], 'Olle', a)).status === 200);
  for (const name of ['0lle', 'OL1E', 'o11e'])
    check(`look-alike '${name}' is optaget`, error(await save(runs[3], name, b)) === 'optaget');
  check('Tobi claimed as the third name', (await save(runs[3], 'Tobi', a)).status === 200);
  check(
    'a fourth name for one key is graense',
    error(await save(runs[4], 'Fire', a)) === 'graense',
  );
  const again = await save(runs[4], 'kaj', `${a.toLowerCase().slice(0, 4)}-${a.slice(4)}`);
  check(
    'an own name saves again with the key in another form, run kept after graense',
    again.status === 200 && again.data.rank != null,
    again,
  );
  const day = await shown();
  check(
    'the owner may change the case of the shown name',
    day.includes('kaj') && !day.includes('Kaj'),
    day,
  );
};

const handsOverOldNames = async (runs, keys) => {
  const [, , c, d] = keys;
  check('an old name with no owner shows as saved', (await shown()).includes('ABC'));
  check(
    'an old name on the board is free to claim',
    (await save(runs[5], 'abc', c)).status === 200,
  );
  const day = await shown();
  check(
    'the old entries now show under the owner, once',
    !day.includes('ABC') && day.filter(name => name === 'abc').length === 1,
    day,
  );
  check(
    'and the old name is then optaget for others',
    error(await save(runs[6], 'ABC', d)) === 'optaget',
  );
};

const findsNamesAgain = async keys => {
  const [a] = keys;
  const found = await namesOf(a);
  check(
    'recovery with the key returns its three names',
    same(found, { status: 200, data: { navne: ['kaj', 'Olle', 'Tobi'] } }),
    found,
  );
  const shownAs = a.match(/.{4}/g).join('-').toLowerCase();
  const typed = await namesOf(shownAs);
  check(
    'recovery accepts the key as shown, in lower case',
    typed.status === 200 && typed.data.navne.length === 3,
    typed,
  );
};

const answersWhereANameStands = async () => {
  const before = wrongKeys();
  const two = await places(['Kaj', 'Olle']);
  const entries = two.data.plads ?? [];
  const byName = Object.fromEntries(entries.map(entry => [entry.n, entry]));
  check(
    'plads answers one entry per name asked',
    two.status === 200 &&
      same(
        entries.map(entry => entry.n),
        ['Kaj', 'Olle'],
      ),
    two,
  );
  check(
    'plads gives rank and score for a name on the list',
    byName.Kaj.day.rank >= 1 && byName.Kaj.all.s >= 1,
  );
  const folded = await places(['KAJ', 'Ka-j', '0lle']);
  check(
    'plads folds names and answers a look-alike once',
    folded.status === 200 &&
      same(
        folded.data.plads.map(entry => entry.n),
        ['KAJ', '0lle'],
      ),
    folded,
  );
  const unplayed = await places(['Kaj'], 'fang');
  check(
    'plads in a game with no score gives null',
    unplayed.status === 200 &&
      unplayed.data.plads.every(entry => entry.day === null && entry.all === null),
    unplayed,
  );
  const unknown = await places(['Zzzzz', 'Kaj']);
  check(
    'an unknown name gives null, not an error',
    unknown.status === 200 &&
      same(unknown.data.plads[0], { n: 'Zzzzz', day: null, all: null }) &&
      unknown.data.plads[1].day !== null,
    unknown,
  );
  const keyed = await places(['Kaj'], 'ost', { kode: newKey() });
  check(
    'a key in the request is not needed and is ignored',
    keyed.status === 200 && keyed.data.plads[0].day !== null,
    keyed,
  );
  for (const bad of [null, [], 'Kaj', ['Kaj', 'Olle', 'Tobi', 'Fire'], { a: 'Kaj' }])
    check(`plads with navne ${JSON.stringify(bad)} is input`, error(await places(bad)) === 'input');
  for (const bad of ['ab', 'a'.repeat(13), 'a b c', 'ab\n', 5])
    check(
      `plads with the name ${JSON.stringify(bad)} is name`,
      error(await places(['Kaj', bad])) === 'name',
    );
  check(
    'plads without navne is input',
    error(await post({ action: 'plads', game: 'ost' })) === 'input',
  );
  for (let i = 0; i < 12; i++) await places(['Kaj']);
  check('plads never writes to the wrong-key counter', wrongKeys() === before, wrongKeys());
};

const letsTheOwnerDelete = async keys => {
  const [, b] = keys;
  const slip = navn => post({ action: 'slip', kode: b, navn });
  check('a key cannot delete a name it does not own', error(await slip('Kaj')) === 'kode');
  const own = await slip('bobo');
  check(
    'slip deletes the own name in one step',
    same(own, { status: 200, data: { ok: true, navne: [] } }),
    own,
  );
  check('the name and its key hash are gone', !exists('bobo'));
  check('and its scores are gone', !scoresWith(data).e_ost.some(entry => entry.n === 'Bo-Bo'));
  check('the key then owns nothing', error(await namesOf(b)) === 'kode');
};

const keepsNoNameWithoutAScore = async (run, keys) => {
  const [, , , , , , , h, i] = keys;
  const counted = () => sql('SELECT SUM(antal) AS n FROM nye')[0].n;
  const file = scoreFile(data);
  const kept = readFileSync(file, 'utf8');
  const before = counted();
  writeFileSync(file, '{"e_ost": [');
  const failed = await save(run, 'Uheld', h);
  writeFileSync(file, kept);
  check('a score that could not be written is an error', failed.status === 500, failed);
  check(
    'the new name is then not taken, and not counted',
    !exists('uheld') && counted() === before,
    { before, after: counted() },
  );

  sql("CREATE TRIGGER uheld BEFORE INSERT ON nye BEGIN SELECT RAISE(ABORT, 'full'); END");
  const broken = await save(run, 'Uheld', h);
  sql('DROP TRIGGER uheld');
  check('a database that gives up is an error', broken.status === 500, broken);
  const saved = await save(run, 'Uheld', i);
  check(
    'the game can still be saved after both, also from another browser',
    saved.status === 200 && saved.data.score === run.score,
    saved,
  );
};

const settlesARace = async (runs, keys) => {
  const [, , , , e, f] = keys;
  const rivals = [
    { key: e, run: runs[7] },
    { key: f, run: runs[8] },
  ];
  const answers = await Promise.all(rivals.map(({ key, run }) => save(run, 'Duel', key)));
  const statuses = answers.map(answer => answer.status).sort();
  check('two browsers saving one new name at once: one wins', same(statuses, [200, 400]), answers);
  const lost = answers[0].status === 400 ? 0 : 1;
  const { key, run } = rivals[lost];
  check(
    'the loser gets optaget and its run is released',
    error(answers[lost]) === 'optaget' && (await save(run, 'Duel2', key)).status === 200,
  );
};

const slowsDownTheGreedy = async (runs, keys) => {
  const [a, , , , , , g] = keys;
  sql('UPDATE nye SET antal = 20');
  check(
    '21 new names from one network in a day is rate',
    (await save(runs[9], 'Nyt', g)).status === 429,
  );
  check(
    'an own name still saves, and the run was not used up',
    (await save(runs[9], 'Kaj', a)).status === 200,
  );
  sql('UPDATE nye SET antal = 0');

  sql('DELETE FROM fejl');
  const guesses = [];
  for (let i = 0; i < 10; i++) guesses.push(error(await namesOf(newKey())));
  check(
    'ten wrong keys answer kode',
    guesses.every(guess => guess === 'kode'),
    guesses,
  );
  check(
    'the eleventh try waits, even with a right key',
    (await namesOf(newKey())).status === 429 && (await namesOf(a)).status === 429,
  );
  check('plads still answers while keys are rate limited', (await places(['Kaj'])).status === 200);
  sql('DELETE FROM fejl');
};

const forgetsIdleNames = async (runs, keys) => {
  const [a, , , , , , g] = keys;
  const addWrongKey = 'INSERT INTO fejl (net, t) VALUES (?, ?), (?, ?)';
  sql(addWrongKey, 'old', seconds() - 700, 'new', seconds() - 5);
  age('Olle');
  const expired = tool('expire');
  check(
    'the expiry job removes a name idle for 12 months',
    expired.status === 0 && expired.output.includes('expired: 1'),
    expired,
  );
  check('the idle name and its hash are deleted', !exists('olle'));
  check(
    'the expiry job drops wrong-key rows older than the window',
    same(
      sql('SELECT net FROM fejl').map(row => row.net),
      ['new'],
    ),
  );
  const left = scoresWith(data).e_ost.map(entry => entry.n);
  check(
    'its old scores and old unowned scores go, active names stay',
    !left.includes('Olle') && !left.includes('ZZT') && left.includes('kaj'),
    left,
  );
  age('Tobi');
  sql("UPDATE drift SET v = '2000-01-01'");
  check(
    'a save runs the expiry once a day',
    (await save(runs[10], 'Kaj', a)).status === 200 && !exists('tobl'),
  );
  check('an expired name is free again', (await save(runs[11], 'Tobi', g)).status === 200);
};

const movesNamesToOneKey = async keys => {
  const [a, , c, , , , g] = keys;
  const total = nameCount();
  for (const med of ['junk', c, null, 5]) {
    const answer = await namesOf(c, med);
    check(
      `recovery with med ${med === c ? 'the same key' : JSON.stringify(med)} changes nothing`,
      same(answer, { status: 200, data: { navne: ['abc'] } }),
      answer,
    );
  }
  check(
    'a wrong code moves no names',
    error(await namesOf(newKey(), a)) === 'kode' &&
      same(await namesOf(a), { status: 200, data: { navne: ['Kaj'] } }),
  );
  const joined = await namesOf(c, a);
  check(
    'recovery in a browser with its own name gathers both under the typed code',
    joined.status === 200 && same([...joined.data.navne].sort(), ['Kaj', 'abc']),
    joined,
  );
  check(
    'the other code then owns nothing, and no name is lost',
    error(await namesOf(a)) === 'kode' && nameCount() === total,
  );
  sql(
    'INSERT INTO navne (fold, navn, kode, oprettet, sidst) ' +
      "SELECT 'ekstra', 'Ekstra', kode, oprettet, sidst FROM navne WHERE fold = 'abc'",
  );
  check('more than three names together is graense', error(await namesOf(c, g)) === 'graense');
  check(
    'and then nothing is moved',
    (await namesOf(g)).data.navne.includes('Tobi') && (await namesOf(c)).data.navne.length === 3,
  );
  sql("DELETE FROM navne WHERE fold = 'ekstra'");
};

const writesDownLittle = keys => {
  const stored = Buffer.concat(
    readdirSync(data)
      .filter(file => file.startsWith('navne.sqlite'))
      .map(file => readFileSync(path.join(data, file))),
  );
  const columns = sql('PRAGMA table_info(navne)').map(column => column.name);
  check(
    'the name table holds name, key hash and dates only',
    same(columns, ['id', 'fold', 'navn', 'kode', 'oprettet', 'sidst']),
    columns,
  );
  check(
    'no key and no address in the file',
    keys.every(key => !stored.includes(key)) && !stored.includes('127.0.0.1'),
  );
  check(
    'keys are stored as 64 character hashes',
    sql('SELECT kode FROM navne').every(row => row.kode.length === 64),
  );
};

const givesTheTeamATool = async () => {
  const list = tool('list');
  check(
    'the tool lists names without hashes',
    list.status === 0 &&
      list.output.toLowerCase().includes('kaj') &&
      !/[0-9a-f]{32}/.test(list.output),
    list,
  );
  const renamed = tool('rename', 'abc', 'Abcd');
  check(
    'the tool renames a name and its scores',
    renamed.status === 0 && (await shown()).includes('Abcd'),
    renamed,
  );
  const freed = tool('free', 'Abcd');
  check(
    'the tool frees a name, its scores stay',
    freed.status === 0 && (await shown()).includes('Abcd') && !exists('abcd'),
    freed,
  );
  const removed = tool('remove', 'Kaj');
  check(
    'the tool removes a name and its scores',
    removed.status === 0 && !scoresWith(data).e_ost.some(entry => entry.n.toLowerCase() === 'kaj'),
    removed,
  );
  check('the tool refuses an unknown name', tool('remove', 'Ingen').status === 1);
};

const keys = Array.from({ length: 9 }, newKey);
await refusesNamesAndKeys();
const runs = await finishedRuns(13);
await givesANameToOneKey(runs, keys);
await handsOverOldNames(runs, keys);
await findsNamesAgain(keys);
await answersWhereANameStands();
await letsTheOwnerDelete(keys);
await keepsNoNameWithoutAScore(runs[12], keys);
await settlesARace(runs, keys);
await slowsDownTheGreedy(runs, keys);
await forgetsIdleNames(runs, keys);
await movesNamesToOneKey(keys);
writesDownLittle(keys);
await givesTheTeamATool();
finish();
