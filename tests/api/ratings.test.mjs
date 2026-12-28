import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { bmoScore, kitScore } from '../../site/assets/js/places/score-rule.js';
import {
  createTool,
  deviceCode,
  isRefused,
  needs,
  networkCode,
  proofFrom,
  serveAt,
  solve,
} from '../support/api/endpoint.mjs';
import { inDatabase, rowsOf } from '../support/database.mjs';
import { SITE } from '../support/paths.mjs';
import { emptyFolder } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

needs('php', 'PHP');
const { check, finish } = createSuite();

const GRADES = { bolle: 2, ost: 5, smor: 4, kaffe: 2, sodt: 6 };
const DAY = 86400e3;
const places = Object.entries(JSON.parse(readFileSync(path.join(SITE, 'api/steder.json'), 'utf8')))
  .filter(([, open]) => open === 1)
  .map(([slug]) => slug);

const day = offset =>
  new Date(Date.now() + offset * DAY).toLocaleDateString('sv-SE', {
    timeZone: 'Europe/Copenhagen',
  });

const today = day(0);
const yesterday = day(-1);

const openSite = async () => {
  const data = emptyFolder('ratings');
  const client = await serveAt(data, 'bedom.php', 0);
  const earlier = await serveAt(data, 'bedom.php', -10);

  const rate = ({ c, n }, device, more = {}) =>
    client.post({
      action: 'bedom',
      enhed: deviceCode(device),
      sted: 'hart',
      k: GRADES,
      ...more,
      c,
      n,
    });
  const remove = (device, sted, headers) =>
    client.post({ action: 'slet', enhed: deviceCode(device), sted }, headers);
  const challenge = async () => (await client.post({ action: 'start' })).data;
  const proofs = count => Promise.all(Array.from({ length: count }, () => proofFrom(earlier)));
  const scores = async () => (await client.get()).data.steder;

  const database = run => inDatabase(data, 'bedom', run);
  const seed = (sted, grades, date = today) =>
    database(db => {
      const insert = db.prepare(
        'INSERT INTO bedom VALUES (?, ?, 3, 3, 3, NULL, NULL, NULL, ?, NULL, ?, ?)',
      );
      for (const [i, grade] of grades.entries())
        insert.run(deviceCode(`${sted}${date}${grades.length}${i}`), sted, grade, date, date);
    });
  const seedActions = (date, sted, count) => {
    const key = networkCode(data, 'bedom', date);
    database(db => {
      const insert = db.prepare('INSERT INTO rl VALUES (?, ?, ?)');
      for (let i = 0; i < count; i++) insert.run(key, sted, Math.floor(Date.now() / 1000) - 60);
    });
  };
  const rowsToday = () =>
    database(db => db.prepare('SELECT COUNT(*) AS n FROM bedom WHERE oprettet = ?').get(today).n);

  const tool = createTool('ratings', data);

  /** What Studio writes when it publishes: each place that is shown, 1 open or 0 closed. */
  const publish = list => {
    const folder = path.join(data, 'studio/afledt');
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, 'steder.json'), JSON.stringify(list));
  };

  const visitor = { client, rate, remove, challenge, proofs };
  return { data, ...visitor, scores, seed, seedActions, rowsToday, tool, publish };
};

const refusesBadRequests = async ({ client }) => {
  const start = { action: 'start' };
  const empty = await client.get();
  check(
    'get empty, shows from 5',
    same(empty, { status: 200, data: { steder: {}, fra: 5 } }),
    empty,
  );
  for (const [name, status, answer] of [
    ['put', 405, client.send('PUT', {})],
    ['wrong content type', 403, client.post(start, { 'Content-Type': 'text/plain' })],
    ['wrong origin', 403, client.post(start, { Origin: 'https://evil.example' })],
    ['cross-site fetch', 403, client.post(start, { 'Sec-Fetch-Site': 'cross-site' })],
    ['bad json', 400, client.post('{nope')],
    ['huge body', 400, client.post({ ...start, x: 'a'.repeat(5000) })],
    ['unknown action', 400, client.post({ action: 'drop' })],
  ])
    check(`${name} ${status}`, (await answer).status === status);
};

