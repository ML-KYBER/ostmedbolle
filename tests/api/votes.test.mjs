import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import {
  createTool,
  deviceCode,
  isRefused,
  needs,
  networkCode,
  proofFrom,
  serveAt,
} from '../support/api/endpoint.mjs';
import { inDatabase, rowsOf } from '../support/database.mjs';
import { SITE } from '../support/paths.mjs';
import { emptyFolder } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

needs('php', 'PHP');
const { check, finish } = createSuite();

const places = Object.keys(
  JSON.parse(readFileSync(path.join(SITE, 'api/kandidater.json'), 'utf8')),
);
const [first, second, third] = places;

/** A moment of a Danish winter, one hour ahead of UTC, in seconds. */
const winter = (year, month, day, hour, minute = 0, second = 0) =>
  Date.UTC(year, month - 1, day, hour - 1, minute, second) / 1000;

const DECEMBER = winter(2026, 12, 10, 12);
const CLOSING = winter(2026, 12, 31, 20);

const data = emptyFolder('votes');
const clockAt = (moment, folder = data) => serveAt(folder, 'stem.php', moment - Date.now() / 1000);

const votesFor = (answer, place) => Object.fromEntries(answer.stemmer)[place] ?? 0;
const stored = sql => rowsOf(data, 'stem', sql);
const change = sql => inDatabase(data, 'stem', database => database.exec(sql));

const seed = (rows, folder = data) =>
  inDatabase(folder, 'stem', database => {
    const insert = database.prepare(
      'INSERT INTO stemme (runde, ejer, sted, tid, dag) VALUES (?, ?, ?, ?, ?)',
    );
    for (const row of rows) insert.run(...row);
  });

const many = (count, row) => Array.from({ length: count }, (_, i) => row(i));

const december = await clockAt(DECEMBER);
const earlier = await clockAt(DECEMBER - 10);

const proof = () => proofFrom(earlier);

const vote = async (device, sted, given) =>
  december.post({ action: 'stem', enhed: deviceCode(device), sted, ...(given ?? (await proof())) });

const withdraw = (device, server = december) =>
  server.post({ action: 'fortryd', enhed: deviceCode(device) });

const opensTheRound = async () => {
  const { status, data: round } = await december.get();
  check(
    'get ok',
    status === 200 &&
      round.runde === '2026-12' &&
      round.aaben &&
      same(round.stemmer, []) &&
      round.forrige === null,
    round,
  );
  check('slut is 31 Dec 20:00', round.slut === CLOSING, round.slut);
};

const refusesBadRequests = async () => {
  const start = { action: 'start' };
  const deep = `{${'"a":'.repeat(10)}1${'}'.repeat(10)}`;
  for (const [name, status, answer] of [
    ['foreign origin', 403, december.post(start, { Origin: 'https://evil.example' })],
    ['cross-site fetch', 403, december.post(start, { 'Sec-Fetch-Site': 'cross-site' })],
    ['wrong type', 403, december.post(start, { 'Content-Type': 'text/plain' })],
    ['deep json', 400, december.post(deep)],
    ['big body', 400, december.post('x'.repeat(5000))],
    ['method', 405, december.send('PUT', {})],
  ])
    check(name, (await answer).status === status, await answer);
};

const keepsOneVoteADevice = async () => {
  const made = await vote(1, first);
  check(
    'vote',
    made.status === 200 && made.data.din === first && votesFor(made.data, first) === 1,
    made,
  );
  const again = await vote(1, first);
  check('same vote again keeps one', again.status === 200 && votesFor(again.data, first) === 1);
  const moved = await vote(1, second);
  check(
    'move',
    moved.status === 200 &&
      moved.data.din === second &&
      votesFor(moved.data, first) === 0 &&
      votesFor(moved.data, second) === 1,
    moved,
  );
  const gone = await withdraw(1);
  check(
    'withdraw',
    gone.status === 200 && gone.data.din === null && votesFor(gone.data, second) === 0,
    gone,
  );
  check('withdraw twice is fine', (await withdraw(1)).status === 200);
  const networks = stored('SELECT DISTINCT ip FROM rl').map(row => row.ip);
  check(
    'the code of a network is one for votes only',
    same(networks, [networkCode(data, 'stem', '2026-12-10')]),
    networks,
  );
};

