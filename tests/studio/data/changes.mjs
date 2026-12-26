import fs from 'node:fs';
import path from 'node:path';
import { bmoScore, kitScore } from '../../../site/assets/js/places/score-rule.js';
import { steder } from '../../../site/kort/steder.js';
import {
  appFolder,
  check,
  get,
  isoDay,
  leavesNow,
  listPlaces,
  memberA,
  phpRaw,
  post,
  refused,
  shared,
} from './common.mjs';

async function badPlacesAreRefused() {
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
    const sted = { ...shared.base, ...patch };
    for (const key of Object.keys(sted)) if (sted[key] === undefined) delete sted[key];
    const r = await post('sted-gem', { sted });
    const answered = refused(r, 422, 'ugyldig', field);
    if (!check(`place validation: ${label}`, answered, [r.status, r.text])) invalidPlaces++;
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

  shared.goodHours = [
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
}

async function aPlaceIsCreated() {
  const created = await post('sted-gem', {
    sted: {
      ...shared.base,
      lat: 55.68123456789,
      lon: 12.5700004,
      t: shared.goodHours,
      web: 'https://eksempel.dk/',
      menu: 'https://eksempel.dk/menu?a=1',
      lukket: false,
    },
  });
  shared.T = created.json?.sted;
  check(
    'create: place with rounding to 6 decimals and clean fields',
    created.status === 200 &&
      created.json.ok === true &&
      shared.T?.rev === 1 &&
      shared.T.lat === 55.681235 &&
      shared.T.lon === 12.57 &&
      shared.T.slug === 'test-sted' &&
      shared.T.skjult === 0 &&
      shared.T.lukket === 0 &&
      shared.T.udgivet === null &&
      shared.T.besog.length === 0 &&
      /^[0-9a-f]{16}$/.test(shared.T.id) &&
      /^[0-9a-f]{16}$/.test(created.json.aendring) &&
      JSON.stringify(shared.T.t) === JSON.stringify(shared.goodHours),
    created.text,
  );
}

async function theListShowsTheNewPlace() {
  check(
    'steder: a new place shows its own bun in the list',
    (await listPlaces()).find(p => p.id === shared.T.id)?.bun === 3 && shared.T.bun === 3,
  );
  const hoursMin = await post('sted-gem', {
    sted: {
      ...shared.base,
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

  shared.secondRondo = await post('sted-gem', { sted: { ...shared.base, navn: 'Rondo' } });
  shared.thirdRondo = await post('sted-gem', { sted: { ...shared.base, navn: 'Rondo' } });
  check(
    'slug: a second Rondo becomes rondo-2, a third rondo-3',
    shared.secondRondo.json?.sted?.slug === 'rondo-2' &&
      shared.thirdRondo.json?.sted?.slug === 'rondo-3',
    [shared.secondRondo.text, shared.thirdRondo.text],
  );
}

async function aNewPlaceIsStored() {
  await aPlaceIsCreated();
  await theListShowsTheNewPlace();
}

async function oddTextIsKept() {
  const symbols = await post('sted-gem', { sted: { ...shared.base, navn: '###' } });
  check(
    'slug: a name with no letters gets the fallback',
    symbols.json?.sted?.slug === 'sted',
    symbols.text,
  );
  const unvisited = JSON.parse(fs.readFileSync(path.join(appFolder, 'flere.json'), 'utf8'));
  const [, , branchLat, branchLon] = unvisited.find(([slug]) => slug === 'buka-nytorv');
  const nearBranch = { ...shared.base, lat: branchLat + 0.0005, lon: branchLon };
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
    sted: { id: shared.secondRondo.json.sted.id, rev: 1, navn: 'Rondo Test' },
  });
  check(
    'slug: an unpublished place follows its name',
    renamedNew.json?.sted?.slug === 'rondo-test' &&
      renamedNew.json.sted.rev === 2 &&
      renamedNew.json.sted.by === 'Testby',
    renamedNew.text,
  );
  const hart = shared.bySlug.hart;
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
  const legacyPlace = shared.bySlug[legacy.slug];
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
}

async function newPlacesAreStored() {
  await aNewPlaceIsStored();
  await oddTextIsKept();
}

async function badUpdatesAreRefused() {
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
    const r = await post('sted-gem', { sted: { id: shared.T.id, rev: 1, ...patch } });
    const answered = refused(r, 422, 'ugyldig', field);
    if (!check(`place update validation: ${label}`, answered, [r.status, r.text])) updateFailures++;
  }
  const afterBad = (await get('sted', `id=${shared.T.id}`)).json.sted;
  check(
    'place update validation: refused updates change nothing',
    updateFailures === 0 && afterBad.rev === 1 && afterBad.navn === 'Test sted',
  );
  check(
    'update: missing rev is 422',
    refused(
      await post('sted-gem', { sted: { id: shared.T.id, navn: 'Ny' } }),
      422,
      'ugyldig',
      'rev',
    ),
  );
}

async function staleUpdatesAreRefused() {
  check(
    'update: unknown id is 404',
    refused(
      await post('sted-gem', { sted: { id: '0123456789abcdef', rev: 1, navn: 'Ny' } }),
      404,
      'mangler',
    ),
  );

  const staleTry = await post('sted-gem', { sted: { id: shared.T.id, rev: 7, navn: 'Forkert' } });
  const afterStale = (await get('sted', `id=${shared.T.id}`)).json.sted;
  check(
    'rev: a stale update is 409 and changes nothing',
    refused(staleTry, 409, 'rev') && afterStale.rev === 1 && afterStale.navn === 'Test sted',
    staleTry.text,
  );
  const okUpdate = await post('sted-gem', {
    sted: { id: shared.T.id, rev: 1, navn: 'Test sted to', web: null },
  });
  check(
    'rev: a current update bumps the rev and keeps other fields',
    okUpdate.json?.sted?.rev === 2 &&
      okUpdate.json.sted.navn === 'Test sted to' &&
      okUpdate.json.sted.web === null &&
      okUpdate.json.sted.menu === 'https://eksempel.dk/menu?a=1',
    okUpdate.text,
  );

  shared.visitBase = { dato: '2026-11-01', bolle: 4, smor: 4, ost: 4.5, kaffe: 3, sodt: 5 };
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
    const besoeg = { ...shared.visitBase, ...patch };
    for (const key of Object.keys(besoeg)) if (besoeg[key] === undefined) delete besoeg[key];
    const r = await post('besoeg-gem', { sted: shared.T.id, besoeg });
    const answered = refused(r, 422, 'ugyldig', field);
    if (!check(`visit validation: ${label}`, answered, [r.status, r.text])) invalidVisits++;
  }
  check(
    'visit validation: every case refused, nothing stored',
    invalidVisits === 0 && (await get('sted', `id=${shared.T.id}`)).json.sted.besog.length === 0,
  );
  check(
    'visit validation: no besoeg object',
    refused(await post('besoeg-gem', { sted: shared.T.id }), 422, 'ugyldig', 'besoeg'),
  );
  check(
    'visit validation: bad place id',
    refused(
      await post('besoeg-gem', { sted: 'x', besoeg: shared.visitBase }),
      422,
      'ugyldig',
      'sted',
    ),
  );
}