const refusesBadProofs = async ({ rate, challenge, proofs }) => {
  const start = await challenge();
  check('start gives bits 18', start.bits === 18 && start.c.split('.').length === 5, start.c);
  const early = await rate({ c: start.c, n: solve(start.c, start.bits) }, 1);
  check('too fast -> tid', isRefused(early, 400, 'tid'), early);
  const [proof] = await proofs(1);
  const { c, n } = proof;
  const easy = c.split('.').with(3, '1').join('.');
  for (const [name, error, bad] of [
    ['forged difficulty', 'token', { c: easy, n: 0 }],
    ['forged mac', 'token', { c: `${c.slice(0, -4)}abcd`, n }],
    ['wrong pow', 'arbejde', { c, n: n + 1 }],
    ['pow as string', 'arbejde', { c, n: String(n) }],
    ['negative n', 'arbejde', { c, n: -1 }],
  ])
    check(`${name} -> ${error}`, (await rate(bad, 1)).data.error === error);
  return proof;
};

const refusesBadGrades = async ({ client, rate }, proof) => {
  for (const [name, k] of [
    ['zero', { ...GRADES, bolle: 0 }],
    ['seven', { ...GRADES, ost: 7 }],
    ['half', { ...GRADES, smor: 3.5 }],
    ['string', { ...GRADES, bolle: '5' }],
    ['missing', { ost: 5, smor: 4 }],
    ['extra key', { ...GRADES, x: 1 }],
    ['list', [1, 2, 3]],
  ]) {
    const answer = await rate(proof, 1, { k });
    check(`grades ${name} 400`, isRefused(answer, 400, 'input'), answer);
  }
  for (const pris of [4, 251, '30', 30.5])
    check(`price ${typeof pris} ${pris} 400`, (await rate(proof, 1, { pris })).status === 400);
  const unknown = await rate(proof, 1, { sted: "hart' OR 1=1 --" });
  check('unknown place 400', unknown.data.error === 'input');
  check('closed place', (await rate(proof, 1, { sted: 'il-buco' })).data.error === 'lukket');
  const device = { action: 'bedom', enhed: 'abc', sted: 'hart', k: GRADES, ...proof };
  check('bad device 400', (await client.post(device)).status === 400);
};

const countsRatings = async ({ rate, remove, proofs, scores }, first) => {
  const whole = grade => ({ bolle: grade, ost: grade, smor: grade });
  const valid = await rate(first, 1, { pris: 35 });
  check(
    'valid -> 200, Hart example 3.1 / 3.6',
    valid.status === 200 &&
      same(valid.data, { ...valid.data, bmo: 3.1, kit: 3.6, folk: [1, null] }),
    valid,
  );
  check('replay -> token', (await rate(first, 2)).data.error === 'token');

  const [one, two, three, four, five] = await proofs(5);
  const again = await rate(one, 1, { k: whole(6) });
  check(
    'same device updates, no kit',
    again.status === 200 &&
      again.data.bmo === 6 &&
      again.data.kit === null &&
      same(again.data.folk, [1, null]),
    again,
  );
  const second = await rate(two, 2, { k: whole(3) });
  check('second device same network', same(second.data.folk, [2, null]), second);
  check('third from the same network', isRefused(await rate(three, 3), 429, 'igen'));
  const own = await rate(three, 1, { k: { bolle: 5, ost: 4, smor: 3 } });
  check(
    'own update still allowed after that, formula 5/4/3',
    own.status === 200 && own.data.bmo === 4.2 && same(own.data.folk, [2, null]),
    own,
  );
  check('get lists hart', same((await scores()).hart, [2, null]));

  const other = await remove(9, 'hart');
  check(
    'delete other device -> false',
    other.status === 200 && other.data.slettet === false && other.data.folk[0] === 2,
    other,
  );
  const mine = await remove(2, 'hart');
  check(
    'delete own',
    mine.status === 200 && mine.data.slettet === true && same(mine.data.folk, [1, null]),
    mine,
  );
  check('rating again after delete is new', isRefused(await rate(four, 2), 429, 'igen'));
  const plain = await remove(1, 'hart', { 'Content-Type': 'text/plain' });
  check('delete needs json type', plain.status === 403);

  const lowest = await rate(four, 4, { sted: 'rondo', k: whole(1) });
  check('lowest grades give 1.0', lowest.data.bmo === 1, lowest);
  const uneven = await rate(five, 5, { sted: 'benji', k: { bolle: 6, ost: 1, smor: 6 } });
  const expected = Math.round(((18 + 2 + 6) / 6 - 5 / 12) * 10) / 10;
  check('uneven grades cost: 6/1/6', uneven.data.bmo === expected, uneven);
};