const refusesBadVotes = async () => {
  for (const [name, sted] of [
    ['unknown place', 'ikke-et-sted'],
    ['reviewed place is not a candidate', 'rondo'],
  ]) {
    const answer = await vote(2, sted);
    check(name, isRefused(answer, 400, 'input'), answer);
  }
  const short = await december.post({
    action: 'stem',
    enhed: 'abc',
    sted: first,
    c: 'x',
    n: 1,
  });
  check('bad browser code', isRefused(short, 400, 'input'), short);
  const forged = await vote(2, first, { c: 'v1.00.1.18.ff', n: 1 });
  check('forged token', isRefused(forged, 400, 'token'), forged);
  const { c } = (await december.post({ action: 'start' })).data;
  const hurried = await vote(2, first, { c, n: 0 });
  check('too fast', isRefused(hurried, 400, 'tid'), hurried);
  const idle = await vote(2, first, { c: (await proof()).c, n: 0 });
  check('bad work', isRefused(idle, 400, 'arbejde'), idle);
};

const capsWhatOneNetworkCanDo = async () => {
  const given = await proof();
  const fresh = await vote(3, first, given);
  check('fresh vote', fresh.status === 200 && votesFor(fresh.data, first) === 1, fresh);
  const replayed = await vote(4, first, given);
  check('token used once', isRefused(replayed, 400, 'token'), replayed);
  const two = await vote(4, first);
  check('second fresh vote', two.status === 200 && votesFor(two.data, first) === 2, two);
  const fourth = await vote(5, first);
  check(
    'fourth arrival from one network, the withdrawn one counted',
    isRefused(fourth, 429, 'igen'),
    fourth,
  );
  const elsewhere = await vote(5, third);
  check(
    'same network, other place',
    elsewhere.status === 200 && votesFor(elsewhere.data, third) === 1,
    elsewhere,
  );
  const moved = await vote(3, third);
  check(
    'move counts on the new place',
    moved.status === 200 && votesFor(moved.data, third) === 2 && votesFor(moved.data, first) === 1,
    moved,
  );
  const arrived = await vote(6, third);
  check(
    'third arrival at a place',
    arrived.status === 200 && votesFor(arrived.data, third) === 3,
    arrived,
  );
  const back = await vote(1, third);
  check('the move was counted toward the cap', isRefused(back, 429, 'igen'), back);
  const owners = stored('SELECT ejer FROM stemme').map(row => row.ejer);
  check(
    'owner is not the browser code',
    owners.every(owner => many(10, deviceCode).every(code => !owner.includes(code))),
  );
};

const holdsTheDailyLimits = async () => {
  const day = '2026-12-10';
  seed(many(60, i => ['2026-12', `x${i}`, places[5], 1, day]));
  const crowded = await vote(7, places[5]);
  check('place day cap', isRefused(crowded, 429, 'travlt'), crowded);
  seed(many(1000, i => ['2026-12', `y${i}`, places[10 + (i % 50)], 1, day]));
  const full = await vote(8, places[6]);
  check('site day cap for new votes', isRefused(full, 429, 'travlt'), full);
  const moved = await vote(5, places[7]);
  check(
    'a move still works at the site cap',
    moved.status === 200 && moved.data.din === places[7],
    moved,
  );
  change("DELETE FROM stemme WHERE ejer LIKE 'x%' OR ejer LIKE 'y%'; DELETE FROM rl");
  let last;
  for (let i = 0; i < 30; i++) last = await withdraw(100 + i);
  check('30 an hour pass', last.status === 200, last);
  const next = await withdraw(200);
  check('31st in an hour', isRefused(next, 429, 'rate'), next);
  change('DELETE FROM rl');
};

const breaksATie = async () => {
  const on = (number, hour = 9) => winter(2026, 12, number, hour);
  seed([
    ['2026-12', 'w1', places[20], on(2), '2026-12-10'],
    ...many(11, i => ['2026-12', `w${i + 2}`, places[21], on(3), '2026-12-10']),
    ...many(11, i => ['2026-12', `v${i}`, places[22], on(4), '2026-12-10']),
  ]);
  const { stemmer } = (await december.get()).data;
  check(
    'tie goes to first to reach the count',
    stemmer[0][0] === places[21] && stemmer[1][0] === places[22],
    stemmer.slice(0, 3),
  );
};

