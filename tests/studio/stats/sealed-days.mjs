import path from 'node:path';
import { canon, check, dummy, shared } from './common.mjs';

export async function loading() {
  for (const n of [100, 3, 2, 1, 0]) {
    check(
      `load: ${n} days ago opens to the counted numbers`,
      shared.sameDay(shared.first.days?.[shared.D(n)], shared.D(n)),
      JSON.stringify(shared.first.days?.[shared.D(n)]),
    );
  }
  check(
    'load: the two page views of the last minutes are there',
    shared.first.minutes.reduce((sum, [, n]) => sum + n, 0) === 2,
    JSON.stringify(shared.first.minutes),
  );
  check(
    'store: every closed hour is rolled into a day',
    shared.sql('SELECT COUNT(*) AS n FROM time')[0].n === 0,
  );
  const dayRows = shared.sql('SELECT dag, rev, hex(boks) AS boks FROM dag ORDER BY dag');
  check(
    'store: four sealed days at rev 1, team key 1',
    canon(dayRows.map(row => [row.dag, row.rev])) ===
      canon([
        [shared.D(100), 1],
        [shared.D(3), 1],
        [shared.D(2), 1],
        [shared.D(1), 1],
      ]) && dayRows.every(row => row.boks.startsWith('0101')),
    JSON.stringify(dayRows.map(row => [row.dag, row.rev, row.boks.slice(0, 6)])),
  );
  const plainWords = ['instagram', 'forside', 'example.org', 'besoeg'].map(word =>
    Buffer.from(word).toString('hex').toUpperCase(),
  );
  check(
    'store: no counted word is readable in a sealed day',
    dayRows.every(row => plainWords.every(word => !row.boks.includes(word))),
  );
  check(
    'store: the open hour is the only plain one',
    shared.sql('SELECT DISTINCT t FROM taeller').length === 1,
  );

  const postsBefore = shared.sent('A', 'statistik-gem');
  const second = await shared.load(shared.pA, { days: 70 });
  check(
    'reload: nothing new is saved',
    shared.sent('A', 'statistik-gem') === postsBefore,
    shared.sent('A', 'statistik-gem') - postsBefore,
  );
  check(
    'reload: the same numbers, and 70 days leave out the oldest',
    shared.wrongDays(second, [3, 2, 1, 0]).length === 0 && !second.days?.[shared.D(100)],
    JSON.stringify(shared.wrongDays(second, [3, 2, 1, 0])),
  );

  shared.put(3, 15, { side: { forside: 1 } });
  const third = await shared.load(shared.pA, { days: 70 });
  check(
    'fold: a late hour adds to its day',
    shared.sameDay(third.days?.[shared.D(3)], shared.D(3)),
    JSON.stringify(third.days?.[shared.D(3)]),
  );
  check('fold: the day moves to rev 2', shared.revOf(shared.D(3)) === 2, shared.revOf(shared.D(3)));

  shared.put(2, 9, {
    side: { kort: 3 },
    besoeg: { '': 2 },
    indgang: { kort: 2 },
    kilde: { facebook: 2 },
    enhed: { telefon: 2 },
  });
  const pair = await shared.mods(
    shared.pA,
    async (m, dag) => {
      const both = await Promise.all([
        m.stats.loadStats({ days: 70 }),
        m.stats.loadStats({ days: 70 }),
      ]);
      return both.map(model => model.days.get(dag));
    },
    shared.D(2),
  );
  check(
    'race: two loads at once both end with the right day',
    pair.every(day => shared.sameDay(day, shared.D(2))),
    JSON.stringify(pair),
  );
  const afterRace = await shared.load(shared.pA, { days: 70 });
  check(
    'race: no hour is counted twice',
    shared.sameDay(afterRace.days?.[shared.D(2)], shared.D(2)),
    JSON.stringify(afterRace.days?.[shared.D(2)]),
  );
  check('race: the day was saved once', shared.revOf(shared.D(2)) === 2, shared.revOf(shared.D(2)));

  shared.r3 = shared.revOf(shared.D(3));
  shared.r2 = shared.revOf(shared.D(2));
  shared.r1 = shared.revOf(shared.D(1));
}

