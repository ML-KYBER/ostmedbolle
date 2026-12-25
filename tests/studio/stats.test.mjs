import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit } from '../support/browsers.mjs';
import { ROOT } from '../support/paths.mjs';

const build = path.resolve(ROOT, process.env.STUDIO_BUILD || 'studio/dist');
const counter = path.join(ROOT, 'site/api/lib/statistics.php');
let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : `: ${String(detail).slice(0, 400)}`}`);
}

const AUTHENTICATOR = {
  protocol: 'ctap2',
  ctap2Version: 'ctap2_1',
  transport: 'internal',
  hasResidentKey: true,
  hasUserVerification: true,
  isUserVerified: true,
  hasPrf: true,
  automaticPresenceSimulation: true,
};

const PHONE = {
  REQUEST_METHOD: 'POST',
  HTTP_HOST: 'ostmedbolle.dk',
  HTTP_USER_AGENT:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0',
};

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function portOpen(port) {
  return new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function sortDeep(value) {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(key => [key, sortDeep(value[key])]),
    );
  }
  return value;
}

const canon = value => JSON.stringify(sortDeep(value));

function watch() {
  document.addEventListener('securitypolicyviolation', event =>
    window.__statsTest(`${event.violatedDirective} ${event.blockedURI}`),
  );
}

async function main() {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-stats-site-'));
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-stats-data-'));
  const dbFile = path.join(data, 'stat.sqlite');
  for (const part of ['public', 'app']) {
    fs.cpSync(path.join(build, part), path.join(site, part), {
      recursive: true,
      filter: source => !path.basename(source).startsWith('._'),
    });
  }
  const port = Number(process.argv[2]) || (await freePort());
  if (await portOpen(port)) {
    console.log(`port ${port} is busy`);
    console.log('ok 0, fail 1');
    process.exit(1);
  }
  const env = {
    ...process.env,
    STUDIO_DATA: data,
    BMO_DATA: data,
    STUDIO_APP: path.join(site, 'app'),
  };
  const server = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(site, 'public'),
      path.join(ROOT, 'tests/support/studio-router.php'),
    ],
    {
      env: { ...env, STUDIO_PORT: String(port), PHP_CLI_SERVER_WORKERS: '4' },
      stdio: 'ignore',
      detached: true,
    },
  );
  for (let attempt = 0; attempt < 100 && !(await portOpen(port)); attempt += 1) await pause(100);
  const base = `http://localhost:${port}`;

  const php = (code, input) => {
    const run = spawnSync('php', ['-r', code], {
      encoding: 'utf8',
      input: JSON.stringify(input ?? null),
      timeout: 30000,
      env: { ...env, STUDIO_TEST: '1' },
    });
    if (run.status !== 0) throw new Error(`php: ${run.stderr || run.stdout}`);
    return run.stdout;
  };
  const read = '$in = json_decode(stream_get_contents(STDIN), true);';
  const open = `$db = new PDO('sqlite:' . getenv('BMO_DATA') . '/stat.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]); $db->exec('PRAGMA busy_timeout = 5000');`;
  const studio = "require getenv('STUDIO_APP') . '/start.php';";
  const sql = (query, params = []) =>
    JSON.parse(
      php(
        `${open} ${read} $s = $db->prepare($in[0]); $s->execute($in[1]); echo json_encode($s->fetchAll(PDO::FETCH_ASSOC));`,
        [query, params],
      ),
    );
  const insert = (t, counts) =>
    php(
      `${open} ${read} $add = $db->prepare('INSERT INTO taeller (t, felt, vaerdi, n) VALUES (?, ?, ?, ?) ON CONFLICT (t, felt, vaerdi) DO UPDATE SET n = n + excluded.n'); foreach ($in['c'] as $f => $vs) { foreach ($vs as $v => $n) { $add->execute([$in['t'], $f, (string) $v, $n]); } }`,
      { t, c: counts },
    );
  const count = (side, headers) =>
    php(
      `require '${counter}'; ${read} $_SERVER = [...$_SERVER, ...$in[1]]; count_page_view(page_view($in[0]));`,
      [side, headers],
    );
  const cli = (...args) => {
    const run = spawnSync('php', [path.join(site, 'app/studio_admin.php'), ...args], {
      encoding: 'utf8',
      timeout: 30000,
      env: { ...env, STUDIO_TEST: '1' },
    });
    return run.stdout ?? '';
  };
  const inviteCode = name => /#invit=([A-Za-z0-9_-]{43})/.exec(cli('inviter', name))?.[1];

  const record = { bodies: [], errors: [], violations: [] };
  const browser = await chromium.launch();
  const contexts = [];
  const openPage = async who => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    contexts.push(context);
    await context.exposeBinding('__statsTest', (source, value) => record.violations.push(value));
    await context.addInitScript(watch);
    const page = await context.newPage();
    page.on('request', request =>
      record.bodies.push({ who, url: request.url(), body: request.postData() ?? '' }),
    );
    page.on('pageerror', error => record.errors.push(`${who}: ${error.message}`));
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: AUTHENTICATOR });
    return page;
  };
  const join = async (page, code) => {
    await page.goto(`${base}/#invit=${code}`);
    await page.waitForSelector('#invit:not([hidden])', { timeout: 10000 });
    await page.click('#invit-knap');
    await page.waitForSelector('body[data-vis="app"]', { timeout: 20000 });
  };
  const waitState = async (page, test) => {
    let last = null;
    for (let attempt = 0; attempt < 150; attempt += 1) {
      last = await page.evaluate(() =>
        import('/assets/js/core/state.js').then(({ state }) => ({
          locked: state.locked,
          reason: state.lockReason ?? null,
        })),
      );
      if (test(last)) return last;
      await pause(100);
    }
    return last;
  };
  const call = (page, h, body, query = '') =>
    page.evaluate(
      ([url, payload]) =>
        fetch(
          url,
          payload === null
            ? {}
            : {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              },
        ).then(async response => ({ status: response.status, body: await response.json() })),
      [`/api.php?h=${h}${query}`, body ?? null],
    );
  const mods = (page, fn, arg) =>
    page.evaluate(`(async () => {
      const m = window.__statsModules ?? (window.__statsModules = {
        keys: await import('/assets/js/keys/e2e-keys.js'),
        stats: await import('/assets/js/stats/stats-data.js'),
        b64: await import('/assets/js/core/base64url.js'),
        log: await import('/assets/js/security/log-lines.js'),
        shell: await import('/assets/js/core/shell.js'),
      });
      return (${fn.toString()})(m, ${JSON.stringify(arg ?? null)});
    })()`);
  const go = (page, hash) => mods(page, (m, target) => m.shell.navigate(target), hash);
  const signGem = (page, body) =>
    mods(
      page,
      async (m, payload) => {
        const text = `bmo-stat/v1/gem|${payload.dage.map(day => `${day.dag}.${day.rev}.${day.boks}`).join(',')}|${payload.timer.join(',')}`;
        return { ...payload, sig: m.b64.encode(await m.keys.signers().ed(text)) };
      },
      body,
    );
  const gem = async (page, body) => call(page, 'statistik-gem', await signGem(page, body));
  const sent = (who, h) =>
    record.bodies.filter(item => item.who === who && new URL(item.url).searchParams.get('h') === h)
      .length;

  try {
    await run({
      base,
      data,
      dbFile,
      php,
      studio,
      read,
      sql,
      insert,
      count,
      inviteCode,
      openPage,
      join,
      waitState,
      call,
      mods,
      go,
      gem,
      signGem,
      open,
      sent,
      record,
    });
  } catch (error) {
    check('no exception', false, error?.stack ?? error);
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    await browser.close();
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {}
    for (let attempt = 0; attempt < 50 && (await portOpen(port)); attempt += 1) await pause(100);
    if (await portOpen(port)) {
      try {
        process.kill(-server.pid, 'SIGKILL');
      } catch {}
    }
    fs.rmSync(site, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
}

async function run(t) {
  const {
    base,
    dbFile,
    php,
    studio,
    read,
    sql,
    insert,
    count,
    call,
    mods,
    go,
    gem,
    signGem,
    open,
    sent,
    record,
  } = t;

  const minute = new Date().getMinutes();
  if (minute >= 58) await pause((61 - minute) * 60000);

  const T = JSON.parse(
    php(`date_default_timezone_set('Europe/Copenhagen');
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
  const D = n => T[`d${n}`];
  const expected = {};
  const remember = (dag, hour, counts) => {
    const day = (expected[dag] ??= {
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
  const put = (n, hour, counts) => {
    insert(T[`t${n}_${hour}`], counts);
    remember(D(n), hour, counts);
  };
  const sameDay = (got, dag) =>
    Boolean(got) &&
    canon(got.taeller) === canon(expected[dag].taeller) &&
    canon(got.timer.besoeg) === canon(expected[dag].besoeg) &&
    canon(got.timer.side) === canon(expected[dag].side);
  const wrongDays = (model, list) =>
    list
      .filter(n => !sameDay(model.days?.[D(n)], D(n)))
      .map(n => ({ dag: D(n), got: model.days?.[D(n)] ?? null, want: expected[D(n)] }));
  const load = (page, options) =>
    mods(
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
  const revOf = dag => sql('SELECT rev FROM dag WHERE dag = ?', [dag])[0]?.rev ?? null;
  const keyLines = async page =>
    (await call(page, 'logbog', null, '&antal=100')).body.linjer.filter(
      line => line.art === 'noegle' && line.tekst?.statistik,
    );
  const lineText = (page, line) =>
    mods(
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
  const myKey = page => mods(page, async m => m.b64.encode((await m.keys.statsKeys()).publicKey));
  const print = key =>
    createHash('sha256').update(Buffer.from(key, 'base64url')).digest('hex').slice(0, 16);
  const dummy = (nr = 1, size = 40) =>
    Buffer.concat([Buffer.from([1, nr]), randomBytes(size)]).toString('base64url');

  check('store: no statistics file before anyone unlocks', !fs.existsSync(dbFile));
  const anonymous = await fetch(`${base}/api.php?h=statistik`, {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  });
  check('api: statistik needs a session', anonymous.status === 401, anonymous.status);
  check('store: asking without a session makes no file', !fs.existsSync(dbFile));

  const pA = await t.openPage('A');
  await t.join(pA, t.inviteCode('Test A'));
  const stateA = await t.waitState(pA, state => state.locked === false);
  check('first member: unlocks', stateA.locked === false, JSON.stringify(stateA));
  let stored = null;
  for (let attempt = 0; attempt < 100 && !stored; attempt += 1) {
    if (fs.existsSync(dbFile)) stored = sql('SELECT hex(pk) AS pk FROM noegle')[0] ?? null;
    if (!stored) await pause(100);
  }
  const storedKey = () => {
    const row = sql('SELECT hex(pk) AS pk FROM noegle')[0];
    return row ? Buffer.from(row.pk, 'hex').toString('base64url') : null;
  };
  const mine = await myKey(pA);
  check('key: Hjem registers the team statistics key by itself', storedKey() === mine, storedKey());
  check(
    'key: registered with one request',
    sent('A', 'statistik-noegle') === 1,
    sent('A', 'statistik-noegle'),
  );
  check(
    'store: stat.sqlite is 0600',
    (fs.statSync(dbFile).mode & 0o777) === 0o600,
    (fs.statSync(dbFile).mode & 0o777).toString(8),
  );
  check(
    'store: schema version 1',
    JSON.stringify(sql('PRAGMA user_version')) === JSON.stringify([{ user_version: 1 }]),
  );
  let lines = await keyLines(pA);
  check(
    'logbog: one line says the key was set, with its fingerprint',
    lines.length === 1 &&
      lines[0].tekst.statistik === 'sat' &&
      lines[0].tekst.aftryk === print(mine),
    JSON.stringify(lines),
  );
  const setText = lines[0] ? await lineText(pA, lines[0]) : '';
  check(
    'logbog: the line reads as a statistics key line',
    /satte statistikkens nøgle, fingeraftryk/.test(setText) && !/enhedsnøgle/.test(setText),
    setText,
  );
  check('logbog: the chain is whole', (await call(pA, 'logbog')).body.hel === true);

  put(3, 10, {
    side: { forside: 5, kort: 2 },
    besoeg: { '': 3 },
    indgang: { forside: 3 },
    kilde: { instagram: 2, direkte: 1 },
    enhed: { telefon: 2, computer: 1 },
    brug: { kort: 3, 'spil-fang': 1 },
  });
  put(3, 21, {
    side: { forside: 1 },
    besoeg: { '': 1 },
    indgang: { forside: 1 },
    kilde: { google: 1 },
    enhed: { computer: 1 },
  });
  put(100, 12, {
    side: { forside: 1 },
    besoeg: { '': 1 },
    indgang: { forside: 1 },
    kilde: { tiktok: 1 },
    enhed: { telefon: 1 },
  });
  count({ side: 'forside', ny: true, fra: 'l.instagram.com' }, PHONE);
  count({ side: 'forside', ny: false, fra: '' }, PHONE);
  remember(D(0), T.hour, {
    side: { forside: 2 },
    besoeg: { '': 1 },
    indgang: { forside: 1 },
    kilde: { instagram: 1 },
    enhed: { telefon: 1 },
  });
  const sealedByCounter = sql(
    'SELECT t, length(boks) AS n, hex(substr(boks, 1, 1)) AS v FROM time ORDER BY t',
  );
  check(
    'counter: the public counter seals the three closed hours',
    canon(sealedByCounter.map(row => row.t)) === canon([T.t100_12, T.t3_10, T.t3_21]) &&
      sealedByCounter.every(row => row.v === '01' && (row.n - 61) % 256 === 0),
    JSON.stringify(sealedByCounter),
  );
  check(
    'counter: only the current hour stays open',
    sql('SELECT DISTINCT t FROM taeller').length === 1,
    JSON.stringify(sql('SELECT DISTINCT t FROM taeller')),
  );
  put(2, 14, {
    side: { wrapped: 2 },
    besoeg: { '': 2 },
    indgang: { wrapped: 2 },
    kilde: { andet: 2 },
    andet: { 'example.org': 2 },
    enhed: { telefon: 2 },
    brug: { sang: 1 },
  });
  put(1, 23, {
    side: { indeks: 1 },
    besoeg: { '': 1 },
    indgang: { indeks: 1 },
    kilde: { ek: 1 },
    enhed: { computer: 1 },
  });

  const first = await load(pA, { days: 70 });
  check(
    'load: ready, nothing failed',
    first.ready && first.failed === 0,
    JSON.stringify(first).slice(0, 300),
  );
  check(
    'load: today and the hour follow Copenhagen',
    first.today === D(0) && first.hour === T.hour,
    `${first.today} ${first.hour}`,
  );
  for (const n of [100, 3, 2, 1, 0]) {
    check(
      `load: ${n} days ago opens to the counted numbers`,
      sameDay(first.days?.[D(n)], D(n)),
      JSON.stringify(first.days?.[D(n)]),
    );
  }
  check(
    'load: the two page views of the last minutes are there',
    first.minutes.reduce((sum, [, n]) => sum + n, 0) === 2,
    JSON.stringify(first.minutes),
  );
  check(
    'store: every closed hour is rolled into a day',
    sql('SELECT COUNT(*) AS n FROM time')[0].n === 0,
  );
  const dayRows = sql('SELECT dag, rev, hex(boks) AS boks FROM dag ORDER BY dag');
  check(
    'store: four sealed days at rev 1, team key 1',
    canon(dayRows.map(row => [row.dag, row.rev])) ===
      canon([
        [D(100), 1],
        [D(3), 1],
        [D(2), 1],
        [D(1), 1],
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
    sql('SELECT DISTINCT t FROM taeller').length === 1,
  );

  const postsBefore = sent('A', 'statistik-gem');
  const second = await load(pA, { days: 70 });
  check(
    'reload: nothing new is saved',
    sent('A', 'statistik-gem') === postsBefore,
    sent('A', 'statistik-gem') - postsBefore,
  );
  check(
    'reload: the same numbers, and 70 days leave out the oldest',
    wrongDays(second, [3, 2, 1, 0]).length === 0 && !second.days?.[D(100)],
    JSON.stringify(wrongDays(second, [3, 2, 1, 0])),
  );

  put(3, 15, { side: { forside: 1 } });
  const third = await load(pA, { days: 70 });
  check(
    'fold: a late hour adds to its day',
    sameDay(third.days?.[D(3)], D(3)),
    JSON.stringify(third.days?.[D(3)]),
  );
  check('fold: the day moves to rev 2', revOf(D(3)) === 2, revOf(D(3)));

  put(2, 9, {
    side: { kort: 3 },
    besoeg: { '': 2 },
    indgang: { kort: 2 },
    kilde: { facebook: 2 },
    enhed: { telefon: 2 },
  });
  const pair = await mods(
    pA,
    async (m, dag) => {
      const both = await Promise.all([
        m.stats.loadStats({ days: 70 }),
        m.stats.loadStats({ days: 70 }),
      ]);
      return both.map(model => model.days.get(dag));
    },
    D(2),
  );
  check(
    'race: two loads at once both end with the right day',
    pair.every(day => sameDay(day, D(2))),
    JSON.stringify(pair),
  );
  const afterRace = await load(pA, { days: 70 });
  check(
    'race: no hour is counted twice',
    sameDay(afterRace.days?.[D(2)], D(2)),
    JSON.stringify(afterRace.days?.[D(2)]),
  );
  check('race: the day was saved once', revOf(D(2)) === 2, revOf(D(2)));

  const r3 = revOf(D(3));
  const r2 = revOf(D(2));
  const r1 = revOf(D(1));
  let reply = await gem(pA, {
    dage: [
      { dag: D(3), rev: r3, boks: dummy() },
      { dag: D(2), rev: r2 + 5, boks: dummy() },
    ],
    timer: [],
  });
  check(
    'gem: a stale rev on the second day is 409 optaget',
    reply.status === 409 && reply.body.fejl === 'optaget',
    JSON.stringify(reply),
  );
  check('gem: and the first day is not saved either', revOf(D(3)) === r3, revOf(D(3)));
  reply = await gem(pA, { dage: [{ dag: D(1), rev: r1, boks: dummy() }], timer: [999999] });
  check(
    'gem: an hour that is gone is 409 optaget',
    reply.status === 409 && reply.body.fejl === 'optaget',
    JSON.stringify(reply),
  );
  check('gem: and the day is not saved', revOf(D(1)) === r1);
  const refused = [
    ['today', { dage: [{ dag: D(0), rev: 0, boks: dummy() }], timer: [] }, 'dag'],
    ['older than 25 months', { dage: [{ dag: T.old, rev: 0, boks: dummy() }], timer: [] }, 'dag'],
    ['not a date', { dage: [{ dag: '2026-02-30', rev: 0, boks: dummy() }], timer: [] }, 'dag'],
    [
      'the same day twice',
      {
        dage: [
          { dag: D(1), rev: r1, boks: dummy() },
          { dag: D(1), rev: r1, boks: dummy() },
        ],
        timer: [],
      },
      'dag',
    ],
    ['another team key', { dage: [{ dag: D(1), rev: r1, boks: dummy(2) }], timer: [] }, 'boks'],
    ['a short box', { dage: [{ dag: D(1), rev: r1, boks: dummy(1, 10) }], timer: [] }, 'boks'],
    ['a negative rev', { dage: [{ dag: D(1), rev: -1, boks: dummy() }], timer: [] }, 'rev'],
    ['hour id 0', { dage: [{ dag: D(1), rev: r1, boks: dummy() }], timer: [0] }, 'timer'],
    ['nothing at all', { dage: [], timer: [] }, 'dage'],
    ['hours without a day', { dage: [], timer: [1] }, 'dage'],
  ];
  for (const [name, body, field] of refused) {
    reply = await gem(pA, body);
    check(
      `gem: ${name} is 422 ${field}`,
      reply.status === 422 && reply.body.felt === field,
      JSON.stringify(reply),
    );
  }
  const withSig = await signGem(pA, { dage: [{ dag: D(1), rev: r1, boks: dummy() }], timer: [] });
  reply = await call(pA, 'statistik-gem', { dage: withSig.dage, timer: [] });
  check(
    'gem: without a signature is 422 sig',
    reply.status === 422 && reply.body.felt === 'sig',
    JSON.stringify(reply),
  );
  reply = await call(pA, 'statistik-gem', { ...withSig, sig: dummy(1, 62) });
  check(
    'gem: a forged signature is 422 sig',
    reply.status === 422 && reply.body.felt === 'sig',
    JSON.stringify(reply),
  );
  reply = await call(pA, 'statistik-gem', {
    ...withSig,
    dage: [{ ...withSig.dage[0], boks: dummy() }],
  });
  check(
    'gem: a box swapped after signing is 422 sig',
    reply.status === 422 && reply.body.felt === 'sig',
    JSON.stringify(reply),
  );
  check('gem: and nothing was saved', revOf(D(1)) === r1, revOf(D(1)));
  const strayHour = Number(
    php(
      `${open} ${read} $s = $db->prepare('INSERT INTO time (t, boks) VALUES (?, ?)'); $s->bindValue(1, $in, PDO::PARAM_INT); $s->bindValue(2, "\\x01" . random_bytes(80), PDO::PARAM_LOB); $s->execute(); echo $db->lastInsertId();`,
      T.t3_10,
    ),
  );
  reply = await gem(pA, { dage: [{ dag: D(1), rev: r1, boks: dummy() }], timer: [strayHour] });
  check(
    'gem: an hour from another day is 422 timer',
    reply.status === 422 && reply.body.felt === 'timer',
    JSON.stringify(reply),
  );
  check(
    'gem: and the stray hour is kept',
    sql('SELECT COUNT(*) AS n FROM time WHERE id = ?', [strayHour])[0].n === 1,
  );
  sql('DELETE FROM time WHERE id = ?', [strayHour]);
  for (const [query, field] of [
    ['&dage=801', 'dage'],
    ['&dage=-1', 'dage'],
    ['&timer=alt', 'timer'],
  ]) {
    reply = await call(pA, 'statistik', null, query);
    check(
      `api: statistik${query} is 422`,
      reply.status === 422 && reply.body.felt === field,
      JSON.stringify(reply),
    );
  }
  php(
    `${read} $db = new PDO('sqlite:' . getenv('BMO_DATA') . '/stat.sqlite'); $s = $db->prepare('INSERT INTO dag (dag, boks, rev, aendret) VALUES (?, ?, 1, 0)'); $s->bindValue(1, $in); $s->bindValue(2, "\\x01\\x01" . random_bytes(40), PDO::PARAM_LOB); $s->execute();`,
    T.old,
  );
  put(1, 9, { side: { forside: 1 } });
  const pruned = await load(pA, { days: 70 });
  check('prune: a day older than 25 months is deleted at the next save', revOf(T.old) === null);
  check(
    'prune: the stored days still open after the refused saves',
    wrongDays(pruned, [3, 2, 1]).length === 0,
    JSON.stringify(wrongDays(pruned, [3, 2, 1])),
  );

  const listFile = path.join(t.data, 'nyhed.sqlite');
  const list = (query, params = []) =>
    php(
      `$db = new PDO('sqlite:' . getenv('BMO_DATA') . '/nyhed.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]); ${read} $s = $db->prepare($in[0]); $s->execute($in[1]);`,
      [query, params],
    );
  reply = await call(pA, 'nyhedsbrev', null);
  check(
    'nyhedsbrev: no list yet gives an empty list',
    reply.status === 200 && canon(reply.body) === canon({ ok: true, tilmeldte: [] }),
    JSON.stringify(reply),
  );
  check('nyhedsbrev: asking makes no file', !fs.existsSync(listFile));
  list(
    'CREATE TABLE tilmeldt (noegle TEXT PRIMARY KEY, email TEXT NOT NULL, tid INTEGER NOT NULL, samtykke TEXT NOT NULL, kode TEXT NOT NULL UNIQUE, sendt INTEGER NOT NULL)',
  );
  list('INSERT INTO tilmeldt VALUES (?, ?, ?, ?, ?, ?)', [
    'gammel@example.dk',
    'Gammel@Example.dk',
    1764800000,
    '2026-12-04',
    'c'.repeat(48),
    1764800000,
  ]);
  reply = await call(pA, 'nyhedsbrev', null);
  check(
    'nyhedsbrev: a list from before names still loads',
    reply.status === 200 &&
      canon(reply.body) ===
        canon({
          ok: true,
          tilmeldte: [{ tid: 1764800000, navn: null, email: 'Gammel@Example.dk' }],
        }),
    JSON.stringify(reply),
  );
  list('ALTER TABLE tilmeldt ADD COLUMN navn TEXT');
  list('INSERT INTO tilmeldt VALUES (?, ?, ?, ?, ?, ?, ?)', [
    'ny@example.dk',
    'ny@example.dk',
    1764990000,
    '2026-12-05',
    'd'.repeat(48),
    1764990000,
    '<img src=x onerror=alert(1)>',
  ]);
  list('INSERT INTO tilmeldt VALUES (?, ?, ?, ?, ?, ?, ?)', [
    'frida@example.dk',
    'frida@example.dk',
    1764900000,
    '2026-12-05',
    'e'.repeat(48),
    1764900000,
    'Frida',
  ]);
  reply = await call(pA, 'nyhedsbrev', null);
  const expectedList = [
    { tid: 1764990000, navn: '<img src=x onerror=alert(1)>', email: 'ny@example.dk' },
    { tid: 1764900000, navn: 'Frida', email: 'frida@example.dk' },
    { tid: 1764800000, navn: null, email: 'Gammel@Example.dk' },
  ];
  check(
    'nyhedsbrev: newest first, with time, name and address only',
    reply.status === 200 && canon(reply.body) === canon({ ok: true, tilmeldte: expectedList }),
    JSON.stringify(reply.body),
  );
  check(
    'nyhedsbrev: never the unsubscribe codes or the consent field',
    !/c{48}|d{48}|e{48}|kode|samtykke|noegle/.test(JSON.stringify(reply.body)),
  );
  const anonymousList = await fetch(`${base}/api.php?h=nyhedsbrev`, {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  });
  check('nyhedsbrev: needs a session', anonymousList.status === 401, anonymousList.status);
  const listCache = await pA.evaluate(() =>
    fetch('/api.php?h=nyhedsbrev').then(response => response.headers.get('cache-control')),
  );
  check('nyhedsbrev: the answer is never cached', /no-store/.test(listCache ?? ''), listCache);
  await go(pA, '#nyhedsbrev');
  await pA.waitForFunction(
    () => document.querySelectorAll('[data-skaerm="nyhedsbrev"] .raekker li').length === 3,
    null,
    { timeout: 10000 },
  );
  const shownList = await pA.evaluate(() => {
    const screen = document.querySelector('[data-skaerm="nyhedsbrev"]');
    return {
      rows: [...screen.querySelectorAll('.raekker li')].map(item => [
        item.querySelector('.navn').textContent,
        item.querySelector('.sub').textContent,
        item.querySelector('time').getAttribute('datetime'),
      ]),
      count: screen.querySelector(':scope > .sub').textContent,
      markup: screen.querySelectorAll('.raekker img').length,
      side: [...document.querySelectorAll('.side [aria-current]')].map(node => node.dataset.til),
    };
  });
  check(
    'nyhedsbrev: the screen lists them newest first, a missing name as Uden navn',
    canon(shownList.rows) ===
      canon(
        expectedList.map(row => [
          row.navn ?? 'Uden navn',
          row.email,
          new Date(row.tid * 1000).toISOString(),
        ]),
      ) && shownList.count === '3 på listen, nyeste først.',
    JSON.stringify(shownList),
  );
  check('nyhedsbrev: a name is shown as text, never as markup', shownList.markup === 0);
  check(
    'nyhedsbrev: the column marks Nyhedsbrev',
    canon(shownList.side) === canon(['nyhedsbrev']),
    JSON.stringify(shownList.side),
  );
  fs.rmSync(listFile);

  const pB = await t.openPage('B');
  await t.join(pB, t.inviteCode('Test B'));
  const stateB = await t.waitState(pB, state => state.reason === 'venter');
  check(
    'waiting member: is locked',
    stateB.locked === true && stateB.reason === 'venter',
    JSON.stringify(stateB),
  );
  for (const [h, body] of [
    ['statistik', null],
    ['statistik-gem', { dage: [], timer: [1] }],
    ['statistik-noegle', { pk: mine, sig: dummy(1, 62) }],
  ]) {
    reply = await call(pB, h, body);
    check(
      `waiting member: ${h} is 403 laast`,
      reply.status === 403 && reply.body.fejl === 'laast',
      JSON.stringify(reply),
    );
  }
  const lockedModel = await load(pB, { days: 8, scope: 'i-dag' });
  check(
    'waiting member: loadStats says locked',
    lockedModel.locked && !lockedModel.ready,
    JSON.stringify(lockedModel),
  );
  await go(pB, '#hjem');
  await pB.waitForSelector('[data-skaerm="hjem"]');
  await pB.waitForTimeout(500);
  check(
    'waiting member: no statistics card on Hjem',
    await pB.evaluate(() => document.querySelector('.statistik-hjem')?.hidden !== false),
  );
  await go(pB, '#statistik');
  await pB.waitForFunction(
    () =>
      /Tallene er låst/.test(
        document.querySelector('[data-skaerm="statistik"]')?.textContent ?? '',
      ),
    null,
    { timeout: 10000 },
  );
  check('waiting member: the Statistik screen shows the lock card', true);

  await go(pA, '#sikkerhed');
  const sheet = await readSheet(pA);
  const statRow = sheet.rows.find(row => row.label === 'Statistik');
  check(
    'sikkerhed: eight checks',
    sheet.rows.length === 8 && / af 8 tjek/.test(sheet.banner),
    JSON.stringify(sheet.banner),
  );
  check(
    'sikkerhed: Statistik is green and the key matches this device',
    statRow?.mark === 'Grøn' && /nøglen passer/.test(statRow.stat),
    JSON.stringify(statRow),
  );

  await go(pA, '#statistik');
  const screen = '[data-skaerm="statistik"]';
  await pA
    .waitForFunction(
      selector => {
        const node = document.querySelector(`${selector} .statistik`);
        return node && !node.hasAttribute('aria-busy') && /Besøg per dag/.test(node.textContent);
      },
      screen,
      { timeout: 20000 },
    )
    .catch(async error => {
      const text = await pA.evaluate(
        selector => document.querySelector(selector)?.textContent ?? 'no screen',
        screen,
      );
      throw new Error(`${error.message} | ${text.slice(0, 300)} | ${record.errors.join(' ; ')}`);
    });
  const view = await pA.evaluate(selector => {
    const node = document.querySelector(selector);
    return {
      text: node.textContent,
      cells: node.querySelectorAll('.varme i[data-i]').length,
      bars: [...node.querySelectorAll('.barer .navn')].map(item => item.textContent),
      recent: node.querySelector('.stor-tal b')?.textContent,
      pressed: node.querySelector('.vaelger [aria-pressed="true"]')?.textContent,
      columns: node.querySelectorAll('.soejler')[1]?.querySelectorAll('.soejle').length ?? 0,
    };
  }, screen);
  check(
    'screen: the cards are there',
    ['Lige nu', 'Besøg per dag', 'Hvor folk kommer fra', 'Flere tal'].every(word =>
      view.text.includes(word),
    ),
    view.text.slice(0, 300),
  );
  check('screen: the heatmap has 7 by 24 cells', view.cells === 168, view.cells);
  check(
    'screen: sources include Instagram and Google',
    view.bars.includes('Instagram') && view.bars.includes('Google'),
    JSON.stringify(view.bars),
  );
  check('screen: two page views in the last 5 minutes', view.recent === '2', view.recent);
  check(
    'screen: 30 days by default',
    /30/.test(view.pressed ?? '') && view.columns === 30,
    `${view.pressed} ${view.columns}`,
  );
  await pA.locator(`${screen} .vaelger button`, { hasText: '7' }).first().click();
  const week = await pA.evaluate(selector => {
    const node = document.querySelector(selector);
    return {
      pressed: node.querySelector('.vaelger [aria-pressed="true"]')?.textContent,
      columns: node.querySelectorAll('.soejler')[1]?.querySelectorAll('.soejle').length ?? 0,
    };
  }, screen);
  check(
    'screen: the 7-day choice redraws the chart',
    /7/.test(week.pressed ?? '') && week.columns === 7,
    JSON.stringify(week),
  );
  const toggle = await pA
    .locator(`${screen} button.link`, { hasText: 'Vis som tabel' })
    .first()
    .elementHandle();
  await toggle.click();
  const table = await pA.evaluate(selector => {
    const box = document.querySelector(`${selector} .tabel-rul:not([hidden])`);
    return box ? box.querySelectorAll('tbody tr').length : -1;
  }, screen);
  check('screen: Vis som tabel shows one row per day', table === 7, table);
  check(
    'screen: the button now says Vis som graf',
    (await toggle.textContent()) === 'Vis som graf',
  );
  await pA.locator(`${screen} .flere-tal summary`).click();
  const more = await pA.textContent(`${screen} .flere-tal`);
  check(
    'screen: Flere tal lists the other site and the use',
    more.includes('example.org') &&
      /Kortet åbnet fra forsiden/.test(more) &&
      /Sange spillet/.test(more) &&
      !/Delt i apps|Robotter/.test(more),
    more.slice(0, 400),
  );
  await pA.setViewportSize({ width: 390, height: 844 });
  await pA.waitForTimeout(300);
  const overflow = await pA.evaluate(selector => {
    const node = document.querySelector(selector);
    return {
      page: document.documentElement.scrollWidth,
      node: node.scrollWidth,
      width: innerWidth,
    };
  }, screen);
  check(
    'screen: nothing spills sideways on a phone',
    overflow.page <= overflow.width && overflow.node <= overflow.width,
    JSON.stringify(overflow),
  );
  await pA.setViewportSize({ width: 1280, height: 800 });

  await pause(31000);
  await go(pA, '#hjem');
  await pA.waitForSelector('.statistik-hjem:not([hidden])', { timeout: 10000 });
  const homeNumbers = await pA.$$eval('.statistik-hjem .stor-tal b', nodes =>
    nodes.map(node => node.textContent),
  );
  check(
    'hjem: the card shows 2 views and 1 visit today',
    canon(homeNumbers) === canon(['2', '1']),
    JSON.stringify(homeNumbers),
  );

  const csv = await mods(pA, async m => m.stats.statsCsv());
  const rows = csv.text
    .trim()
    .split('\r\n')
    .map(line => line.split(','));
  const head = rows[0];
  const col = name => head.indexOf(name);
  const csvDay = n => rows.find(row => row[0] === D(n));
  check(
    'csv: header starts with Dato, Besøg, Sidevisninger',
    head.slice(0, 3).join() === 'Dato,Besøg,Sidevisninger',
    head.slice(0, 4).join(),
  );
  check(
    'csv: one row per counted day, oldest first',
    canon(rows.slice(1).map(row => row[0])) === canon([D(100), D(3), D(2), D(1), D(0)]),
    JSON.stringify(rows.slice(1).map(row => row[0])),
  );
  const sumOf = (dag, felt) =>
    Object.values(expected[dag].taeller[felt] ?? {}).reduce((sum, n) => sum + n, 0);
  check(
    'csv: visits, views, Instagram and map opens match',
    [100, 3, 2, 1, 0].every(n => {
      const row = csvDay(n);
      return (
        Number(row?.[col('Besøg')]) === sumOf(D(n), 'besoeg') &&
        Number(row?.[col('Sidevisninger')]) === sumOf(D(n), 'side') &&
        Number(row?.[col('Kilde_instagram')]) === (expected[D(n)].taeller.kilde?.instagram ?? 0) &&
        Number(row?.[col('Brug_kort')]) === (expected[D(n)].taeller.brug?.kort ?? 0)
      );
    }),
    csv.text,
  );
  await go(pA, '#eksport');
  await pA.waitForFunction(
    () => /Statistik/.test(document.querySelector('[data-skaerm="eksport"]')?.textContent ?? ''),
    null,
    { timeout: 10000 },
  );
  check('eksport: the screen has a Statistik card', true);

  const other = php('echo bin2hex(sodium_crypto_scalarmult_base(random_bytes(32)));').trim();
  php(
    `${read} $db = new PDO('sqlite:' . getenv('BMO_DATA') . '/stat.sqlite'); $s = $db->prepare('UPDATE noegle SET pk = ?'); $s->bindValue(1, hex2bin($in), PDO::PARAM_LOB); $s->execute();`,
    other,
  );
  insert(T.t1_10, { side: { forside: 9 } });
  const postsMismatch = sent('A', 'statistik-gem');
  const wrong = await load(pA, { days: 70 });
  check(
    'mismatch: loadStats reports it and opens nothing',
    wrong.mismatch && !wrong.ready,
    JSON.stringify(wrong).slice(0, 200),
  );
  check('mismatch: nothing is saved', sent('A', 'statistik-gem') === postsMismatch);
  check(
    'mismatch: the hour was sealed to the other key',
    sql('SELECT COUNT(*) AS n FROM time')[0].n === 1,
  );
  await go(pA, '#sikkerhed');
  const redSheet = await readSheet(pA);
  check(
    'mismatch: Sikkerhed shows Statistik red',
    redSheet.rows.find(row => row.label === 'Statistik')?.mark === 'Rød',
    JSON.stringify(redSheet.rows.find(row => row.label === 'Statistik')),
  );

  php(`${studio} tx(fn () => db_run('UPDATE session SET trin = trin - 3600'));`);
  const signed = await mods(pA, async m => {
    const keys = await m.keys.statsKeys();
    const pk = m.b64.encode(keys.publicKey);
    return { pk, sig: m.b64.encode(await m.keys.signers().ed(`bmo-stat/v1/noegle|${pk}`)) };
  });
  reply = await call(pA, 'statistik-noegle', signed);
  check(
    'replace: needs a fresh Face ID',
    reply.status === 403 && reply.body.fejl === 'trin',
    JSON.stringify(reply),
  );
  reply = await call(pA, 'statistik-noegle', { pk: signed.pk, sig: dummy(1, 62) });
  check(
    'replace: a forged signature is 422 sig',
    reply.status === 422 && reply.body.felt === 'sig',
    JSON.stringify(reply),
  );
  reply = await call(pA, 'statistik-noegle', {
    pk: Buffer.alloc(32).toString('base64url'),
    sig: signed.sig,
  });
  check(
    'replace: a low-order key is 422 pk',
    reply.status === 422 && reply.body.felt === 'pk',
    JSON.stringify(reply),
  );
  reply = await call(pA, 'statistik-noegle', {
    pk: Buffer.from(other, 'hex').toString('base64url'),
    sig: signed.sig,
  });
  check(
    'replace: a signature over another key is 422 sig',
    reply.status === 422 && reply.body.felt === 'sig',
    JSON.stringify(reply),
  );
  check(
    'replace: the stored key is unchanged so far',
    storedKey() === Buffer.from(other, 'hex').toString('base64url'),
  );
  php(
    `require '${counter}'; ${open} ${read} $s = $db->prepare('INSERT INTO time (t, boks) VALUES (?, ?)'); $s->bindValue(1, $in['t'], PDO::PARAM_INT); $s->bindValue(2, seal_hour(base64_decode(strtr($in['pk'], '-_', '+/')), $in['t'], ['side' => ['forside' => 4]]), PDO::PARAM_LOB); $s->execute();`,
    { t: T.t1_10, pk: mine },
  );
  remember(D(1), 10, { side: { forside: 4 } });

  await go(pA, '#statistik');
  await pA.waitForFunction(
    () =>
      /Nøglen passer ikke/.test(
        document.querySelector('[data-skaerm="statistik"]')?.textContent ?? '',
      ),
    null,
    { timeout: 15000 },
  );
  check('replace: the screen shows the mismatch card', true);
  await pA.locator(`${screen} button`, { hasText: 'Brug holdets nøgle' }).click();
  await pA.waitForSelector('.trin-ark', { timeout: 10000 });
  await pA.click('.trin-ark .knapper .btn:not(.papir)');
  await pA.waitForFunction(
    selector => /Besøg per dag/.test(document.querySelector(selector)?.textContent ?? ''),
    screen,
    { timeout: 20000 },
  );
  check('replace: after Face ID the numbers are back', storedKey() === mine, storedKey());
  check(
    'replace: no sealed hour is left behind',
    sql('SELECT COUNT(*) AS n FROM time')[0].n === 0,
    JSON.stringify(sql('SELECT COUNT(*) AS n FROM time')),
  );
  const back = await load(pA, { days: 0 });
  check(
    'replace: the stored days still open',
    wrongDays(back, [100, 3, 2, 1]).length === 0,
    JSON.stringify(wrongDays(back, [100, 3, 2, 1])),
  );
  lines = await keyLines(pA);
  const swap = lines.find(line => line.tekst.statistik === 'skiftet');
  check(
    'logbog: the swap is logged with the deleted hours',
    lines.length === 2 && swap?.tekst.aftryk === print(mine) && swap.tekst.slettet === 1,
    JSON.stringify(lines),
  );
  const swapText = swap ? await lineText(pA, swap) : '';
  check(
    'logbog: the swap line reads right',
    /skiftede statistikkens nøgle og slettede 1 låste timer, fingeraftryk/.test(swapText),
    swapText,
  );
  reply = await call(pA, 'statistik-noegle', signed);
  check(
    'replace: the same key again changes nothing',
    reply.status === 200 && reply.body.sat === false,
    JSON.stringify(reply),
  );
  check('logbog: still two key lines', (await keyLines(pA)).length === 2);

  await webkitOpens(t);

  check('pages: no errors', record.errors.length === 0, record.errors.join(' | '));
  check(
    'pages: no policy violations',
    record.violations.length === 0,
    record.violations.join(' | '),
  );
}

async function readSheet(page) {
  await page.waitForFunction(
    () =>
      /af \d tjek er grønne/.test(
        document.querySelector('[data-skaerm="sikkerhed"] .stor-status b')?.textContent ?? '',
      ) &&
      [...document.querySelectorAll('[data-skaerm="sikkerhed"] li.tjek')].some(
        item => item.querySelector('b')?.textContent === 'Statistik',
      ),
    null,
    { timeout: 30000 },
  );
  return page.evaluate(() => ({
    banner: document.querySelector('[data-skaerm="sikkerhed"] .stor-status b').textContent,
    rows: [...document.querySelectorAll('[data-skaerm="sikkerhed"] li.tjek')].map(item => ({
      label: item.querySelector('b').textContent,
      mark: item.querySelector('.ok').getAttribute('aria-label'),
      stat: item.querySelector('.stat').textContent,
    })),
  }));
}

async function webkitOpens({ base, php, studio, read }) {
  const browser = await webkit.launch();
  try {
    const page = await (await browser.newContext()).newPage();
    await page.goto(base);
    const seed = randomBytes(32).toString('base64url');
    const pk = await page.evaluate(async seedText => {
      const wrap = await import('/assets/js/keys/hybrid-wrap.js');
      const b64 = await import('/assets/js/core/base64url.js');
      window.__statsKey = await wrap.x25519Private(b64.decode(seedText));
      return b64.encode(await wrap.x25519Public(window.__statsKey));
    }, seed);
    const counts = { side: { forside: 3 }, kilde: { instagram: 1 }, andet: { 'æøå.dk': 1 } };
    const hour = 1764 * 1000000 + 3600 * 7;
    const sealers = {
      studio: `${studio} require_once getenv('STUDIO_APP') . '/stats.php'; ${read} echo b64u(stats_seal(b64u_decode($in[0]), $in[1], $in[2]));`,
      counter: `require '${counter}'; ${read} echo rtrim(strtr(base64_encode(seal_hour(base64_decode(strtr($in[0], '-_', '+/')), $in[1], $in[2])), '+/', '-_'), '=');`,
    };
    for (const [name, code] of Object.entries(sealers)) {
      const box = php(code, [pk, hour, counts]).trim();
      const opened = await page.evaluate(
        async ([boxText, t, pkText]) => {
          const b64 = await import('/assets/js/core/base64url.js');
          const subtle = crypto.subtle;
          const utf8 = text => new TextEncoder().encode(text);
          const box = b64.decode(boxText);
          const epk = box.slice(1, 33);
          const peer = await subtle.importKey('raw', epk, { name: 'X25519' }, false, []);
          const shared = await subtle.deriveBits(
            { name: 'X25519', public: peer },
            window.__statsKey,
            256,
          );
          const ikm = await subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
          const salt = new Uint8Array(64);
          salt.set(epk);
          salt.set(b64.decode(pkText), 32);
          const key = await subtle.deriveKey(
            { name: 'HKDF', hash: 'SHA-256', salt, info: utf8('bmo-stat/v1') },
            ikm,
            { name: 'AES-GCM', length: 256 },
            false,
            ['decrypt'],
          );
          const plain = await subtle.decrypt(
            { name: 'AES-GCM', iv: box.subarray(33, 45), additionalData: utf8(`bmo-stat/v1|${t}`) },
            key,
            box.subarray(45),
          );
          return JSON.parse(new TextDecoder().decode(plain));
        },
        [box, hour, pk],
      );
      check(
        `webkit: opens an hour sealed by the ${name}`,
        opened.v === 1 && opened.t === hour && canon(opened.taeller) === canon(counts),
        JSON.stringify(opened),
      );
    }
  } catch (error) {
    check('webkit: no exception', false, error?.stack ?? error);
  } finally {
    await browser.close();
  }
}

main();
