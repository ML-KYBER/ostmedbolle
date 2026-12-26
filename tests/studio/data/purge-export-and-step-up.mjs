import fs from 'node:fs';
import path from 'node:path';
import {
  admin,
  check,
  clock,
  count,
  data,
  get,
  importText,
  memberA,
  parseCsv,
  phpRun,
  post,
  refused,
  renew,
  scratch,
  serverLog,
  setClock,
  shared,
  sql,
  tally,
} from './common.mjs';

async function publishedPlacesAndTheDatabase() {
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
  await post('sted-gem', { sted: { id: shared.bySlug.mirabelle.id, rev: 1, by: 'Ny' } });
  check('hjem: one place changed since the publish', (await get('hjem')).json.venter === 1);
  const hiddenOne = shared.bySlug.hart;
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

  shared.nasty = JSON.parse(importText);
  shared.sample = shared.nasty.steder[0].besog[0];
  shared.nasty.steder = [
    {
      navn: 'Komma, "citat"',
      slug: 'komma',
      by: 'Linje\nskift',
      lat: 55.7,
      lon: 12.5,
      bun: 1,
      besog: [
        { ...shared.sample, ostetype: '=1+1', pris: -5 },
        { ...shared.sample, dato: '2022-03-01', ostetype: '+cmd', pris: null },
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
        { ...shared.sample, dato: '2022-04-01', ostetype: 'a\r\nb', pris: 10.5, link: null },
        { ...shared.sample, dato: '2022-05-01', ostetype: 'plain', pris: null },
      ],
    },
  ];
}

async function exportsAreSafe() {
  delete shared.nasty.stationer;
  for (const p of shared.nasty.steder)
    for (const v of p.besog) {
      delete v.bmo;
      delete v.kit;
    }
  const nastyFile = path.join(scratch, 'grim.json');
  fs.writeFileSync(nastyFile, JSON.stringify(shared.nasty));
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
      byOste['plain'][13] === shared.sample.link,
    byOste['plain'],
  );
  check(
    'eksport: the raw text holds the escaped cells',
    csv1.includes('"Komma, ""citat"""') && csv1.includes("'=1+1"),
    csv1.slice(0, 300),
  );

  renew();
  const faceIdPlace = await post('sted-gem', { sted: { ...shared.base, navn: 'Kun med Face ID' } });
  shared.P = faceIdPlace.json?.sted ?? {};
  const faceIdVisit = await post('besoeg-gem', { sted: shared.P.id, besoeg: shared.visitBase });
  const faceIdHide = await post('skjul', {
    type: 'sted',
    id: shared.P.id,
    rev: shared.P.rev,
    skjult: true,
  });
  const faceIdUndo = await post('fortryd', { aendring: faceIdHide.json?.aendring });
  const faceIdRev = (await get('sted', `id=${shared.P.id}`)).json?.sted?.rev;
  await post('slet', { type: 'sted', id: shared.P.id, rev: faceIdRev });
  const faceIdRestore = await post('gendan', { type: 'sted', id: shared.P.id });
  check(
    'step-up: with a fresh Face ID sted-gem, besoeg-gem, skjul, fortryd and gendan work',
    [faceIdPlace, faceIdVisit, faceIdHide, faceIdUndo, faceIdRestore].every(r => r.status === 200),
    [faceIdPlace, faceIdVisit, faceIdHide, faceIdUndo, faceIdRestore].map(r => r.text.slice(0, 80)),
  );
  setClock(clock + 301);
  shared.tallyBefore = tally();
  const placeRev = (await get('sted', `id=${shared.P.id}`)).json?.sted?.rev;
  shared.staleWrites = [
    ['sted-gem', { sted: { ...shared.base, navn: 'For gammelt Face ID' } }],
    ['sted-gem', { sted: { id: shared.P.id, rev: placeRev, navn: 'Omdøbt uden Face ID' } }],
    ['besoeg-gem', { sted: shared.P.id, besoeg: { ...shared.visitBase, dato: '2026-10-02' } }],
    ['skjul', { type: 'sted', id: shared.P.id, rev: placeRev, skjult: true }],
    ['gendan', { type: 'sted', id: shared.P.id }],
    ['fortryd', { aendring: faceIdRestore.json?.aendring }],
  ];
}

export async function purgingAndExporting() {
  await publishedPlacesAndTheDatabase();
  await exportsAreSafe();
}

export async function staleFaceId() {
  for (const [h, body] of shared.staleWrites) {
    const r = await post(h, body);
    check(
      `step-up: ${h} with Face ID older than 300 seconds is 403 trin`,
      refused(r, 403, 'trin'),
      r.text,
    );
  }
  check('step-up: the refused writes changed nothing', tally() === shared.tallyBefore, [
    shared.tallyBefore,
    tally(),
  ]);
  for (const [h, query] of [
    ['hjem', ''],
    ['steder', ''],
    ['sted', `id=${shared.P.id}`],
    ['ostetyper', ''],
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
}
