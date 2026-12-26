import {
  B,
  admin,
  check,
  clock,
  count,
  get,
  importFile,
  leavesNow,
  listPlaces,
  post,
  refused,
  renew,
  setClock,
  shared,
  sql,
} from './common.mjs';

async function hidingAPlace() {
  check(
    'draft: seeded',
    shared.draftSeed.status === 0 && count('kladde') === 1,
    shared.draftSeed.stderr,
  );
  const badDraftVisit = await post('besoeg-gem', {
    sted: shared.T.id,
    besoeg: { ...shared.visitBase, uid: shared.draftId, dato: '1999-01-01' },
  });
  check(
    'draft: a refused visit leaves the draft',
    refused(badDraftVisit, 422, 'ugyldig', 'dato') && count('kladde') === 1,
  );
  const fromDraft = await post('besoeg-gem', {
    sted: shared.T.id,
    besoeg: { ...shared.visitBase, uid: shared.draftId, kaffe: 4 },
  });
  check(
    'draft: a visit saved with the draft id removes the draft',
    fromDraft.status === 200 &&
      fromDraft.json.besoeg.uid === shared.draftId &&
      count('kladde') === 0,
    fromDraft.text,
  );

  const hideRondo = await post('skjul', {
    type: 'sted',
    id: shared.rondo.id,
    rev: 1,
    skjult: true,
  });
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
    refused(
      await post('skjul', { type: 'sted', id: shared.rondo.id, rev: 1, skjult: false }),
      409,
      'rev',
    ),
  );
  const showRondo = await post('skjul', {
    type: 'sted',
    id: shared.rondo.id,
    rev: 2,
    skjult: false,
  });
  check(
    'skjul: shows it again',
    showRondo.json?.rev === 3 && leavesNow().some(l => l.value.slug === 'rondo'),
    showRondo.text,
  );
}

async function hidingAVisit() {
  const rondoVisits = (await get('sted', `id=${shared.rondo.id}`)).json.sted.besog;
  const hideVisit = await post('skjul', {
    type: 'besoeg',
    id: rondoVisits[0].id,
    rev: 1,
    skjult: 1,
  });
  const rondoLeaf = leavesNow().find(l => l.value.slug === 'rondo').value;
  const listedHidden = (await get('sted', `id=${shared.rondo.id}`)).json.sted.besog[0];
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
      await post('skjul', { type: 'kort', id: shared.rondo.id, rev: 3, skjult: 1 }),
      422,
      'ugyldig',
      'type',
    ),
  );
  check(
    'skjul: skjult must be a flag',
    refused(
      await post('skjul', { type: 'sted', id: shared.rondo.id, rev: 3, skjult: 'ja' }),
      422,
      'ugyldig',
      'skjult',
    ),
  );
  check(
    'skjul: rev must be a number',
    refused(
      await post('skjul', { type: 'sted', id: shared.rondo.id, rev: '3', skjult: 1 }),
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
  const stale = await post('slet', { type: 'sted', id: shared.T.id, rev: 2 });
  check(
    'slet: a stale Face ID is 403 trin and nothing moves',
    refused(stale, 403, 'trin') && (await get('sted', `id=${shared.T.id}`)).status === 200,
    stale.text,
  );
  renew();
  const staleRev = await post('slet', { type: 'sted', id: shared.T.id, rev: 1 });
  check('slet: a stale rev is 409', refused(staleRev, 409, 'rev'));
  check(
    'slet: bad type is 422',
    refused(await post('slet', { type: 'x', id: shared.T.id, rev: 2 }), 422, 'ugyldig', 'type'),
  );
  await get('hjem');
  shared.deleted = await post('slet', { type: 'sted', id: shared.T.id, rev: 2 });
}

export async function draftsAndHiding() {
  await hidingAPlace();
  await hidingAVisit();
}

async function theBinAndBack() {
  check(
    'slet: with a fresh Face ID it moves to the bin',
    shared.deleted.status === 200 &&
      /^[0-9a-f]{16}$/.test(shared.deleted.json.aendring) &&
      Object.keys(shared.deleted.json).join() === 'ok,aendring',
    shared.deleted.text,
  );
  check(
    'slet: the place is gone from the list and the page',
    (await get('sted', `id=${shared.T.id}`)).status === 404 &&
      !(await listPlaces()).some(p => p.id === shared.T.id),
  );
  const bin1 = (await get('papirkurv')).json.ting;
  const binT = bin1.find(t => t.id === shared.T.id);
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
  const restored = await post('gendan', { type: 'sted', id: shared.T.id });
  check(
    'gendan: restores the place with its visits',
    restored.status === 200 &&
      (await get('sted', `id=${shared.T.id}`)).json.sted.besog.length === 4 &&
      (await get('papirkurv')).json.ting.length === 0,
    restored.text,
  );
  check(
    'gendan: something not in the bin is 404',
    refused(await post('gendan', { type: 'sted', id: shared.T.id }), 404, 'mangler'),
  );
  const visitNow = (await get('sted', `id=${shared.T.id}`)).json.sted.besog.find(
    v => v.uid === shared.uid1,
  );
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
    !(await get('sted', `id=${shared.T.id}`)).json.sted.besog.some(v => v.id === visitNow.id),
  );
  check(
    'slet: a deleted visit leads nowhere',
    refused(await get('besoeg', `id=${visitNow.id}`), 404, 'mangler'),
  );
  const restoredVisit = await post('gendan', { type: 'besoeg', id: visitNow.id });
  check(
    'gendan: restores a visit',
    restoredVisit.status === 200 &&
      (await get('sted', `id=${shared.T.id}`)).json.sted.besog.some(v => v.id === visitNow.id),
  );

  const undoPlace = await post('sted-gem', {
    sted: {
      id: shared.T.id,
      rev: (await get('sted', `id=${shared.T.id}`)).json.sted.rev,
      navn: 'Fortrydelse',
    },
  });
  const beforeUndo = (await get('sted', `id=${shared.T.id}`)).json.sted;
  const undone = await post('fortryd', { aendring: undoPlace.json.aendring });
  const afterUndo = (await get('sted', `id=${shared.T.id}`)).json.sted;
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

  shared.change1 = await post('sted-gem', {
    sted: { id: shared.T.id, rev: afterUndo.rev, by: 'Første' },
  });
  shared.change2 = await post('sted-gem', {
    sted: { id: shared.T.id, rev: shared.change1.json.sted.rev, by: 'Anden' },
  });
}

