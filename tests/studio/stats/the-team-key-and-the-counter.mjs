import fs from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import { PHONE, canon, check, print, shared } from './common.mjs';

export async function theFirstMember() {
  let dbFile;
  ({
    base: shared.base,
    dbFile,
    php: shared.php,
    studio: shared.studio,
    read: shared.read,
    sql: shared.sql,
    insert: shared.insert,
    count: shared.count,
    call: shared.call,
    mods: shared.mods,
    go: shared.go,
    gem: shared.gem,
    signGem: shared.signGem,
    open: shared.open,
    sent: shared.sent,
    record: shared.record,
  } = shared.t);

  const minute = new Date().getMinutes();
  if (minute >= 58) await pause((61 - minute) * 60000);

  shared.T = JSON.parse(
    shared.php(`date_default_timezone_set('Europe/Copenhagen');
      $out = ['hour' => (int) date('G')];
      $today = new DateTimeImmutable('today');
      foreach ([0, 1, 2, 3, 100] as $n) {
        $day = $today->modify("-$n days");
        $out["d$n"] = $day->format('Y-m-d');
        foreach ([9, 10, 12, 14, 15, 21, 23] as $h) {
          $out["t{$n}_$h"] = $day->setTime($h, 0)->getTimestamp();
        }
      }
      $out['old'] = $today->modify('-26 months')->format('Y-m-d');
      echo json_encode($out);`),
  );
  shared.D = n => shared.T[`d${n}`];
  shared.expected = {};
  shared.remember = (dag, hour, counts) => {
    const day = (shared.expected[dag] ??= {
      taeller: {},
      besoeg: Array(24).fill(0),
      side: Array(24).fill(0),
    });
    for (const [felt, values] of Object.entries(counts)) {
      for (const [value, n] of Object.entries(values)) {
        day.taeller[felt] ??= {};
        day.taeller[felt][value] = (day.taeller[felt][value] ?? 0) + n;
        if (felt === 'besoeg') day.besoeg[hour] += n;
        if (felt === 'side') day.side[hour] += n;
      }
    }
  };
  shared.put = (n, hour, counts) => {
    shared.insert(shared.T[`t${n}_${hour}`], counts);
    shared.remember(shared.D(n), hour, counts);
  };
  shared.sameDay = (got, dag) =>
    Boolean(got) &&
    canon(got.taeller) === canon(shared.expected[dag].taeller) &&
    canon(got.timer.besoeg) === canon(shared.expected[dag].besoeg) &&
    canon(got.timer.side) === canon(shared.expected[dag].side);
  shared.wrongDays = (model, list) =>
    list
      .filter(n => !shared.sameDay(model.days?.[shared.D(n)], shared.D(n)))
      .map(n => ({
        dag: shared.D(n),
        got: model.days?.[shared.D(n)] ?? null,
        want: shared.expected[shared.D(n)],
      }));
  shared.load = (page, options) =>
    shared.mods(
      page,
      async (m, o) => {
        const model = await m.stats.loadStats(o);
        return {
          ready: model.ready === true,
          locked: model.locked === true,
          mismatch: model.mismatch === true,
          error: model.error ? String(model.error.code ?? model.error.message) : null,
          today: model.today ?? null,
          hour: model.hour ?? null,
          failed: model.failed ?? null,
          minutes: model.minutes ?? [],
          days: model.days ? Object.fromEntries(model.days) : null,
        };
      },
      options,
    );
  shared.revOf = dag => shared.sql('SELECT rev FROM dag WHERE dag = ?', [dag])[0]?.rev ?? null;
  shared.keyLines = async page =>
    (await shared.call(page, 'logbog', null, '&antal=100')).body.linjer.filter(
      line => line.art === 'noegle' && line.tekst?.statistik,
    );
  shared.lineText = (page, line) =>
    shared.mods(
      page,
      (m, item) =>
        m.log
          .lineParts(item)
          .map(part =>
            part !== null && typeof part === 'object' ? part.textContent : String(part),
          )
          .join(''),
      line,
    );
  const myKey = page =>
    shared.mods(page, async m => m.b64.encode((await m.keys.statsKeys()).publicKey));

  check('store: no statistics file before anyone unlocks', !fs.existsSync(dbFile));
  const anonymous = await fetch(`${shared.base}/api.php?h=statistik`, {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  });
  check('api: statistik needs a session', anonymous.status === 401, anonymous.status);
  check('store: asking without a session makes no file', !fs.existsSync(dbFile));

  shared.pA = await shared.t.openPage('A');
  await shared.t.join(shared.pA, shared.t.inviteCode('Test A'));
  const stateA = await shared.t.waitState(shared.pA, state => state.locked === false);
  check('first member: unlocks', stateA.locked === false, JSON.stringify(stateA));
  let stored = null;
  for (let attempt = 0; attempt < 100 && !stored; attempt += 1) {
    if (fs.existsSync(dbFile)) stored = shared.sql('SELECT hex(pk) AS pk FROM noegle')[0] ?? null;
    if (!stored) await pause(100);
  }
  shared.storedKey = () => {
    const row = shared.sql('SELECT hex(pk) AS pk FROM noegle')[0];
    return row ? Buffer.from(row.pk, 'hex').toString('base64url') : null;
  };
  shared.mine = await myKey(shared.pA);
  check(
    'key: Hjem registers the team statistics key by itself',
    shared.storedKey() === shared.mine,
    shared.storedKey(),
  );
  check(
    'key: registered with one request',
    shared.sent('A', 'statistik-noegle') === 1,
    shared.sent('A', 'statistik-noegle'),
  );
  check(
    'store: stat.sqlite is 0600',
    (fs.statSync(dbFile).mode & 0o777) === 0o600,
    (fs.statSync(dbFile).mode & 0o777).toString(8),
  );
  check(
    'store: schema version 1',
    JSON.stringify(shared.sql('PRAGMA user_version')) === JSON.stringify([{ user_version: 1 }]),
  );
  shared.lines = await shared.keyLines(shared.pA);
  check(
    'logbog: one line says the key was set, with its fingerprint',
    shared.lines.length === 1 &&
      shared.lines[0].tekst.statistik === 'sat' &&
      shared.lines[0].tekst.aftryk === print(shared.mine),
    JSON.stringify(shared.lines),
  );
  const setText = shared.lines[0] ? await shared.lineText(shared.pA, shared.lines[0]) : '';
  check(
    'logbog: the line reads as a statistics key line',
    /satte statistikkens nøgle, fingeraftryk/.test(setText) && !/enhedsnøgle/.test(setText),
    setText,
  );
  check('logbog: the chain is whole', (await shared.call(shared.pA, 'logbog')).body.hel === true);
}