const closesTheRound = async () => {
  const before = await clockAt(CLOSING - 60);
  const open = (await before.get()).data;
  check('still open a minute before 20:00', open.aaben, open);
  const after = await clockAt(CLOSING + 2);
  const closed = (await after.get()).data;
  check('closed at 20:00', !closed.aaben && closed.forrige?.runde === '2026-12', closed);
  check('winner first', same(closed.forrige.top[0], [places[21], 11]), closed.forrige);
  check('top 5 kept', closed.forrige.top.length === 5, closed.forrige);
  check('current list empty after closing', same(closed.stemmer, []), closed.stemmer.slice(0, 3));
  const count = table => stored(`SELECT COUNT(*) AS n FROM ${table}`)[0].n;
  const left = [count('stemme'), count('spor'), count("resultat WHERE runde = '2026-12'")];
  check(
    'owners and traces deleted, totals kept',
    same(left.slice(0, 2), [0, 0]) && left[2] >= 5,
    left,
  );
  const late = await after.post({
    action: 'stem',
    enhed: deviceCode(9),
    sted: first,
    ...(await proofFrom(await clockAt(CLOSING - 8))),
  });
  check('vote after close', isRefused(late, 400, 'lukket'), late);
  const regret = await withdraw(9, after);
  check('withdraw after close', isRefused(regret, 400, 'lukket'), regret);
};

const startsTheNextRound = async () => {
  const newYear = winter(2027, 1, 1, 0, 0, 5);
  const january = await clockAt(newYear);
  const round = (await january.get()).data;
  check(
    'new round',
    round.runde === '2027-01' && round.aaben && round.forrige.runde === '2026-12',
    round,
  );
  const again = await january.post({
    action: 'stem',
    enhed: deviceCode(1),
    sted: first,
    ...(await proofFrom(await clockAt(newYear - 10))),
  });
  check(
    'same browser votes again next round',
    again.status === 200 && votesFor(again.data, first) === 1,
    again,
  );
  seed(many(4, i => ['2027-01', `z${i}`, places[30], 1, '2027-01-01']));
  const february = await clockAt(winter(2027, 2, 3, 12));
  const skipped = (await february.get()).data;
  check(
    'round with no visitor at closing still closes',
    skipped.runde === '2027-02' &&
      skipped.forrige.runde === '2027-01' &&
      same(skipped.forrige.top[0], [places[30], 4]),
    skipped,
  );
};

const standsTheFirstRush = async () => {
  const empty = await clockAt(DECEMBER, emptyFolder('votes-first'));
  const answers = await Promise.all(many(20, () => empty.get()));
  check(
    '20 parallel first requests',
    answers.every(answer => answer.status === 200),
    answers.map(answer => answer.status),
  );
};

const givesTheTeamATool = async () => {
  const folder = emptyFolder('votes-tool');
  await (await clockAt(DECEMBER, folder)).get();
  seed(
    [
      ...many(16, i => ['2026-12', `a${i}`, first, i, '2026-12-08']),
      ['2026-12', 'b', first, 20, '2026-12-09'],
      ['2026-12', 'c', second, 30, '2026-12-08'],
    ],
    folder,
  );
  const tool = createTool('votes', folder);
  const left = () => rowsOf(folder, 'stem', 'SELECT COUNT(*) AS n FROM stemme')[0].n;
  const { status, output } = tool('report');
  check(
    'the tool points at a day with many votes for one place',
    status === 0 && new RegExp(`2026-12-08  ${first} +16  <- many`).test(output),
    output,
  );
  const asked = tool('remove', first, '2026-12-08');
  check(
    'the tool counts first and removes nothing',
    asked.output.startsWith('16 votes') && left() === 18,
    asked,
  );
  const removed = tool('remove', first, '2026-12-08', '--yes');
  check(
    'with --yes the votes of that place and day go',
    removed.output === '16 removed' && left() === 2,
    removed,
  );
  check('the tool refuses what it does not know', tool('delete').status === 1);
};

await opensTheRound();
await refusesBadRequests();
await keepsOneVoteADevice();
await refusesBadVotes();
await capsWhatOneNetworkCanDo();
await holdsTheDailyLimits();
await breaksATie();
await closesTheRound();
await startsTheNextRound();
await standsTheFirstRush();
await givesTheTeamATool();
finish();