async function undoIsRefusedWhenTooLate() {
  check(
    'fortryd: refused when a newer change touched the row',
    refused(await post('fortryd', { aendring: shared.change1.json.aendring }), 409, 'rev') &&
      (await get('sted', `id=${shared.T.id}`)).json.sted.by === 'Anden',
  );
  const otherUndo = await post('fortryd', { aendring: shared.change2.json.aendring }, B);
  check(
    'fortryd: refused for another member and nothing changes',
    refused(otherUndo, 404, 'mangler') &&
      (await get('sted', `id=${shared.T.id}`)).json.sted.by === 'Anden',
    otherUndo.text,
  );
  const afvistLines = sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n;
  check('fortryd: the refusal is a Logbog line', afvistLines === 1, afvistLines);
  const ownUndo = await post('fortryd', { aendring: shared.change2.json.aendring });
  check(
    'fortryd: the newest own change can be undone',
    ownUndo.status === 200 && (await get('sted', `id=${shared.T.id}`)).json.sted.by === 'Første',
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
    sted: {
      id: shared.T.id,
      rev: (await get('sted', `id=${shared.T.id}`)).json.sted.rev,
      by: 'For sent',
    },
  });
  setClock(clock + 31);
  const late = await post('fortryd', { aendring: slow.json.aendring });
  check(
    'fortryd: after 30 seconds it is refused and the change stays',
    refused(late, 409, 'rev') &&
      (await get('sted', `id=${shared.T.id}`)).json.sted.by === 'For sent',
    late.text,
  );

  const hideChange = await post('skjul', {
    type: 'sted',
    id: shared.T.id,
    rev: (await get('sted', `id=${shared.T.id}`)).json.sted.rev,
    skjult: true,
  });
  await post('fortryd', { aendring: hideChange.json.aendring });
  check('fortryd: undoes a hide', (await get('sted', `id=${shared.T.id}`)).json.sted.skjult === 0);
  const delChange = await post('slet', {
    type: 'sted',
    id: shared.rondo.id,
    rev: (await get('sted', `id=${shared.rondo.id}`)).json.sted.rev,
  });
  await post('fortryd', { aendring: delChange.json.aendring });
  check(
    'fortryd: undoes a delete',
    (await get('sted', `id=${shared.rondo.id}`)).status === 200 &&
      (await get('papirkurv')).json.ting.every(t => t.id !== shared.rondo.id),
  );
  shared.fresh = await post('sted-gem', { sted: { ...shared.base, navn: 'Kun et øjeblik' } });
}