const trimsTheEnds = async ({ scores, seed }) => {
  const score = async () => (await scores()).marigold;
  seed('marigold', [1, 4, 4.5, 6]);
  check('4 ratings: no score yet', same(await score(), [4, null]), await score());
  seed('marigold', [5]);
  check('5 ratings: the highest and lowest fifth fall out', same(await score(), [5, 4.5]));
  seed('marigold', [2, 2, 5.5, 5.5, 3]);
  const middle = Math.round(((2 + 3 + 4 + 4.5 + 5 + 5.5) / 6) * 10) / 10;
  check('10 ratings: two fall out at each end', same(await score(), [10, middle]), await score());
};

const holdsTheLimits = async ({ rate, remove, proofs, seed, seedActions, rowsToday }) => {
  const [a, b, c, d] = await proofs(4);
  seed('mirabelle', Array(11).fill(4));
  check('12th new on a place today', (await rate(a, 50, { sted: 'mirabelle' })).status === 200);
  const crowded = await rate(b, 51, { sted: 'mirabelle' });
  check('13th new on a place today -> busy', isRefused(crowded, 429, 'travlt'), crowded);
  seed('juno', Array(9).fill(4), yesterday);
  check('yesterday does not count', (await rate(b, 52, { sted: 'juno' })).status === 200);
  seed('berta', Array(199 - rowsToday()).fill(4));
  check('200th new on the site today', (await rate(c, 53, { sted: 'riviera' })).status === 200);
  const full = await rate(d, 54, { sted: 'skruens' });
  check('201st new on the site today -> busy', isRefused(full, 429, 'travlt'), full);
  seedActions(yesterday, 'riviera', 10);
  const tired = await remove(53, 'riviera');
  check("a place's limit counts yesterday's key", isRefused(tired, 429, 'rate'), tired);
  check('another place still open', (await remove(53, 'skruens')).status === 200);
  seedActions(yesterday, 'x', 30);
  const spent = await remove(53, 'skruens');
  check("the hour's limit counts yesterday's key", isRefused(spent, 429, 'rate'), spent);
};

const standsTheRush = async ({ rate, proofs, scores }) => {
  const ready = await proofs(31);
  const rush = await Promise.all(
    ready.slice(0, 20).map((proof, i) => rate(proof, 100 + i, { sted: places[i] })),
  );
  check(
    '20 at the same time, all 200',
    rush.every(({ status }) => status === 200),
    rush.map(({ status }) => status),
  );
  const counted = await scores();
  check(
    '1 each on 20 places',
    places.slice(0, 20).every(place => same(counted[place], [1, null])),
    counted,
  );
  const more = [];
  for (const [i, proof] of ready.slice(20, 30).entries())
    more.push((await rate(proof, 200 + i, { sted: places[20 + i] })).status);
  check(
    '10 more on new places, 30 actions this hour',
    more.every(status => status === 200),
    more,
  );
  const last = await rate(ready[30], 300, { sted: places[40] });
  check('31st action -> rate', isRefused(last, 429, 'rate'), last);
};

const givesTheTeamATool = async ({ client, seed, tool, rowsToday }) => {
  await client.get();
  seed('hart', [4, 4, 4, 4, 4]);
  seed('juno', [4], yesterday);
  const { status, output } = tool('report');
  check(
    'the tool shows the grades that many on one day share',
    status === 0 && new RegExp(`${today}  hart +5  <- 5 with 3,3,3`).test(output),
    output,
  );
  const wrong = tool('remove', 'hart', today, '3,3');
  check('the tool refuses two grades', wrong.status === 1, wrong);
  const others = tool('remove', 'hart', today, '6,6,6', '--yes');
  check('other grades are left alone', others.output === '0 removed' && rowsToday() === 5, others);
  const asked = tool('remove', 'hart', today, '3,3,3');
  check(
    'the tool counts first and removes nothing',
    asked.output.startsWith('5 ratings') && rowsToday() === 5,
    asked,
  );
  const removed = tool('remove', 'hart', today, '3,3,3', '--yes');
  check(
    'with --yes the ratings of that place, day and grades go',
    removed.output === '5 removed' && rowsToday() === 0 && tool('report').output.includes('juno'),
    removed,
  );
};

const letsGoOfOldPlaces = async ({ rate, remove, proofs, publish, rowsToday }) => {
  const [one, two, three, four] = await proofs(4);
  await rate(one, 1, { sted: 'hart' });
  await rate(two, 1, { sted: 'rondo' });
  publish({ hart: 0, juno: 1 });
  check(
    'a closed place takes no new grades',
    isRefused(await rate(three, 1, { sted: 'hart' }), 400, 'lukket'),
  );
  const closed = await remove(1, 'hart');
  check('its rating can be taken back', closed.data.slettet === true, closed);
  check(
    'a place off the list takes no new grades',
    isRefused(await rate(four, 1, { sted: 'rondo' }), 400, 'input'),
  );
  check('and says nothing to others', isRefused(await remove(2, 'rondo'), 400, 'input'));
  const gone = await remove(1, 'rondo');
  check(
    'but whoever rated it can take the rating back',
    same(gone, { status: 200, data: { slettet: true, folk: [0, null] } }) && rowsToday() === 0,
    gone,
  );
  check('once', isRefused(await remove(1, 'rondo'), 400, 'input'));
};