async function aStaleSaveIsRefused() {
  shared.reply = await shared.gem(shared.pA, {
    dage: [
      { dag: shared.D(3), rev: shared.r3, boks: dummy() },
      { dag: shared.D(2), rev: shared.r2 + 5, boks: dummy() },
    ],
    timer: [],
  });
  check(
    'gem: a stale rev on the second day is 409 optaget',
    shared.reply.status === 409 && shared.reply.body.fejl === 'optaget',
    JSON.stringify(shared.reply),
  );
  check(
    'gem: and the first day is not saved either',
    shared.revOf(shared.D(3)) === shared.r3,
    shared.revOf(shared.D(3)),
  );
  shared.reply = await shared.gem(shared.pA, {
    dage: [{ dag: shared.D(1), rev: shared.r1, boks: dummy() }],
    timer: [999999],
  });
  check(
    'gem: an hour that is gone is 409 optaget',
    shared.reply.status === 409 && shared.reply.body.fejl === 'optaget',
    JSON.stringify(shared.reply),
  );
  check('gem: and the day is not saved', shared.revOf(shared.D(1)) === shared.r1);
}

async function eachBadFieldIsRefused() {
  const refused = [
    ['today', { dage: [{ dag: shared.D(0), rev: 0, boks: dummy() }], timer: [] }, 'dag'],
    [
      'older than 25 months',
      { dage: [{ dag: shared.T.old, rev: 0, boks: dummy() }], timer: [] },
      'dag',
    ],
    ['not a date', { dage: [{ dag: '2026-02-30', rev: 0, boks: dummy() }], timer: [] }, 'dag'],
    [
      'the same day twice',
      {
        dage: [
          { dag: shared.D(1), rev: shared.r1, boks: dummy() },
          { dag: shared.D(1), rev: shared.r1, boks: dummy() },
        ],
        timer: [],
      },
      'dag',
    ],
    [
      'a short box',
      { dage: [{ dag: shared.D(1), rev: shared.r1, boks: dummy(1, 10) }], timer: [] },
      'boks',
    ],
    ['a negative rev', { dage: [{ dag: shared.D(1), rev: -1, boks: dummy() }], timer: [] }, 'rev'],
    [
      'hour id 0',
      { dage: [{ dag: shared.D(1), rev: shared.r1, boks: dummy() }], timer: [0] },
      'timer',
    ],
    ['nothing at all', { dage: [], timer: [] }, 'dage'],
    ['hours without a day', { dage: [], timer: [1] }, 'dage'],
  ];
  for (const [name, body, field] of refused) {
    shared.reply = await shared.gem(shared.pA, body);
    check(
      `gem: ${name} is 422 ${field}`,
      shared.reply.status === 422 && shared.reply.body.felt === field,
      JSON.stringify(shared.reply),
    );
  }
  shared.reply = await shared.gem(shared.pA, {
    dage: [{ dag: shared.D(1), rev: shared.r1, boks: dummy(2) }],
    timer: [],
  });
  check(
    'gem: another team key is 403 laast',
    shared.reply.status === 403 && shared.reply.body.fejl === 'laast',
    JSON.stringify(shared.reply),
  );
}