async function updatesAreChecked() {
  await badUpdatesAreRefused();
  await staleUpdatesAreRefused();
}

export async function changingPlaces() {
  await badPlacesAreRefused();
  await newPlacesAreStored();
  await updatesAreChecked();
}

async function visitsAreChecked() {
  check(
    'visit: unknown place is 404',
    refused(
      await post('besoeg-gem', { sted: '0123456789abcdef', besoeg: shared.visitBase }),
      404,
      'mangler',
    ),
  );

  shared.uid1 = 'a'.repeat(32);
  shared.note = Buffer.concat([Buffer.from([1, 1]), Buffer.alloc(40, 9)]).toString('base64url');
  const visitCreated = await post('besoeg-gem', {
    sted: shared.T.id,
    besoeg: {
      ...shared.visitBase,
      uid: shared.uid1,
      ostetype: 'Gouda, 2 år',
      pris: 0,
      prisKit: 2000,
      link: 'https://instagram.com/reel/ABCDEFGHIJK/?igsh=abc',
      note: shared.note,
      bmo: 1,
      kit: 1,
    },
  });
  shared.V = visitCreated.json?.besoeg;
  check(
    'visit: created with the server score, normalised link and the note kept',
    visitCreated.status === 200 &&
      shared.V?.bmo === bmoScore(shared.visitBase) &&
      shared.V.kit === kitScore(shared.visitBase) &&
      shared.V.uid === shared.uid1 &&
      shared.V.rev === 1 &&
      shared.V.link === 'https://www.instagram.com/reel/ABCDEFGHIJK/' &&
      shared.V.note === shared.note &&
      shared.V.pris === 0 &&
      shared.V.prisKit === 2000 &&
      shared.V.ostetype === 'Gouda, 2 år' &&
      shared.V.skjult === 0,
    visitCreated.text,
  );
  const tomorrow = await post('besoeg-gem', {
    sted: shared.T.id,
    besoeg: {
      ...shared.visitBase,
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
    tomorrow.status === 200 && tomorrow.json.besoeg.bmo === bmoScore({ bolle: 0, smor: 7, ost: 0 }),
    tomorrow.text,
  );
  const oldest = await post('besoeg-gem', {
    sted: shared.T.id,
    besoeg: { ...shared.visitBase, dato: '2015-01-01' },
  });
  check(
    'visit: 1 Jan 2015 is accepted and a uid is made when none is sent',
    oldest.status === 200 && /^[0-9a-f]{32}$/.test(oldest.json.besoeg.uid),
    oldest.text,
  );
  check(
    'visit: a used uid is 409 optaget',
    refused(
      await post('besoeg-gem', {
        sted: shared.T.id,
        besoeg: { ...shared.visitBase, uid: shared.uid1 },
      }),
      409,
      'optaget',
    ),
  );
}

async function visitsBelongToOnePlace() {
  const visitStale = await post('besoeg-gem', {
    sted: shared.T.id,
    besoeg: { id: shared.V.id, rev: 5, ost: 6 },
  });
  check(
    'rev: a stale visit update is 409 and changes nothing',
    refused(visitStale, 409, 'rev') &&
      (await get('sted', `id=${shared.T.id}`)).json.sted.besog.find(v => v.id === shared.V.id)
        .ost === 4.5,
  );
  const visitUpdated = await post('besoeg-gem', {
    sted: shared.T.id,
    besoeg: { id: shared.V.id, rev: 1, ost: 6, pris: null, ostetype: null },
  });
  check(
    'visit: a partial update recomputes the score and keeps the rest',
    visitUpdated.json?.besoeg?.rev === 2 &&
      visitUpdated.json.besoeg.bmo === bmoScore({ ...shared.visitBase, ost: 6 }) &&
      visitUpdated.json.besoeg.kit === kitScore({ ...shared.visitBase, ost: 6 }) &&
      visitUpdated.json.besoeg.pris === null &&
      visitUpdated.json.besoeg.note === shared.note &&
      visitUpdated.json.besoeg.link === shared.V.link,
    visitUpdated.text,
  );
  check(
    'visit: a uid cannot change',
    refused(
      await post('besoeg-gem', {
        sted: shared.T.id,
        besoeg: { id: shared.V.id, rev: 2, uid: 'c'.repeat(32) },
      }),
      422,
      'ugyldig',
      'uid',
    ),
  );
  check(
    'visit: another place cannot take the visit',
    refused(
      await post('besoeg-gem', {
        sted: shared.rondo.id,
        besoeg: { id: shared.V.id, rev: 2, ost: 5 },
      }),
      404,
      'mangler',
    ),
  );
  const visitsOfT = (await get('sted', `id=${shared.T.id}`)).json.sted.besog;
  check(
    'visit: newest first',
    visitsOfT.map(v => v.dato).join() === [isoDay(1), '2026-11-01', '2015-01-01'].join(),
    visitsOfT.map(v => v.dato),
  );

  shared.draftId = 'd'.repeat(32);
  shared.draftSeed = phpRaw(
    'tx(function () use ($argv) { db_run("INSERT INTO kladde (id, medlem, boks, rev, aendret) VALUES (?, ?, ?, 1, ?)", [$argv[1], $argv[2], seal("kladde", "boks", $argv[1], "boks"), now()]); });',
    [shared.draftId, memberA.medlem],
  );
}

export async function changingVisits() {
  await visitsAreChecked();
  await visitsBelongToOnePlace();
}