export async function counting() {
  shared.put(3, 10, {
    side: { forside: 5, kort: 2 },
    besoeg: { '': 3 },
    indgang: { forside: 3 },
    kilde: { instagram: 2, direkte: 1 },
    enhed: { telefon: 2, computer: 1 },
    brug: { kort: 3, 'spil-fang': 1 },
  });
  shared.put(3, 21, {
    side: { forside: 1 },
    besoeg: { '': 1 },
    indgang: { forside: 1 },
    kilde: { google: 1 },
    enhed: { computer: 1 },
  });
  shared.put(100, 12, {
    side: { forside: 1 },
    besoeg: { '': 1 },
    indgang: { forside: 1 },
    kilde: { tiktok: 1 },
    enhed: { telefon: 1 },
  });
  shared.count({ side: 'forside', ny: true, fra: 'l.instagram.com' }, PHONE);
  shared.count({ side: 'forside', ny: false, fra: '' }, PHONE);
  shared.remember(shared.D(0), shared.T.hour, {
    side: { forside: 2 },
    besoeg: { '': 1 },
    indgang: { forside: 1 },
    kilde: { instagram: 1 },
    enhed: { telefon: 1 },
  });
  const sealedByCounter = shared.sql(
    'SELECT t, length(boks) AS n, hex(substr(boks, 1, 1)) AS v FROM time ORDER BY t',
  );
  check(
    'counter: the public counter seals the three closed hours',
    canon(sealedByCounter.map(row => row.t)) ===
      canon([shared.T.t100_12, shared.T.t3_10, shared.T.t3_21]) &&
      sealedByCounter.every(row => row.v === '01' && (row.n - 61) % 256 === 0),
    JSON.stringify(sealedByCounter),
  );
  check(
    'counter: only the current hour stays open',
    shared.sql('SELECT DISTINCT t FROM taeller').length === 1,
    JSON.stringify(shared.sql('SELECT DISTINCT t FROM taeller')),
  );
  shared.put(2, 14, {
    side: { wrapped: 2 },
    besoeg: { '': 2 },
    indgang: { wrapped: 2 },
    kilde: { andet: 2 },
    andet: { 'example.org': 2 },
    enhed: { telefon: 2 },
    brug: { sang: 1 },
  });
  shared.put(1, 23, {
    side: { indeks: 1 },
    besoeg: { '': 1 },
    indgang: { indeks: 1 },
    kilde: { ek: 1 },
    enhed: { computer: 1 },
  });

  shared.first = await shared.load(shared.pA, { days: 70 });
  check(
    'load: ready, nothing failed',
    shared.first.ready && shared.first.failed === 0,
    JSON.stringify(shared.first).slice(0, 300),
  );
  check(
    'load: today and the hour follow Copenhagen',
    shared.first.today === shared.D(0) && shared.first.hour === shared.T.hour,
    `${shared.first.today} ${shared.first.hour}`,
  );
}