async function aBadSignatureIsRefused() {
  const withSig = await shared.signGem(shared.pA, {
    dage: [{ dag: shared.D(1), rev: shared.r1, boks: dummy() }],
    timer: [],
  });
  shared.reply = await shared.call(shared.pA, 'statistik-gem', { dage: withSig.dage, timer: [] });
  check(
    'gem: without a signature is 422 sig',
    shared.reply.status === 422 && shared.reply.body.felt === 'sig',
    JSON.stringify(shared.reply),
  );
  shared.reply = await shared.call(shared.pA, 'statistik-gem', { ...withSig, sig: dummy(1, 62) });
  check(
    'gem: a forged signature is 422 sig',
    shared.reply.status === 422 && shared.reply.body.felt === 'sig',
    JSON.stringify(shared.reply),
  );
  shared.reply = await shared.call(shared.pA, 'statistik-gem', {
    ...withSig,
    dage: [{ ...withSig.dage[0], boks: dummy() }],
  });
  check(
    'gem: a box swapped after signing is 422 sig',
    shared.reply.status === 422 && shared.reply.body.felt === 'sig',
    JSON.stringify(shared.reply),
  );
  check(
    'gem: and nothing was saved',
    shared.revOf(shared.D(1)) === shared.r1,
    shared.revOf(shared.D(1)),
  );
  const strayHour = Number(
    shared.php(
      `${shared.open} ${shared.read} $s = $db->prepare('INSERT INTO time (t, boks) VALUES (?, ?)'); $s->bindValue(1, $in, PDO::PARAM_INT); $s->bindValue(2, "\\x01" . random_bytes(80), PDO::PARAM_LOB); $s->execute(); echo $db->lastInsertId();`,
      shared.T.t3_10,
    ),
  );
  shared.reply = await shared.gem(shared.pA, {
    dage: [{ dag: shared.D(1), rev: shared.r1, boks: dummy() }],
    timer: [strayHour],
  });
  check(
    'gem: an hour from another day is 422 timer',
    shared.reply.status === 422 && shared.reply.body.felt === 'timer',
    JSON.stringify(shared.reply),
  );
  check(
    'gem: and the stray hour is kept',
    shared.sql('SELECT COUNT(*) AS n FROM time WHERE id = ?', [strayHour])[0].n === 1,
  );
  shared.sql('DELETE FROM time WHERE id = ?', [strayHour]);
  for (const [query, field] of [
    ['&dage=801', 'dage'],
    ['&dage=-1', 'dage'],
    ['&timer=alt', 'timer'],
  ]) {
    shared.reply = await shared.call(shared.pA, 'statistik', null, query);
    check(
      `api: statistik${query} is 422`,
      shared.reply.status === 422 && shared.reply.body.felt === field,
      JSON.stringify(shared.reply),
    );
  }
  shared.php(
    `${shared.read} $db = new PDO('sqlite:' . getenv('BMO_DATA') . '/stat.sqlite'); $s = $db->prepare('INSERT INTO dag (dag, boks, rev, aendret) VALUES (?, ?, 1, 0)'); $s->bindValue(1, $in); $s->bindValue(2, "\\x01\\x01" . random_bytes(40), PDO::PARAM_LOB); $s->execute();`,
    shared.T.old,
  );
  shared.put(1, 9, { side: { forside: 1 } });
  shared.pruned = await shared.load(shared.pA, { days: 70 });
}

export async function savingIsRefused() {
  await aStaleSaveIsRefused();
  await eachBadFieldIsRefused();
  await aBadSignatureIsRefused();
}

export async function pruning() {
  check(
    'prune: a day older than 25 months is deleted at the next save',
    shared.revOf(shared.T.old) === null,
  );
  check(
    'prune: the stored days still open after the refused saves',
    shared.wrongDays(shared.pruned, [3, 2, 1]).length === 0,
    JSON.stringify(shared.wrongDays(shared.pruned, [3, 2, 1])),
  );

  shared.listFile = path.join(shared.t.data, 'nyhed.sqlite');
  shared.list = (query, params = []) =>
    shared.php(
      `$db = new PDO('sqlite:' . getenv('BMO_DATA') . '/nyhed.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]); ${shared.read} $s = $db->prepare($in[0]); $s->execute($in[1]);`,
      [query, params],
    );
  shared.reply = await shared.call(shared.pA, 'nyhedsbrev', null);
  check(
    'nyhedsbrev: no list yet gives an empty list',
    shared.reply.status === 200 && canon(shared.reply.body) === canon({ ok: true, tilmeldte: [] }),
    JSON.stringify(shared.reply),
  );
}