async function undoReversesOneChange() {
  const freshUndo = await post('fortryd', { aendring: shared.fresh.json.aendring });
  check(
    'fortryd: undoes a create and frees the slug',
    freshUndo.status === 200 &&
      (await get('sted', `id=${shared.fresh.json.sted.id}`)).status === 404 &&
      (await post('sted-gem', { sted: { ...shared.base, navn: 'Kun et øjeblik' } })).json.sted
        .slug === 'kun-et-ojeblik',
  );
  const withVisit = await post('sted-gem', { sted: { ...shared.base, navn: 'Med besøg' } });
  const withVisitChange = withVisit.json.aendring;
  await post('besoeg-gem', { sted: withVisit.json.sted.id, besoeg: shared.visitBase });
  check(
    'fortryd: a place that got a visit meanwhile cannot be undone',
    refused(await post('fortryd', { aendring: withVisitChange }), 409, 'rev'),
  );
  const lastVisit = await post('besoeg-gem', {
    sted: withVisit.json.sted.id,
    besoeg: { ...shared.visitBase, dato: '2026-10-01' },
  });
  const visitUndo = await post('fortryd', { aendring: lastVisit.json.aendring });
  check(
    'fortryd: undoes a visit create',
    visitUndo.status === 200 &&
      (await get('sted', `id=${withVisit.json.sted.id}`)).json.sted.besog.length === 1,
  );
  const renamedBack = await post('sted-gem', {
    sted: { id: shared.secondRondo.json.sted.id, rev: 2, navn: 'Rondo Igen' },
  });
  await post('fortryd', { aendring: renamedBack.json.aendring });
  check(
    'fortryd: restores an earlier slug',
    (await get('sted', `id=${shared.secondRondo.json.sted.id}`)).json.sted.slug === 'rondo-test',
  );

  shared.binPlace = shared.thirdRondo.json.sted;
  const binVisitPlace = withVisit.json.sted;
  shared.visitInBin = (await get('sted', `id=${binVisitPlace.id}`)).json.sted.besog[0];
  await post('slet', { type: 'sted', id: shared.binPlace.id, rev: 1 });
  await post('slet', { type: 'besoeg', id: shared.visitInBin.id, rev: shared.visitInBin.rev });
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
}

async function undoHasItsLimits() {
  await undoIsRefusedWhenTooLate();
  await undoReversesOneChange();
}

async function oldThingsArePurged() {
  setClock(clock + 2 * 86400);
  renew();
  const purgeTrigger = await post('skjul', {
    type: 'sted',
    id: shared.T.id,
    rev: (await get('sted', `id=${shared.T.id}`)).json.sted.rev,
    skjult: false,
  });
  const purgedPlace = (await get('papirkurv')).json.ting;
  check(
    'purge: the next write request purges what is older than 30 days',
    purgeTrigger.status === 200 &&
      purgedPlace.length === 0 &&
      sql('SELECT COUNT(*) AS n FROM sted WHERE id = ?', [shared.binPlace.id])[0].n === 0 &&
      sql('SELECT COUNT(*) AS n FROM besoeg WHERE id = ?', [shared.visitInBin.id])[0].n === 0,
    purgedPlace,
  );
  const rydLines = sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'ryd'")[0].n;
  check('purge: each purge is a Logbog line', rydLines === 2, rydLines);

  const cliPlace = await post('sted-gem', { sted: { ...shared.base, navn: 'Til CLI' } });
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

  await post('sted-gem', { sted: { ...shared.base, navn: 'Venter' } });
  const homePending = (await get('hjem')).json;
  check(
    'hjem: changes wait for the first publish',
    homePending.venter >= 119 && homePending.udgivet === null,
    homePending.venter,
  );
}

export async function theBinAndUndo() {
  await theBinAndBack();
  await undoHasItsLimits();
  await oldThingsArePurged();
}
