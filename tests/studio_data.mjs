import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildName = process.env.STUDIO_BUILD ?? 'studio/dist';
const build = path.resolve(root, buildName);
const port = Number(process.env.STUDIO_PORT ?? /dist-(\d+)$/.exec(buildName)?.[1] ?? 8793);
const origin = `http://localhost:${port}`;
const { steder } = await import(path.join(root, 'site/kort/steder.js'));

let passed = 0;
let failed = 0;
function check(name, condition, detail) {
  if (condition) passed++;
  else {
    failed++;
    console.log(
      `fail: ${name}${detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 400)}`,
    );
  }
}

if (!fs.existsSync(path.join(build, 'app/start.php'))) {
  console.log(`no build in ${buildName}`);
  console.log('ok 0, fail 1');
  process.exit(1);
}

const temps = [];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-data-'));
temps.push(data);
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-data-files-'));
temps.push(scratch);
const appFolder = path.join(build, 'app');
const baseEnv = { ...process.env, STUDIO_DATA: data, STUDIO_TEST: '1', STUDIO_PORT: String(port) };

const importText = execFileSync('node', [path.join(root, 'studio/places-to-json.mjs')], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
const importFile = path.join(scratch, 'steder.json');
fs.writeFileSync(importFile, importText);

const admin = args =>
  spawnSync('php', [path.join(appFolder, 'studio_admin.php'), ...args], {
    encoding: 'utf8',
    env: baseEnv,
  });
const phpRaw = (code, args = [], input) =>
  spawnSync('php', ['-r', 'require getenv("STUDIO_APP") . "/start.php"; ' + code, '--', ...args], {
    encoding: 'utf8',
    input,
    env: { ...baseEnv, STUDIO_APP: appFolder },
    maxBuffer: 64 * 1024 * 1024,
  });
function phpRun(code, input, args = []) {
  const result = phpRaw(code, args, input);
  try {
    return JSON.parse(result.stdout);
  } catch {
    return { phpFejl: (result.stderr || result.stdout).slice(0, 400) };
  }
}
const sql = (query, params = []) =>
  phpRun(
    'echo json_encode(db_run($argv[1], json_decode($argv[2], true))->fetchAll());',
    undefined,
    [query, JSON.stringify(params)],
  );
const count = table => sql(`SELECT COUNT(*) AS n FROM ${table}`)[0].n;

let clock = 0;
const setClock = seconds => {
  clock = seconds;
  fs.writeFileSync(path.join(data, 'test-offset'), String(seconds), { mode: 0o600 });
};
const isoDay = extraDays =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Copenhagen' }).format(
    new Date(Date.now() + clock * 1000 + extraDays * 86400000),
  );

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const portOpen = () =>
  new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', () => resolve(socket.end() && true));
    socket.on('error', () => resolve(false));
  });

if (await portOpen()) {
  console.log(`port ${port} is busy`);
  console.log('ok 0, fail 1');
  process.exit(1);
}

const round1 = x => Math.floor(x * 10 + 0.5) / 10;
const spread = list => Math.max(...list) - Math.min(...list);
const jsBmo = v =>
  round1((v.ost * 2 + v.bolle * 3 + v.smor) / 6 - spread([v.ost, v.bolle, v.smor]) / 12);
const jsKit = v =>
  round1(
    (v.sodt * 2 + v.kaffe + v.ost * 2 + v.bolle * 3 + v.smor) / 9 -
      spread([v.bolle, v.smor, v.ost, v.kaffe, v.sodt]) / 18,
  );

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const importRun = admin(['importer', importFile]);
check('import: first import exits 0', importRun.status === 0, importRun.stdout + importRun.stderr);
check(
  'import: says 119 places and 121 visits',
  /119 steder og 121 bes/.test(importRun.stdout),
  importRun.stdout,
);
check(
  'import: 119 places and 121 visits stored',
  count('sted') === 119 && count('besoeg') === 121,
  [count('sted'), count('besoeg')],
);
const secondRun = admin(['importer', importFile]);
check(
  'import: refuses when places exist',
  secondRun.status === 1 && count('sted') === 119,
  secondRun.stdout,
);
check('import: usage without a file', admin(['importer']).status === 2);
check(
  'import: unreadable file',
  admin(['importer', path.join(scratch, 'findes-ikke.json')]).status === 2,
);
const againRun = admin(['importer', '--igen', importFile]);
check(
  'import: --igen on an empty bin imports again',
  againRun.status === 0 && count('sted') === 119 && count('besoeg') === 121,
  againRun.stdout,
);
const brokenFile = path.join(scratch, 'skadet.json');
const broken = JSON.parse(importText);
broken.steder[0].besog[0].bmo = 1.1;
fs.writeFileSync(brokenFile, JSON.stringify(broken));
const brokenRun = admin(['importer', '--igen', brokenFile]);
check(
  'import: a score that does not match the rule stops the import and changes nothing',
  brokenRun.status === 1 && count('sted') === 119 && count('besoeg') === 121,
  brokenRun.stderr,
);
const ryd0 = admin(['ryd']);
check(
  'ryd: empty bin purges nothing',
  ryd0.status === 0 && /Ryddet: 0/.test(ryd0.stdout),
  ryd0.stdout,
);

const mint = name => {
  const result = spawnSync('php', [path.join(root, 'tests/studio_session.php'), '--json', name], {
    encoding: 'utf8',
    env: { ...baseEnv, STUDIO_APP: appFolder },
  });
  return JSON.parse(result.stdout);
};
const memberA = mint('Test A');
const memberB = mint('Test B');
const freshToken = who =>
  phpRaw('echo session_create($argv[1], $argv[2]);', [who.medlem, who.passkey]).stdout.trim();
let A = memberA.cookie;
let B = memberB.cookie;
const renew = () => {
  A = freshToken(memberA);
  B = freshToken(memberB);
};

const server = spawn(
  'php',
  [
    '-S',
    `127.0.0.1:${port}`,
    '-t',
    path.join(build, 'public'),
    path.join(root, 'tests/studio_router.php'),
  ],
  {
    env: { ...baseEnv, PHP_CLI_SERVER_WORKERS: '4' },
    stdio: ['ignore', 'ignore', 'pipe'],
    detached: true,
  },
);
let serverLog = '';
server.stderr.on('data', chunk => (serverLog = (serverLog + chunk).slice(-4000)));
for (let i = 0; i < 100 && !(await portOpen()); i++) await pause(100);

function request(query, { method = 'GET', body, cookie, headers = {} } = {}) {
  const head = { 'User-Agent': 'bollekort-build/1.0', 'Sec-Fetch-Site': 'same-origin', ...headers };
  if (method === 'POST') {
    head.Origin = origin;
    head['Content-Type'] = 'application/json';
  }
  if (cookie) head.Cookie = `studio=${cookie}`;
  const payload = body === undefined ? undefined : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path: `/api.php?${query}`, method, headers: head },
      res => {
        const parts = [];
        res.on('data', part => parts.push(part));
        res.on('end', () => {
          const text = Buffer.concat(parts).toString();
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          resolve({ status: res.statusCode, text, json });
        });
      },
    );
    req.on('error', reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}
const get = (h, query = '', cookie = A) => request(`h=${h}${query ? '&' + query : ''}`, { cookie });
const post = (h, body, cookie = A) => request(`h=${h}`, { method: 'POST', body, cookie });
const refused = (r, status, code, field) =>
  r.status === status &&
  r.json?.ok === false &&
  r.json.fejl === code &&
  (field === undefined || r.json.felt === field);

const leavesNow = () =>
  phpRun('echo json_encode(public_leaves());').map(text => ({ text, value: JSON.parse(text) }));
const listPlaces = async () => (await get('steder')).json.steder;