/** The trace of a network must not say which rating it came with, whoever has the database. */
const keepsTheNetworkApart = async ({ data, client, rate, proofs }) => {
  const stored = sql => rowsOf(data, 'bedom', sql);
  const codes = () => stored('SELECT nogle FROM spor ORDER BY rowid').map(({ nogle }) => nogle);
  const ready = await proofs(9);
  for (const [i, proof] of ready.slice(0, 8).entries()) await rate(proof, i, { sted: places[i] });
  const columns = stored('SELECT * FROM spor').map(row => Object.keys(row).join());
  check('a trace is a code and a day', columns.length === 8 && new Set(columns).size === 1);
  check('in no other order than their own', same(codes(), codes().toSorted()), codes());
  const days = stored('SELECT dag FROM spor').map(({ dag }) => dag);
  const date = Number(today.replaceAll('-', ''));
  check('the day is hidden', new Set(days).size === 8 && !days.includes(date), days);

  // The database as version 2 left it: one row for each rating, in step with it, and the time.
  const [recent, old] = [29, 31].map(age => Math.floor(Date.now() / 1000) - age * 86400);
  const [first, second, ...others] = codes().toReversed();
  inDatabase(data, 'bedom', db => {
    db.exec('PRAGMA secure_delete = OFF; DROP TABLE spor; PRAGMA application_id = 0');
    db.exec('CREATE TABLE spor (nogle TEXT NOT NULL, t INTEGER NOT NULL)');
    db.exec('CREATE INDEX spor_nogle ON spor (nogle, t); PRAGMA user_version = 2');
    const insert = db.prepare('INSERT INTO spor VALUES (?, ?)');
    for (const code of others) insert.run(code, recent);
    for (const code of [first, first, second]) insert.run(code, old);
  });
  const twenty = Array.from({ length: 20 }, () => client.get());
  const answers = await Promise.all(twenty);
  check(
    'traces from before are moved while 20 ask',
    answers.every(({ status }) => status === 200),
  );
  const moved = codes();
  check('all of them, in order', moved.length === 9 && same(moved, moved.toSorted()), moved);
  check('and the ratings are untouched', stored('SELECT * FROM bedom').length === 8);
  const again = await rate(ready[8], 20, { sted: places[0] });
  check('rating goes on', again.status === 200, again);
  check('those over 30 days are deleted', codes().length === 7, codes());
};

const agreesWithThePage = () => {
  const steps = [1, 2, 3, 4, 5, 6];
  const pairs = steps.flatMap(a => steps.map(b => [a, b]));
  const grades = steps.flatMap(bolle =>
    pairs.flatMap(([ost, smor]) =>
      pairs.map(([kaffe, sodt]) => ({ bolle, ost, smor, kaffe, sodt })),
    ),
  );
  const work = `require $argv[1];
    $scores = fn(array $grades) => [bun_score($grades), coffee_score($grades)];
    echo json_encode(array_map($scores, json_decode(stream_get_contents(STDIN), true)));`;
  const { stdout, stderr } = spawnSync(
    'php',
    ['-r', work, '--', path.join(SITE, 'api/lib/ratings.php')],
    { input: JSON.stringify(grades), encoding: 'utf8' },
  );
  const server = stdout ? JSON.parse(stdout) : [];
  const apart = grades.filter((one, i) => !same(server[i], [bmoScore(one), kitScore(one)]));
  check('the page and the server work out the same score', !apart.length, apart[0] ?? stderr);
};

agreesWithThePage();
const [site, crowdedSite, seededSite, changedSite, apartSite] = await Promise.all(
  Array.from({ length: 5 }, openSite),
);
await Promise.all([
  (async () => {
    await refusesBadRequests(site);
    const proof = await refusesBadProofs(site);
    await refusesBadGrades(site, proof);
    await countsRatings(site, proof);
    await trimsTheEnds(site);
    await holdsTheLimits(site);
  })(),
  standsTheRush(crowdedSite),
  givesTheTeamATool(seededSite),
  letsGoOfOldPlaces(changedSite),
  keepsTheNetworkApart(apartSite),
]);
finish();
