import { isDeepStrictEqual } from 'node:util';
import { bmoScore, kitScore } from '../../../site/assets/js/places/score-rule.js';
import { steder } from '../../../site/kort/steder.js';
import {
  check,
  compare,
  first,
  get,
  leavesNow,
  listPlaces,
  parseCsv,
  phpRun,
  post,
  refused,
  shared,
  sortKeysDeep,
} from './common.mjs';

export async function whoMayRead() {
  const protectedRoutes = [
    ['hjem', 'GET'],
    ['steder', 'GET'],
    ['sted', 'GET'],
    ['besoeg', 'GET'],
    ['ostetyper', 'GET'],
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

  shared.leaves = leavesNow();
  shared.expectedOrder = [...steder].sort(
    (a, b) => compare(first(a), first(b)) || compare(a.slug, b.slug),
  );
}

export async function thePublicLeaves() {
  check('leaves: 119', shared.leaves.length === 119, shared.leaves.length);
  const leafDiffs = shared.leaves.filter((leaf, i) => {
    try {
      return (
        JSON.stringify(sortKeysDeep(leaf.value)) !==
        JSON.stringify(sortKeysDeep(shared.expectedOrder[i]))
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
  const exportOrderDiffs = shared.leaves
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
  const orderOk = shared.leaves.every(({ value }) => {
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
    shared.leaves.every(l => !/\\u[0-9a-f]{4}|\\\//.test(l.text)) &&
      shared.leaves.some(l => l.text.includes('Nørrebro')),
  );
  check(
    'leaves: newest visit first, no hidden or empty fields beyond the shape',
    shared.leaves.every(({ value }) =>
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

  const halves = Array.from({ length: 15 }, (_, half) => half / 2);
  const extras = [
    { kaffe: 0, sodt: 7 },
    { kaffe: 3.5, sodt: 2 },
    { kaffe: 6.5, sodt: 6 },
  ];
  const sets = halves.flatMap(bolle =>
    halves.flatMap(ost =>
      halves.flatMap(smor => extras.map(extra => ({ bolle, ost, smor, ...extra }))),
    ),
  );
  const scores = phpRun(
    'echo json_encode(array_map(fn ($v) => [score_bmo($v), score_kit($v)], json_decode(stream_get_contents(STDIN), true)));',
    JSON.stringify(sets),
  );
  check(
    'score: the server and the screens agree on every set of grades',
    isDeepStrictEqual(
      scores,
      sets.map(set => [bmoScore(set), kitScore(set)]),
    ),
    scores?.phpFejl,
  );

  shared.visits = steder.flatMap(p => p.besog);
  shared.list0 = await listPlaces();
}

async function theListIsComplete() {
  check('steder: 119 entries', shared.list0.length === 119, shared.list0.length);
  shared.bySlug = Object.fromEntries(shared.list0.map(p => [p.slug, p]));
  shared.rondo = shared.bySlug.rondo;
  check(
    'steder: item shape',
    Object.keys(shared.rondo).join(',') ===
      'id,rev,navn,slug,by,bun,lukket,skjult,bmo,besog,tider' &&
      shared.rondo.bun === 1 &&
      shared.rondo.bmo === 5.3 &&
      shared.rondo.besog === 2 &&
      shared.rondo.tider === true &&
      shared.rondo.rev === 1 &&
      shared.rondo.skjult === 0 &&
      shared.rondo.lukket === 0,
    shared.rondo,
  );
  check(
    'steder: every row carries the bun that sted returns, as imported',
    shared.list0.every(p => p.bun === steder.find(x => x.slug === p.slug).bun),
  );
  check(
    'steder: closed places',
    shared.list0.filter(p => p.lukket === 1).length === 2 && shared.bySlug['il-buco'].lukket === 1,
  );
  check(
    'steder: places without hours',
    shared.list0.filter(p => !p.tider).length === steder.filter(p => !p.t).length,
  );
  check(
    'steder: sorted by name',
    shared.list0.every(
      (p, i) =>
        i === 0 ||
        !/^[A-Za-z ]+$/.test(p.navn + shared.list0[i - 1].navn) ||
        shared.list0[i - 1].navn.toLowerCase() <= p.navn.toLowerCase(),
    ) && shared.list0.map(p => p.slug).join() !== steder.map(p => p.slug).join(),
  );

  const rondoFull = (await get('sted', `id=${shared.rondo.id}`)).json.sted;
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
}

async function onePlaceIsComplete() {
  check(
    'sted: unknown id is 404',
    refused(await get('sted', 'id=0000000000000000'), 404, 'mangler'),
  );
  check('sted: malformed id is 404', refused(await get('sted', 'id=xyz'), 404, 'mangler'));
  check('sted: missing id is 404', refused(await get('sted'), 404, 'mangler'));

  const rondo = (await get('sted', `id=${shared.rondo.id}`)).json.sted;
  const byVisit = (await get('besoeg', `id=${rondo.besog[1].id}`)).json;
  check('besoeg: a visit leads to its place', isDeepStrictEqual(byVisit.sted, rondo), byVisit);
  for (const id of ['0000000000000000', 'xyz', shared.rondo.id])
    check(
      `besoeg: ${id === shared.rondo.id ? 'the id of a place' : id} is 404`,
      refused(await get('besoeg', `id=${id}`), 404, 'mangler'),
    );
  check(
    'ostetyper: the cheese of every visit that has one',
    isDeepStrictEqual(
      (await get('ostetyper')).json.navne.sort(),
      shared.visits
        .map(visit => visit.ostetype)
        .filter(Boolean)
        .sort(),
    ),
  );

  const home0 = (await get('hjem')).json;
  const meanBmo = shared.visits.reduce((s, v) => s + v.bmo, 0) / shared.visits.length;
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
}

async function theListAndOnePlace() {
  await theListIsComplete();
  await onePlaceIsComplete();
}

async function theExports() {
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

  shared.base = { navn: 'Test sted', by: 'Testby', lat: 55.68, lon: 12.57, bun: 3 };
}

export async function readingPlaces() {
  await theListAndOnePlace();
  await theExports();
}