try {
  const protectedRoutes = [
    ['hjem', 'GET'],
    ['steder', 'GET'],
    ['sted', 'GET'],
    ['sted-gem', 'POST'],
    ['besoeg-gem', 'POST'],
    ['skjul', 'POST'],
    ['slet', 'POST'],
    ['gendan', 'POST'],
    ['papirkurv', 'GET'],
    ['fortryd', 'POST'],
    ['eksport', 'GET'],
  ];
  for (const [h, method] of protectedRoutes) {
    const r = method === 'GET' ? await get(h, '', null) : await post(h, {}, null);
    check(`session: ${h} without a session is 401`, refused(r, 401, 'ind'), r.text);
  }
  check('method: sted-gem as GET is 405', refused(await get('sted-gem'), 405, 'metode'));
  check('method: steder as POST is 405', refused(await post('steder', {}), 405, 'metode'));

  const leaves = leavesNow();
  const first = p => p.besog.at(-1).dato;
  const expectedOrder = [...steder].sort((a, b) =>
    first(a) < first(b)
      ? -1
      : first(a) > first(b)
        ? 1
        : a.slug < b.slug
          ? -1
          : a.slug > b.slug
            ? 1
            : 0,
  );
  check('leaves: 119', leaves.length === 119, leaves.length);
  const leafDiffs = leaves.filter((leaf, i) => {
    try {
      return (
        JSON.stringify(sortKeysDeep(leaf.value)) !== JSON.stringify(sortKeysDeep(expectedOrder[i]))
      );
    } catch {
      return true;
    }
  });
  check(
    'leaves: parsed equal the steder export entry by entry, in the spec order',
    leafDiffs.length === 0,
    leafDiffs.slice(0, 2).map(l => l.value.navn),
  );
  const exportOrderDiffs = leaves
    .map((leaf, i) =>
      leaf.value.slug === steder[i].slug ? null : [leaf.value.slug, steder[i].slug],
    )
    .filter(Boolean);
  check(
    'leaves: the export lists the places in the spec order',
    exportOrderDiffs.length === 0,
    exportOrderDiffs,
  );
  const leafKeys = [
    'navn',
    'slug',
    'by',
    'lat',
    'lon',
    'besog',
    'web',
    'menu',
    'lukket',
    'st',
    'bun',
    't',
  ];
  const visitKeys = 'dato,bolle,smor,ost,kaffe,sodt,bmo,kit,ostetype,pris,prisKit,link';
  const orderOk = leaves.every(({ value }) => {
    const indexes = Object.keys(value).map(k => leafKeys.indexOf(k));
    return (
      indexes.every(i => i >= 0) &&
      indexes.every((v, i) => i === 0 || indexes[i - 1] < v) &&
      value.besog.every(v => Object.keys(v).join(',') === visitKeys)
    );
  });
  check('leaves: keys in the order of spec 11', orderOk);
  check(
    'leaves: unicode and slashes unescaped',
    leaves.every(l => !/\\u[0-9a-f]{4}|\\\//.test(l.text)) &&
      leaves.some(l => l.text.includes('Nørrebro')),
  );
  check(
    'leaves: newest visit first, no hidden or empty fields beyond the shape',
    leaves.every(({ value }) =>
      value.besog.every((v, i, all) => i === 0 || all[i - 1].dato >= v.dato),
    ),
  );

  const slugs = phpRun(
    'echo json_encode(array_map("slug_base", json_decode(stream_get_contents(STDIN), true)));',
    JSON.stringify(steder.map(p => p.navn)),
  );
  check(
    'slug: reproduces all 119 slugs',
    JSON.stringify(slugs) === JSON.stringify(steder.map(p => p.slug)),
    slugs?.phpFejl,
  );
  const slugCases = [
    ['Brød & Æble', 'brod-aeble'],
    ['Crème Brûlée', 'creme-brulee'],
    ['Ålborg  Ø', 'alborg-o'],
    ['école', 'ecole'],
    ['###', ''],
    ['Kæmpe Ørn', 'kaempe-orn'],
  ];
  const caseResult = phpRun(
    'echo json_encode(array_map("slug_base", json_decode(stream_get_contents(STDIN), true)));',
    JSON.stringify(slugCases.map(c => c[0])),
  );
  check(
    'slug: accents, æ, ø, å and symbols',
    JSON.stringify(caseResult) === JSON.stringify(slugCases.map(c => c[1])),
    caseResult,
  );

  const visits = steder.flatMap(p => p.besog);
  const scores = phpRun(
    'echo json_encode(array_map(fn ($v) => [score_bmo($v), score_kit($v)], json_decode(stream_get_contents(STDIN), true)));',
    JSON.stringify(visits),
  );
  check(
    'score: score_bmo equals the stored bmo of all 121 visits',
    Array.isArray(scores) && scores.every((s, i) => s[0] === visits[i].bmo),
    scores?.phpFejl,
  );
  check(
    'score: score_kit equals the stored kit of all 121 visits',
    Array.isArray(scores) && scores.every((s, i) => s[1] === visits[i].kit),
  );

  const list0 = await listPlaces();
  check('steder: 119 entries', list0.length === 119, list0.length);
  const bySlug = Object.fromEntries(list0.map(p => [p.slug, p]));
  const rondo = bySlug.rondo;
  check(
    'steder: item shape',
    Object.keys(rondo).join(',') === 'id,rev,navn,slug,by,bun,lukket,skjult,bmo,besog,tider' &&
      rondo.bun === 1 &&
      rondo.bmo === 5.3 &&
      rondo.besog === 2 &&
      rondo.tider === true &&
      rondo.rev === 1 &&
      rondo.skjult === 0 &&
      rondo.lukket === 0,
    rondo,
  );
  check(
    'steder: every row carries the bun that sted returns, as imported',
    list0.every(p => p.bun === steder.find(x => x.slug === p.slug).bun),
  );
  check(
    'steder: closed places',
    list0.filter(p => p.lukket === 1).length === 2 && bySlug['il-buco'].lukket === 1,
  );
  check(
    'steder: places without hours',
    list0.filter(p => !p.tider).length === steder.filter(p => !p.t).length,
  );
  check(
    'steder: sorted by name',
    list0.every(
      (p, i) =>
        i === 0 ||
        !/^[A-Za-z ]+$/.test(p.navn + list0[i - 1].navn) ||
        list0[i - 1].navn.toLowerCase() <= p.navn.toLowerCase(),
    ) && list0.map(p => p.slug).join() !== steder.map(p => p.slug).join(),
  );

  const rondoFull = (await get('sted', `id=${rondo.id}`)).json.sted;
  check(
    'sted: place with two visits newest first',
    rondoFull.besog.length === 2 &&
      rondoFull.besog[0].dato === '2023-11-27' &&
      rondoFull.slug === 'rondo' &&
      rondoFull.bun === 1 &&
      rondoFull.udgivet > 0 &&
      rondoFull.skjult === 0 &&
      rondoFull.lukket === 0,
    rondoFull,
  );
  const v0 = rondoFull.besog[0];
  check(
    'sted: visit shape',
    Object.keys(v0).join(',') ===
      'id,uid,rev,dato,bolle,smor,ost,kaffe,sodt,bmo,kit,ostetype,pris,prisKit,link,note,skjult' &&
      /^[0-9a-f]{32}$/.test(v0.uid) &&
      v0.bmo === 5.3 &&
      v0.kit === 5 &&
      v0.note === null &&
      v0.skjult === 0 &&
      v0.pris === 35,
    v0,
  );
  check(
    'sted: unknown id is 404',
    refused(await get('sted', 'id=0000000000000000'), 404, 'mangler'),
  );
  check('sted: malformed id is 404', refused(await get('sted', 'id=xyz'), 404, 'mangler'));
  check('sted: missing id is 404', refused(await get('sted'), 404, 'mangler'));

  const home0 = (await get('hjem')).json;
  const meanBmo = visits.reduce((s, v) => s + v.bmo, 0) / visits.length;
  const newest = steder
    .flatMap(p => p.besog.map(v => ({ navn: p.navn, ...v })))
    .sort((a, b) => (a.dato < b.dato ? 1 : -1))[0];
  check(
    'hjem: counts, average, latest',
    home0.tal.anmeldelser === 121 &&
      home0.tal.steder === 119 &&
      home0.tal.snit === Math.round(meanBmo * 10) / 10 &&
      home0.tal.seneste.navn === newest.navn &&
      home0.tal.seneste.dato === newest.dato &&
      home0.tal.seneste.bmo === newest.bmo,
    home0.tal,
  );
  check(
    'hjem: everything waits for the first publish',
    home0.venter === 119 && home0.udgivet === null,
    [home0.venter, home0.udgivet],
  );
  check(
    'hjem: five log lines at most, with the import first',
    home0.log.length === 2 &&
      home0.log[0].art === 'import' &&
      home0.log[0].navn === null &&
      home0.log[0].kaede.length === 12,
    home0.log,
  );

  const csv0 = (await get('eksport', 'format=csv')).json;
  const rows0 = parseCsv(csv0.indhold);
  check('eksport: csv name', /^bmo-anmeldelser-\d{4}-\d{2}-\d{2}\.csv$/.test(csv0.navn), csv0.navn);
  check(
    'eksport: csv has a header and 121 lines',
    rows0.length === 122 && rows0.every(r => r.length === rows0[0].length),
    rows0.length,
  );
  check(
    'eksport: csv header',
    rows0[0]
      .join('|')
      .startsWith('Navn|By|Besøgt den|Bolle|Smør|Ost|Kaffe|Sødt|BMO_Score|KIT_Score|Oste_type'),
    rows0[0],
  );
  const rondoRow = rows0.find(r => r[0] === 'Rondo' && r[2] === '2023-11-27');
  check(
    'eksport: csv row values',
    rondoRow?.[8] === '5.3' &&
      rondoRow?.[10] === 'Vesterhavsost' &&
      rondoRow?.[11] === '35' &&
      rondoRow?.[14] === 'nej',
    rondoRow,
  );
  const json0 = JSON.parse((await get('eksport', 'format=json')).json.indhold);
  check(
    'eksport: json holds 119 places and 121 visits without notes or ids',
    json0.steder.length === 119 &&
      json0.steder.reduce((s, p) => s + p.besog.length, 0) === 121 &&
      !('note' in json0.steder[0].besog[0]) &&
      !('uid' in json0.steder[0].besog[0]),
  );
  check(
    'eksport: unknown format is 422',
    refused(await get('eksport', 'format=xml'), 422, 'ugyldig', 'format'),
  );
  check('eksport: missing format is 422', refused(await get('eksport'), 422, 'ugyldig', 'format'));

  const base = { navn: 'Test sted', by: 'Testby', lat: 55.68, lon: 12.57, bun: 3 };
  const placeCases = [
    ['navn empty', { navn: '' }, 'navn'],
    ['navn blanks', { navn: '   ' }, 'navn'],
    ['navn too long', { navn: 'x'.repeat(61) }, 'navn'],
    ['navn number', { navn: 5 }, 'navn'],
    ['navn newline', { navn: 'a\nb' }, 'navn'],
    ['navn missing', { navn: undefined }, 'navn'],
    ['by empty', { by: '' }, 'by'],
    ['by too long', { by: 'y'.repeat(41) }, 'by'],
    ['by missing', { by: undefined }, 'by'],
    ['lat above 90', { lat: 90.5 }, 'lat'],
    ['lat below -90', { lat: -91 }, 'lat'],
    ['lat text', { lat: '55.6' }, 'lat'],
    ['lat missing', { lat: undefined }, 'lat'],
    ['lon above 180', { lon: 181 }, 'lon'],
    ['lon below -180', { lon: -180.1 }, 'lon'],
    ['lon null', { lon: null }, 'lon'],
    ['bun 0', { bun: 0 }, 'bun'],
    ['bun 7', { bun: 7 }, 'bun'],
    ['bun text', { bun: '3' }, 'bun'],
    ['bun half', { bun: 2.5 }, 'bun'],
    ['bun missing', { bun: undefined }, 'bun'],
    ['t six days', { t: [[], [], [], [], [], []] }, 't'],
    ['t not a list', { t: 'aabent' }, 't'],
    [
      't four intervals',
      {
        t: [
          [
            [1, 2],
            [3, 4],
            [5, 6],
            [7, 8],
          ],
          [],
          [],
          [],
          [],
          [],
          [],
        ],
      },
      't',
    ],
    ['t open after close', { t: [[[600, 500]], [], [], [], [], [], []] }, 't'],
    ['t open equals close', { t: [[[600, 600]], [], [], [], [], [], []] }, 't'],
    ['t close above 1800', { t: [[[600, 1801]], [], [], [], [], [], []] }, 't'],
    ['t negative open', { t: [[[-1, 600]], [], [], [], [], [], []] }, 't'],
    ['t text minutes', { t: [[['8', '17']], [], [], [], [], [], []] }, 't'],
    ['t interval of three', { t: [[[1, 2, 3]], [], [], [], [], [], []] }, 't'],
    ['web http', { web: 'http://eksempel.dk' }, 'web'],
    ['web too long', { web: 'https://' + 'a'.repeat(193) }, 'web'],
    ['web with a space', { web: 'https://eksempel.dk/a b' }, 'web'],
    ['web empty text', { web: '' }, 'web'],
    ['web number', { web: 5 }, 'web'],
    ['menu http', { menu: 'http://eksempel.dk/menu' }, 'menu'],
    ['menu script', { menu: 'javascript:alert(1)' }, 'menu'],
    ['lukket text', { lukket: 'ja' }, 'lukket'],
    ['lukket 2', { lukket: 2 }, 'lukket'],
  ];
  let invalidPlaces = 0;
  for (const [label, patch, field] of placeCases) {
    const sted = { ...base, ...patch };
    for (const key of Object.keys(sted)) if (sted[key] === undefined) delete sted[key];
    const r = await post('sted-gem', { sted });
    if (!refused(r, 422, 'ugyldig', field)) {
      invalidPlaces++;
      check(`place validation: ${label}`, false, [r.status, r.text]);
    } else passed++;
  }
  check(
    'place validation: every case refused, nothing stored',
    invalidPlaces === 0 && (await listPlaces()).length === 119,
  );
  check(
    'place validation: no sted object',
    refused(await post('sted-gem', {}), 422, 'ugyldig', 'sted'),
  );
  check(
    'place validation: sted of the wrong type',
    refused(await post('sted-gem', { sted: 'x' }), 422, 'ugyldig', 'sted'),
  );

  const goodHours = [
    [[450, 1020]],
    [[450, 1020]],
    [],
    [
      [480, 700],
      [800, 1100],
      [1200, 1800],
    ],
    [],
    [],
    [],
  ];
  const created = await post('sted-gem', {
    sted: {
      ...base,
      lat: 55.68123456789,
      lon: 12.5700004,
      t: goodHours,
      web: 'https://eksempel.dk/',
      menu: 'https://eksempel.dk/menu?a=1',
      lukket: false,
    },
  });
  const T = created.json?.sted;
  check(
    'create: place with rounding to 6 decimals and clean fields',
    created.status === 200 &&
      created.json.ok === true &&
      T?.rev === 1 &&
      T.lat === 55.681235 &&
      T.lon === 12.57 &&
      T.slug === 'test-sted' &&
      T.skjult === 0 &&
      T.lukket === 0 &&
      T.udgivet === null &&
      T.besog.length === 0 &&
      /^[0-9a-f]{16}$/.test(T.id) &&
      /^[0-9a-f]{16}$/.test(created.json.aendring) &&
      JSON.stringify(T.t) === JSON.stringify(goodHours),
    created.text,
  );
  check(
    'steder: a new place shows its own bun in the list',
    (await listPlaces()).find(p => p.id === T.id)?.bun === 3 && T.bun === 3,
  );
  const hoursMin = await post('sted-gem', {
    sted: {
      ...base,
      navn: 'Grænsetilfælde',
      lat: -90,
      lon: -180,
      bun: 6,
      t: [[[0, 1800]], [], [], [], [], [], []],
      lukket: true,
    },
  });
  check(
    'create: boundary values accepted, closed place',
    hoursMin.status === 200 &&
      hoursMin.json.sted.lat === -90 &&
      hoursMin.json.sted.lon === -180 &&
      hoursMin.json.sted.lukket === 1 &&
      hoursMin.json.sted.slug === 'graensetilfaelde',
    hoursMin.text,
  );

  const secondRondo = await post('sted-gem', { sted: { ...base, navn: 'Rondo' } });
  const thirdRondo = await post('sted-gem', { sted: { ...base, navn: 'Rondo' } });
  check(
    'slug: a second Rondo becomes rondo-2, a third rondo-3',
    secondRondo.json?.sted?.slug === 'rondo-2' && thirdRondo.json?.sted?.slug === 'rondo-3',
    [secondRondo.text, thirdRondo.text],
  );
  const symbols = await post('sted-gem', { sted: { ...base, navn: '###' } });
  check(
    'slug: a name with no letters gets the fallback',
    symbols.json?.sted?.slug === 'sted',
    symbols.text,
  );
  const unvisited = JSON.parse(fs.readFileSync(path.join(appFolder, 'flere.json'), 'utf8'));
  const [, , branchLat, branchLon] = unvisited.find(([slug]) => slug === 'buka-nytorv');
  const nearBranch = { ...base, lat: branchLat + 0.0005, lon: branchLon };
  const atBranch = await post('sted-gem', { sted: { ...nearBranch, navn: 'Buka Bakery' } });
  const again = await post('sted-gem', { sted: { ...nearBranch, navn: 'Buka Bakery' } });
  const stranger = await post('sted-gem', { sted: { ...nearBranch, navn: 'Nyt Navn' } });
  const farAway = await post('sted-gem', {
    sted: { ...nearBranch, navn: 'Buka Bakery', lat: branchLat + 0.001 },
  });
  check(
    'slug: a place from Flere bagerier keeps the slug its ratings are under',
    atBranch.json?.sted?.slug === 'buka-nytorv' &&
      again.json?.sted?.slug === 'buka-bakery' &&
      stranger.json?.sted?.slug === 'nyt-navn' &&
      farAway.json?.sted?.slug === 'buka-bakery-2',
    [atBranch.text, again.text, stranger.text, farAway.text],
  );

  const renamedNew = await post('sted-gem', {
    sted: { id: secondRondo.json.sted.id, rev: 1, navn: 'Rondo Test' },
  });
  check(
    'slug: an unpublished place follows its name',
    renamedNew.json?.sted?.slug === 'rondo-test' &&
      renamedNew.json.sted.rev === 2 &&
      renamedNew.json.sted.by === 'Testby',
    renamedNew.text,
  );
  const hart = bySlug.hart;
  const renamedOld = await post('sted-gem', {
    sted: { id: hart.id, rev: hart.rev, navn: 'Hart Bageri' },
  });
  check(
    'slug: a published place keeps its slug when renamed',
    renamedOld.json?.sted?.slug === 'hart' &&
      renamedOld.json.sted.navn === 'Hart Bageri' &&
      renamedOld.json.sted.besog.length === 1,
    renamedOld.text,
  );
  const leafAfterRename = leavesNow().find(l => l.value.slug === 'hart');
  check(
    'slug: the leaf shows the new name under the old slug',
    leafAfterRename?.value.navn === 'Hart Bageri',
  );

  const legacy = steder.find(p => p.web?.startsWith('http://'));
  const legacyPlace = bySlug[legacy.slug];
  const legacySame = await post('sted-gem', {
    sted: { id: legacyPlace.id, rev: legacyPlace.rev, web: legacy.web, by: 'Ny bydel' },
  });
  check(
    'validation: an unchanged old http address passes, a changed one does not',
    legacySame.status === 200 &&
      legacySame.json.sted.web === legacy.web &&
      refused(
        await post('sted-gem', {
          sted: { id: legacyPlace.id, rev: legacySame.json.sted.rev, web: 'http://andet.dk' },
        }),
        422,
        'ugyldig',
        'web',
      ),
    legacySame.text,
  );

  const updates = [
    ['navn too long', { navn: 'x'.repeat(61) }, 'navn'],
    ['by empty', { by: '' }, 'by'],
    ['lat 100', { lat: 100 }, 'lat'],
    ['bun 9', { bun: 9 }, 'bun'],
    ['t short', { t: [[]] }, 't'],
    ['web http', { web: 'http://x.dk' }, 'web'],
    ['lukket maybe', { lukket: 'maybe' }, 'lukket'],
  ];
  let updateFailures = 0;
  for (const [label, patch, field] of updates) {
    const r = await post('sted-gem', { sted: { id: T.id, rev: 1, ...patch } });
    if (!refused(r, 422, 'ugyldig', field)) {
      updateFailures++;
      check(`place update validation: ${label}`, false, [r.status, r.text]);
    } else passed++;
  }
  const afterBad = (await get('sted', `id=${T.id}`)).json.sted;
  check(
    'place update validation: refused updates change nothing',
    updateFailures === 0 && afterBad.rev === 1 && afterBad.navn === 'Test sted',
  );
  check(
    'update: missing rev is 422',
    refused(await post('sted-gem', { sted: { id: T.id, navn: 'Ny' } }), 422, 'ugyldig', 'rev'),
  );
  check(
    'update: unknown id is 404',
    refused(
      await post('sted-gem', { sted: { id: '0123456789abcdef', rev: 1, navn: 'Ny' } }),
      404,
      'mangler',
    ),
  );

  const staleTry = await post('sted-gem', { sted: { id: T.id, rev: 7, navn: 'Forkert' } });
  const afterStale = (await get('sted', `id=${T.id}`)).json.sted;
  check(
    'rev: a stale update is 409 and changes nothing',
    refused(staleTry, 409, 'rev') && afterStale.rev === 1 && afterStale.navn === 'Test sted',
    staleTry.text,
  );
  const okUpdate = await post('sted-gem', {
    sted: { id: T.id, rev: 1, navn: 'Test sted to', web: null },
  });
  check(
    'rev: a current update bumps the rev and keeps other fields',
    okUpdate.json?.sted?.rev === 2 &&
      okUpdate.json.sted.navn === 'Test sted to' &&
      okUpdate.json.sted.web === null &&
      okUpdate.json.sted.menu === 'https://eksempel.dk/menu?a=1',
    okUpdate.text,
  );

  const visitBase = { dato: '2026-11-01', bolle: 4, smor: 4, ost: 4.5, kaffe: 3, sodt: 5 };
  const visitCases = [
    ['dato not a date', { dato: '2026-13-01' }, 'dato'],
    ['dato 30 February', { dato: '2026-02-30' }, 'dato'],
    ['dato format', { dato: '1.11.2026' }, 'dato'],
    ['dato before 2015', { dato: '2014-12-31' }, 'dato'],
    ['dato after tomorrow', { dato: isoDay(2) }, 'dato'],
    ['dato missing', { dato: undefined }, 'dato'],
    ['bolle 7.5', { bolle: 7.5 }, 'bolle'],
    ['bolle negative', { bolle: -0.5 }, 'bolle'],
    ['bolle quarter', { bolle: 4.25 }, 'bolle'],
    ['bolle text', { bolle: '4' }, 'bolle'],
    ['smor 8', { smor: 8 }, 'smor'],
    ['smor 3.3', { smor: 3.3 }, 'smor'],
    ['ost missing', { ost: undefined }, 'ost'],
    ['ost null', { ost: null }, 'ost'],
    ['kaffe 7.01', { kaffe: 7.01 }, 'kaffe'],
    ['sodt -1', { sodt: -1 }, 'sodt'],
    ['pris 2000.01', { pris: 2000.01 }, 'pris'],
    ['pris negative', { pris: -1 }, 'pris'],
    ['pris 3 decimals', { pris: 1.234 }, 'pris'],
    ['pris text', { pris: '35' }, 'pris'],
    ['prisKit 2001', { prisKit: 2001 }, 'prisKit'],
    ['prisKit 3 decimals', { prisKit: 10.005 }, 'prisKit'],
    ['ostetype empty', { ostetype: '' }, 'ostetype'],
    ['ostetype too long', { ostetype: 'x'.repeat(61) }, 'ostetype'],
    ['ostetype number', { ostetype: 1 }, 'ostetype'],
    ['link elsewhere', { link: 'https://example.com/p/ABCDEFGHIJK/' }, 'link'],
    ['link http', { link: 'http://www.instagram.com/p/ABCDEFGHIJK/' }, 'link'],
    ['link profile', { link: 'https://www.instagram.com/bolle_med_ost/' }, 'link'],
    ['link stories', { link: 'https://www.instagram.com/stories/x/ABCDEFGHIJK/' }, 'link'],
    ['link short id', { link: 'https://www.instagram.com/p/ab/' }, 'link'],
    ['link empty', { link: '' }, 'link'],
    ['note not base64url', { note: 'a+b/c=' }, 'note'],
    ['note too big', { note: Buffer.alloc(4097, 1).toString('base64url') }, 'note'],
    ['note number', { note: 7 }, 'note'],
    ['note empty', { note: '' }, 'note'],
    ['uid short', { uid: 'abc' }, 'uid'],
    ['uid capitals', { uid: 'ABCDEF0123456789ABCDEF0123456789' }, 'uid'],
  ];
  let invalidVisits = 0;
  for (const [label, patch, field] of visitCases) {
    const besoeg = { ...visitBase, ...patch };
    for (const key of Object.keys(besoeg)) if (besoeg[key] === undefined) delete besoeg[key];
    const r = await post('besoeg-gem', { sted: T.id, besoeg });
    if (!refused(r, 422, 'ugyldig', field)) {
      invalidVisits++;
      check(`visit validation: ${label}`, false, [r.status, r.text]);
    } else passed++;
  }
  check(
    'visit validation: every case refused, nothing stored',
    invalidVisits === 0 && (await get('sted', `id=${T.id}`)).json.sted.besog.length === 0,
  );
  check(
    'visit validation: no besoeg object',
    refused(await post('besoeg-gem', { sted: T.id }), 422, 'ugyldig', 'besoeg'),
  );
  check(
    'visit validation: bad place id',
    refused(await post('besoeg-gem', { sted: 'x', besoeg: visitBase }), 422, 'ugyldig', 'sted'),
  );
  check(
    'visit: unknown place is 404',
    refused(
      await post('besoeg-gem', { sted: '0123456789abcdef', besoeg: visitBase }),
      404,
      'mangler',
    ),
  );

  const uid1 = 'a'.repeat(32);
  const note = Buffer.concat([Buffer.from([1, 1]), Buffer.alloc(40, 9)]).toString('base64url');
  const visitCreated = await post('besoeg-gem', {
    sted: T.id,
    besoeg: {
      ...visitBase,
      uid: uid1,
      ostetype: 'Gouda, 2 år',
      pris: 0,
      prisKit: 2000,
      link: 'https://instagram.com/reel/ABCDEFGHIJK/?igsh=abc',
      note,
      bmo: 1,
      kit: 1,
    },
  });
  const V = visitCreated.json?.besoeg;
  check(
    'visit: created with the server score, normalised link and the note kept',
    visitCreated.status === 200 &&
      V?.bmo === jsBmo(visitBase) &&
      V.kit === jsKit(visitBase) &&
      V.uid === uid1 &&
      V.rev === 1 &&
      V.link === 'https://www.instagram.com/reel/ABCDEFGHIJK/' &&
      V.note === note &&
      V.pris === 0 &&
      V.prisKit === 2000 &&
      V.ostetype === 'Gouda, 2 år' &&
      V.skjult === 0,
    visitCreated.text,
  );
  const tomorrow = await post('besoeg-gem', {
    sted: T.id,
    besoeg: {
      ...visitBase,
      dato: isoDay(1),
      uid: 'b'.repeat(32),
      bolle: 0,
      smor: 7,
      ost: 0,
      kaffe: 7,
      sodt: 0,
    },
  });
  check(
    'visit: tomorrow and scores 0 and 7 are accepted',
    tomorrow.status === 200 && tomorrow.json.besoeg.bmo === jsBmo({ bolle: 0, smor: 7, ost: 0 }),
    tomorrow.text,
  );
  const oldest = await post('besoeg-gem', {
    sted: T.id,
    besoeg: { ...visitBase, dato: '2015-01-01' },
  });
  check(
    'visit: 1 Jan 2015 is accepted and a uid is made when none is sent',
    oldest.status === 200 && /^[0-9a-f]{32}$/.test(oldest.json.besoeg.uid),
    oldest.text,
  );
  check(
    'visit: a used uid is 409 optaget',
    refused(
      await post('besoeg-gem', { sted: T.id, besoeg: { ...visitBase, uid: uid1 } }),
      409,
      'optaget',
    ),
  );
  const visitStale = await post('besoeg-gem', { sted: T.id, besoeg: { id: V.id, rev: 5, ost: 6 } });
  check(
    'rev: a stale visit update is 409 and changes nothing',
    refused(visitStale, 409, 'rev') &&
      (await get('sted', `id=${T.id}`)).json.sted.besog.find(v => v.id === V.id).ost === 4.5,
  );
  const visitUpdated = await post('besoeg-gem', {
    sted: T.id,
    besoeg: { id: V.id, rev: 1, ost: 6, pris: null, ostetype: null },
  });
  check(
    'visit: a partial update recomputes the score and keeps the rest',
    visitUpdated.json?.besoeg?.rev === 2 &&
      visitUpdated.json.besoeg.bmo === jsBmo({ ...visitBase, ost: 6 }) &&
      visitUpdated.json.besoeg.kit === jsKit({ ...visitBase, ost: 6 }) &&
      visitUpdated.json.besoeg.pris === null &&
      visitUpdated.json.besoeg.note === note &&
      visitUpdated.json.besoeg.link === V.link,
    visitUpdated.text,
  );
  check(
    'visit: a uid cannot change',
    refused(
      await post('besoeg-gem', { sted: T.id, besoeg: { id: V.id, rev: 2, uid: 'c'.repeat(32) } }),
      422,
      'ugyldig',
      'uid',
    ),
  );
  check(
    'visit: another place cannot take the visit',
    refused(
      await post('besoeg-gem', { sted: rondo.id, besoeg: { id: V.id, rev: 2, ost: 5 } }),
      404,
      'mangler',
    ),
  );
  const visitsOfT = (await get('sted', `id=${T.id}`)).json.sted.besog;
  check(
    'visit: newest first',
    visitsOfT.map(v => v.dato).join() === [isoDay(1), '2026-11-01', '2015-01-01'].join(),
    visitsOfT.map(v => v.dato),
  );

  const draftId = 'd'.repeat(32);
  const draftSeed = phpRaw(
    'tx(function () use ($argv) { db_run("INSERT INTO kladde (id, medlem, boks, rev, aendret) VALUES (?, ?, ?, 1, ?)", [$argv[1], $argv[2], seal("kladde", "boks", $argv[1], "boks"), now()]); });',
    [draftId, memberA.medlem],
  );
  check('draft: seeded', draftSeed.status === 0 && count('kladde') === 1, draftSeed.stderr);
  const badDraftVisit = await post('besoeg-gem', {
    sted: T.id,
    besoeg: { ...visitBase, uid: draftId, dato: '1999-01-01' },
  });
  check(
    'draft: a refused visit leaves the draft',
    refused(badDraftVisit, 422, 'ugyldig', 'dato') && count('kladde') === 1,
  );
  const fromDraft = await post('besoeg-gem', {
    sted: T.id,
    besoeg: { ...visitBase, uid: draftId, kaffe: 4 },
  });
  check(
    'draft: a visit saved with the draft id removes the draft',
    fromDraft.status === 200 && fromDraft.json.besoeg.uid === draftId && count('kladde') === 0,
    fromDraft.text,
  );

  const hideRondo = await post('skjul', { type: 'sted', id: rondo.id, rev: 1, skjult: true });
  check(
    'skjul: hides a place, new rev, undo id',
    hideRondo.json?.rev === 2 && /^[0-9a-f]{16}$/.test(hideRondo.json.aendring),
    hideRondo.text,
  );
  check(
    'skjul: the place leaves the leaves and shows hidden in the list',
    !leavesNow().some(l => l.value.slug === 'rondo') &&
      (await listPlaces()).find(p => p.slug === 'rondo').skjult === 1,
  );
  check(
    'skjul: a stale rev is 409',
    refused(await post('skjul', { type: 'sted', id: rondo.id, rev: 1, skjult: false }), 409, 'rev'),
  );
  const showRondo = await post('skjul', { type: 'sted', id: rondo.id, rev: 2, skjult: false });
  check(
    'skjul: shows it again',
    showRondo.json?.rev === 3 && leavesNow().some(l => l.value.slug === 'rondo'),
    showRondo.text,
  );
  const rondoVisits = (await get('sted', `id=${rondo.id}`)).json.sted.besog;
  const hideVisit = await post('skjul', {
    type: 'besoeg',
    id: rondoVisits[0].id,
    rev: 1,
    skjult: 1,
  });
  const rondoLeaf = leavesNow().find(l => l.value.slug === 'rondo').value;
  const listedHidden = (await get('sted', `id=${rondo.id}`)).json.sted.besog[0];
  check(
    'skjul: a hidden visit leaves the leaf but stays in the editor',
    hideVisit.status === 200 &&
      rondoLeaf.besog.length === 1 &&
      listedHidden.skjult === 1 &&
      (await listPlaces()).find(p => p.slug === 'rondo').bmo === 2.7,
  );
  const leafCount = leavesNow().length;
  const hideOther = await post('skjul', {
    type: 'besoeg',
    id: rondoVisits[1].id,
    rev: 1,
    skjult: 1,
  });
  check(
    'skjul: a place with every visit hidden is not in the leaves',
    hideOther.status === 200 &&
      !leavesNow().some(l => l.value.slug === 'rondo') &&
      leavesNow().length === leafCount - 1,
  );
  await post('skjul', { type: 'besoeg', id: rondoVisits[0].id, rev: 2, skjult: 0 });
  await post('skjul', { type: 'besoeg', id: rondoVisits[1].id, rev: 2, skjult: 0 });
  check(
    'skjul: unknown type is 422',
    refused(
      await post('skjul', { type: 'kort', id: rondo.id, rev: 3, skjult: 1 }),
      422,
      'ugyldig',
      'type',
    ),
  );
  check(
    'skjul: skjult must be a flag',
    refused(
      await post('skjul', { type: 'sted', id: rondo.id, rev: 3, skjult: 'ja' }),
      422,
      'ugyldig',
      'skjult',
    ),
  );
  check(
    'skjul: rev must be a number',
    refused(
      await post('skjul', { type: 'sted', id: rondo.id, rev: '3', skjult: 1 }),
      422,
      'ugyldig',
      'rev',
    ),
  );
  check(
    'skjul: unknown id is 404',
    refused(
      await post('skjul', { type: 'sted', id: '0123456789abcdef', rev: 1, skjult: 1 }),
      404,
      'mangler',
    ),
  );

  setClock(400);
  const stale = await post('slet', { type: 'sted', id: T.id, rev: 2 });
  check(
    'slet: a stale Face ID is 403 trin and nothing moves',
    refused(stale, 403, 'trin') && (await get('sted', `id=${T.id}`)).status === 200,
    stale.text,
  );
  renew();
  const staleRev = await post('slet', { type: 'sted', id: T.id, rev: 1 });
  check('slet: a stale rev is 409', refused(staleRev, 409, 'rev'));
  check(
    'slet: bad type is 422',
    refused(await post('slet', { type: 'x', id: T.id, rev: 2 }), 422, 'ugyldig', 'type'),
  );
  const homeBeforeDelete = (await get('hjem')).json.tal;
  const deleted = await post('slet', { type: 'sted', id: T.id, rev: 2 });
  check(
    'slet: with a fresh Face ID it moves to the bin',
    deleted.status === 200 &&
      /^[0-9a-f]{16}$/.test(deleted.json.aendring) &&
      Object.keys(deleted.json).join() === 'ok,aendring',
    deleted.text,
  );
  check(
    'slet: the place is gone from the list and the page',
    (await get('sted', `id=${T.id}`)).status === 404 &&
      !(await listPlaces()).some(p => p.id === T.id),
  );
  const bin1 = (await get('papirkurv')).json.ting;
  const binT = bin1.find(t => t.id === T.id);
  check(
    'papirkurv: lists the place with 30 days left and a plain line',
    binT?.type === 'sted' &&
      binT.navn === 'Test sted to' &&
      binT.dage === 30 &&
      binT.sub === 'Sted med 4 anmeldelser' &&
      binT.slettet > 0 &&
      Object.keys(binT).join() === 'type,id,navn,sub,slettet,dage',
    bin1,
  );
  const restored = await post('gendan', { type: 'sted', id: T.id });
  check(
    'gendan: restores the place with its visits',
    restored.status === 200 &&
      (await get('sted', `id=${T.id}`)).json.sted.besog.length === 4 &&
      (await get('papirkurv')).json.ting.length === 0,
    restored.text,
  );
  check(
    'gendan: something not in the bin is 404',
    refused(await post('gendan', { type: 'sted', id: T.id }), 404, 'mangler'),
  );
  const visitNow = (await get('sted', `id=${T.id}`)).json.sted.besog.find(v => v.uid === uid1);
  const delVisit = await post('slet', { type: 'besoeg', id: visitNow.id, rev: visitNow.rev });
  const binV = (await get('papirkurv')).json.ting.find(t => t.id === visitNow.id);
  check(
    'papirkurv: a visit shows the place name and the date',
    delVisit.status === 200 &&
      binV?.type === 'besoeg' &&
      binV.navn === 'Test sted to' &&
      binV.sub === 'Anmeldelse, 1. nov. 2026' &&
      binV.dage === 30,
    binV,
  );
  check(
    'slet: a deleted visit is out of the place and the leaves',
    !(await get('sted', `id=${T.id}`)).json.sted.besog.some(v => v.id === visitNow.id),
  );
  const restoredVisit = await post('gendan', { type: 'besoeg', id: visitNow.id });
  check(
    'gendan: restores a visit',
    restoredVisit.status === 200 &&
      (await get('sted', `id=${T.id}`)).json.sted.besog.some(v => v.id === visitNow.id),
  );

  const undoPlace = await post('sted-gem', {
    sted: { id: T.id, rev: (await get('sted', `id=${T.id}`)).json.sted.rev, navn: 'Fortrydelse' },
  });
  const beforeUndo = (await get('sted', `id=${T.id}`)).json.sted;
  const undone = await post('fortryd', { aendring: undoPlace.json.aendring });
  const afterUndo = (await get('sted', `id=${T.id}`)).json.sted;
  check(
    'fortryd: inside 30 seconds the value is back, the rev moves on',
    undone.status === 200 &&
      afterUndo.navn === 'Test sted to' &&
      beforeUndo.navn === 'Fortrydelse' &&
      afterUndo.rev === beforeUndo.rev + 1 &&
      afterUndo.slug === 'test-sted-to',
    [undone.text, afterUndo.navn],
  );
  check(
    'fortryd: the same change twice is 409',
    refused(await post('fortryd', { aendring: undoPlace.json.aendring }), 409, 'rev'),
  );

  const change1 = await post('sted-gem', { sted: { id: T.id, rev: afterUndo.rev, by: 'Første' } });
  const change2 = await post('sted-gem', {
    sted: { id: T.id, rev: change1.json.sted.rev, by: 'Anden' },
  });
  check(
    'fortryd: refused when a newer change touched the row',
    refused(await post('fortryd', { aendring: change1.json.aendring }), 409, 'rev') &&
      (await get('sted', `id=${T.id}`)).json.sted.by === 'Anden',
  );
  const otherUndo = await post('fortryd', { aendring: change2.json.aendring }, B);
  check(
    'fortryd: refused for another member and nothing changes',
    refused(otherUndo, 404, 'mangler') &&
      (await get('sted', `id=${T.id}`)).json.sted.by === 'Anden',
    otherUndo.text,
  );
  const afvistLines = sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n;
  check('fortryd: the refusal is a Logbog line', afvistLines === 1, afvistLines);
  const ownUndo = await post('fortryd', { aendring: change2.json.aendring });
  check(
    'fortryd: the newest own change can be undone',
    ownUndo.status === 200 && (await get('sted', `id=${T.id}`)).json.sted.by === 'Første',
  );
  check(
    'fortryd: unknown change is 404',
    refused(await post('fortryd', { aendring: '0123456789abcdef' }), 404, 'mangler'),
  );
  check(
    'fortryd: malformed id is 422',
    refused(await post('fortryd', { aendring: 'x' }), 422, 'ugyldig', 'aendring'),
  );

  const slow = await post('sted-gem', {
    sted: { id: T.id, rev: (await get('sted', `id=${T.id}`)).json.sted.rev, by: 'For sent' },
  });
  setClock(clock + 31);
  const late = await post('fortryd', { aendring: slow.json.aendring });
  check(
    'fortryd: after 30 seconds it is refused and the change stays',
    refused(late, 409, 'rev') && (await get('sted', `id=${T.id}`)).json.sted.by === 'For sent',
    late.text,
  );

  const hideChange = await post('skjul', {
    type: 'sted',
    id: T.id,
    rev: (await get('sted', `id=${T.id}`)).json.sted.rev,
    skjult: true,
  });
  await post('fortryd', { aendring: hideChange.json.aendring });
  check('fortryd: undoes a hide', (await get('sted', `id=${T.id}`)).json.sted.skjult === 0);
  const delChange = await post('slet', {
    type: 'sted',
    id: rondo.id,
    rev: (await get('sted', `id=${rondo.id}`)).json.sted.rev,
  });
  await post('fortryd', { aendring: delChange.json.aendring });
  check(
    'fortryd: undoes a delete',
    (await get('sted', `id=${rondo.id}`)).status === 200 &&
      (await get('papirkurv')).json.ting.every(t => t.id !== rondo.id),
  );
  const fresh = await post('sted-gem', { sted: { ...base, navn: 'Kun et øjeblik' } });
  const freshUndo = await post('fortryd', { aendring: fresh.json.aendring });
  check(
    'fortryd: undoes a create and frees the slug',
    freshUndo.status === 200 &&
      (await get('sted', `id=${fresh.json.sted.id}`)).status === 404 &&
      (await post('sted-gem', { sted: { ...base, navn: 'Kun et øjeblik' } })).json.sted.slug ===
        'kun-et-ojeblik',
  );
  const withVisit = await post('sted-gem', { sted: { ...base, navn: 'Med besøg' } });
  const withVisitChange = withVisit.json.aendring;
  await post('besoeg-gem', { sted: withVisit.json.sted.id, besoeg: visitBase });
  check(
    'fortryd: a place that got a visit meanwhile cannot be undone',
    refused(await post('fortryd', { aendring: withVisitChange }), 409, 'rev'),
  );
  const lastVisit = await post('besoeg-gem', {
    sted: withVisit.json.sted.id,
    besoeg: { ...visitBase, dato: '2026-10-01' },
  });
  const visitUndo = await post('fortryd', { aendring: lastVisit.json.aendring });
  check(
    'fortryd: undoes a visit create',
    visitUndo.status === 200 &&
      (await get('sted', `id=${withVisit.json.sted.id}`)).json.sted.besog.length === 1,
  );
  const renamedBack = await post('sted-gem', {
    sted: { id: secondRondo.json.sted.id, rev: 2, navn: 'Rondo Igen' },
  });
  await post('fortryd', { aendring: renamedBack.json.aendring });
  check(
    'fortryd: restores an earlier slug',
    (await get('sted', `id=${secondRondo.json.sted.id}`)).json.sted.slug === 'rondo-test',
  );

  const binPlace = thirdRondo.json.sted;
  const binVisitPlace = withVisit.json.sted;
  const visitInBin = (await get('sted', `id=${binVisitPlace.id}`)).json.sted.besog[0];
  await post('slet', { type: 'sted', id: binPlace.id, rev: 1 });
  await post('slet', { type: 'besoeg', id: visitInBin.id, rev: visitInBin.rev });
  const igenWithBin = admin(['importer', '--igen', importFile]);
  check(
    'import: --igen refuses while the bin holds something',
    igenWithBin.status === 1 && /Papirkurven/.test(igenWithBin.stdout) && count('sted') > 119,
    igenWithBin.stdout,
  );
  setClock(clock + 29 * 86400);
  renew();
  const early = admin(['ryd']);
  check(
    'ryd: nothing is purged at 29 days',
    /Ryddet: 0/.test(early.stdout) && count('sted') > 119,
    early.stdout,
  );
  const homeEarly = (await get('papirkurv')).json.ting;
  check(
    'papirkurv: days left count down',
    homeEarly.length === 2 && homeEarly.every(t => t.dage === 1),
    homeEarly,
  );
  setClock(clock + 2 * 86400);
  renew();
  const purgeTrigger = await post('skjul', {
    type: 'sted',
    id: T.id,
    rev: (await get('sted', `id=${T.id}`)).json.sted.rev,
    skjult: false,
  });
  const purgedPlace = (await get('papirkurv')).json.ting;
  check(
    'purge: the next write request purges what is older than 30 days',
    purgeTrigger.status === 200 &&
      purgedPlace.length === 0 &&
      sql('SELECT COUNT(*) AS n FROM sted WHERE id = ?', [binPlace.id])[0].n === 0 &&
      sql('SELECT COUNT(*) AS n FROM besoeg WHERE id = ?', [visitInBin.id])[0].n === 0,
    purgedPlace,
  );
  const rydLines = sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'ryd'")[0].n;
  check('purge: each purge is a Logbog line', rydLines === 2, rydLines);

  const cliPlace = await post('sted-gem', { sted: { ...base, navn: 'Til CLI' } });
  await post('slet', { type: 'sted', id: cliPlace.json.sted.id, rev: 1 });
  setClock(clock + 31 * 86400);
  renew();
  const cliRyd = admin(['ryd']);
  check(
    'ryd: the CLI command purges past 30 days and logs it',
    /Ryddet: 1/.test(cliRyd.stdout) &&
      sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'ryd'")[0].n === 3,
    cliRyd.stdout,
  );

  const lastPlace = await post('sted-gem', { sted: { ...base, navn: 'Venter' } });
  const homePending = (await get('hjem')).json;
  check(
    'hjem: changes wait for the first publish',
    homePending.venter >= 119 && homePending.udgivet === null,
    homePending.venter,
  );
  const publishedAt = phpRun(
    '$t = now(); tx(function () use ($t, $argv) { db_run("INSERT INTO udgivelse (nr, tid, medlem, rod, noegle, antal) VALUES (1, ?, ?, ?, 1, 119)", [$t, $argv[1], "00"]); }); echo json_encode($t);',
    undefined,
    [memberA.medlem],
  );
  setClock(clock + 10);
  const homePublished = (await get('hjem')).json;
  check(
    'hjem: after a publish nothing waits and the number is shown',
    homePublished.venter === 0 &&
      homePublished.udgivet?.nr === 1 &&
      homePublished.udgivet.tid === publishedAt,
    [homePublished.venter, homePublished.udgivet],
  );
  await post('sted-gem', { sted: { id: bySlug.mirabelle.id, rev: 1, by: 'Ny' } });
  check('hjem: one place changed since the publish', (await get('hjem')).json.venter === 1);
  const hiddenOne = bySlug.hart;
  await post('skjul', {
    type: 'sted',
    id: hiddenOne.id,
    rev: (await get('sted', `id=${hiddenOne.id}`)).json.sted.rev,
    skjult: true,
  });
  check('hjem: hiding a published place counts as a change', (await get('hjem')).json.venter === 2);
  await post('skjul', {
    type: 'sted',
    id: hiddenOne.id,
    rev: (await get('sted', `id=${hiddenOne.id}`)).json.sted.rev,
    skjult: false,
  });

  const bytes = ['studio.sqlite', 'studio.sqlite-wal', 'studio.sqlite-shm']
    .filter(f => fs.existsSync(path.join(data, f)))
    .map(f => fs.readFileSync(path.join(data, f)));
  const haystack = Buffer.concat(bytes);
  const secrets = [
    'Rondo',
    'instagram.com',
    'Vesterhavsost',
    'Nørrebro',
    'Mirabelle',
    'Test sted',
    'Gouda',
    'eksempel.dk',
    'Hart Bageri',
    'rondo',
    'lille-bakery',
  ];
  const leaked = secrets.filter(s => haystack.includes(Buffer.from(s)));
  check(
    'at rest: the database files hold no place name, address or cheese name',
    leaked.length === 0 && haystack.length > 100000,
    leaked,
  );

  const logKinds = Object.fromEntries(
    sql('SELECT art, COUNT(*) AS n FROM logbog GROUP BY art').map(r => [r.art, r.n]),
  );
  check(
    'logbog: every kind of data change is logged',
    ['import', 'ret', 'skjul', 'vis', 'slet', 'gendan', 'ryd', 'fortryd', 'afvist'].every(
      k => logKinds[k] > 0,
    ),
    logKinds,
  );
  const logCheck = admin(['logbog', 'tjek']);
  check('logbog: the chain is whole', logCheck.status === 0, logCheck.stdout);
  check('logbog: the text is sealed', !haystack.includes(Buffer.from('"raekke"')));

  const nasty = JSON.parse(importText);
  const sample = nasty.steder[0].besog[0];
  nasty.steder = [
    {
      navn: 'Komma, "citat"',
      slug: 'komma',
      by: 'Linje\nskift',
      lat: 55.7,
      lon: 12.5,
      bun: 1,
      besog: [
        { ...sample, ostetype: '=1+1', pris: -5 },
        { ...sample, dato: '2022-03-01', ostetype: '+cmd', pris: null },
      ],
    },
    {
      navn: '@navn',
      slug: 'at',
      by: '-minus',
      lat: 55.7,
      lon: 12.5,
      bun: 2,
      besog: [
        { ...sample, dato: '2022-04-01', ostetype: 'a\r\nb', pris: 10.5, link: null },
        { ...sample, dato: '2022-05-01', ostetype: 'plain', pris: null },
      ],
    },
  ];
  delete nasty.stationer;
  for (const p of nasty.steder)
    for (const v of p.besog) {
      delete v.bmo;
      delete v.kit;
    }
  const nastyFile = path.join(scratch, 'grim.json');
  fs.writeFileSync(nastyFile, JSON.stringify(nasty));
  setClock(clock + 40 * 86400);
  renew();
  admin(['ryd']);
  const nastyRun = admin(['importer', '--igen', nastyFile]);
  check(
    'import: --igen replaces everything when the bin is empty',
    nastyRun.status === 0 && count('sted') === 2 && count('besoeg') === 4,
    nastyRun.stdout + nastyRun.stderr,
  );
  const csv1 = (await get('eksport', 'format=csv')).json.indhold;
  const rows1 = parseCsv(csv1);
  const byOste = Object.fromEntries(rows1.slice(1).map(r => [r[10], r]));
  check(
    'eksport: header and one line per visit, even with line breaks inside cells',
    rows1.length === 5 && rows1.every(r => r.length === rows1[0].length),
    rows1.length,
  );
  check(
    'eksport: commas, quotes and line breaks survive a round trip',
    rows1.some(r => r[0] === 'Komma, "citat"') &&
      rows1.some(r => r[1] === 'Linje\nskift') &&
      rows1.some(r => r[10] === 'a\r\nb'),
    rows1,
  );
  check(
    'eksport: a cell starting with = + - or @ gets a leading apostrophe',
    byOste["'=1+1"] &&
      byOste["'+cmd"] &&
      rows1.some(r => r[0] === "'@navn") &&
      rows1.some(r => r[1] === "'-minus"),
    rows1.map(r => r[0] + '|' + r[10]),
  );
  check(
    'eksport: a number is not touched and an empty cell stays empty',
    byOste["'=1+1"][11] === '-5' &&
      byOste['plain'][11] === '' &&
      byOste['plain'][13] === sample.link,
    byOste['plain'],
  );
  check(
    'eksport: the raw text holds the escaped cells',
    csv1.includes('"Komma, ""citat"""') && csv1.includes("'=1+1"),
    csv1.slice(0, 300),
  );

  renew();
  const faceIdPlace = await post('sted-gem', { sted: { ...base, navn: 'Kun med Face ID' } });
  const P = faceIdPlace.json?.sted ?? {};
  const faceIdVisit = await post('besoeg-gem', { sted: P.id, besoeg: visitBase });
  const faceIdHide = await post('skjul', { type: 'sted', id: P.id, rev: P.rev, skjult: true });
  const faceIdUndo = await post('fortryd', { aendring: faceIdHide.json?.aendring });
  const faceIdRev = (await get('sted', `id=${P.id}`)).json?.sted?.rev;
  await post('slet', { type: 'sted', id: P.id, rev: faceIdRev });
  const faceIdRestore = await post('gendan', { type: 'sted', id: P.id });
  check(
    'step-up: with a fresh Face ID sted-gem, besoeg-gem, skjul, fortryd and gendan work',
    [faceIdPlace, faceIdVisit, faceIdHide, faceIdUndo, faceIdRestore].every(r => r.status === 200),
    [faceIdPlace, faceIdVisit, faceIdHide, faceIdUndo, faceIdRestore].map(r => r.text.slice(0, 80)),
  );
  setClock(clock + 301);
  const tally = () => ['sted', 'besoeg', 'aendring', 'logbog'].map(count).join(',');
  const tallyBefore = tally();
  const placeRev = (await get('sted', `id=${P.id}`)).json?.sted?.rev;
  const staleWrites = [
    ['sted-gem', { sted: { ...base, navn: 'For gammelt Face ID' } }],
    ['sted-gem', { sted: { id: P.id, rev: placeRev, navn: 'Omdøbt uden Face ID' } }],
    ['besoeg-gem', { sted: P.id, besoeg: { ...visitBase, dato: '2026-10-02' } }],
    ['skjul', { type: 'sted', id: P.id, rev: placeRev, skjult: true }],
    ['gendan', { type: 'sted', id: P.id }],
    ['fortryd', { aendring: faceIdRestore.json?.aendring }],
  ];
  for (const [h, body] of staleWrites) {
    const r = await post(h, body);
    check(
      `step-up: ${h} with Face ID older than 300 seconds is 403 trin`,
      refused(r, 403, 'trin'),
      r.text,
    );
  }
  check('step-up: the refused writes changed nothing', tally() === tallyBefore, [
    tallyBefore,
    tally(),
  ]);
  for (const [h, query] of [
    ['hjem', ''],
    ['steder', ''],
    ['sted', `id=${P.id}`],
    ['papirkurv', ''],
    ['eksport', 'format=csv'],
    ['eksport', 'format=json'],
  ]) {
    const r = await get(h, query);
    check(
      `step-up: ${h} ${query} still works on a session alone`,
      r.status === 200 && r.json?.ok === true,
      r.text.slice(0, 200),
    );
  }
  check('server: no error in the log', !/studio:/.test(serverLog), serverLog);
} finally {
  try {
    process.kill(-server.pid, 'SIGTERM');
  } catch {}
  await pause(400);
  for (let i = 0; i < 30 && (await portOpen()); i++) {
    try {
      process.kill(-server.pid, 'SIGKILL');
    } catch {}
    await pause(200);
  }
  for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true });
}

function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(k => [k, sortKeysDeep(value[k])]),
    );
  return value;
}

const portFree = !(await portOpen());
check('port is free again', portFree);
console.log(`ok ${passed}, fail ${failed}`);
process.exit(failed === 0 ? 0 : 1);
