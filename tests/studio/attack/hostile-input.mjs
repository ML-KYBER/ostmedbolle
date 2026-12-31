import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { clearLimits } from '../../support/studio/server.mjs';
import {
  A,
  admin,
  B,
  baseEnv,
  box,
  brief,
  check,
  data,
  ed,
  finishPublish,
  get,
  invite,
  memberA,
  memberB,
  mint,
  phpRun,
  post,
  refused,
  request,
  secrets,
  shared,
  sql,
  stale,
} from './common.mjs';

async function extraFieldsAreIgnored() {
  check('extra: udgivet ignored', !shared.s.udgivet, shared.s.udgivet);
  check('extra: rev ignored', shared.s.rev === 1, shared.s.rev);
  check('extra: slug ignored', shared.s.slug !== 'kapret', shared.s.slug);
  const bin = await get('papirkurv');
  check(
    'extra: slettet ignored',
    !(bin.json?.ting ?? []).some(t => t.id === shared.placeId),
    bin.text.slice(0, 200),
  );
  const changeRows = sql('SELECT medlem FROM aendring WHERE raekke = ?', [shared.placeId]);
  check(
    'extra: medlem ignored',
    Array.isArray(changeRows) &&
      changeRows.length > 0 &&
      changeRows.every(r => r.medlem === memberA.medlem),
    changeRows,
  );

  shared.visitBase = { dato: '2026-11-01', bolle: 4, smor: 4, ost: 4.5, kaffe: 3, sodt: 5 };
  const visitExtra = await post('besoeg-gem', {
    sted: shared.placeId,
    besoeg: {
      ...shared.visitBase,
      uid: crypto.randomBytes(16).toString('hex'),
      skjult: 1,
      slettet: 1,
      medlem: memberB.medlem,
      bmo: 6,
      kit: 6,
      rev: 7,
    },
  });
  check(
    'extra: besoeg-gem with skjult, slettet, bmo, rev creates a plain visit',
    visitExtra.status === 200 && visitExtra.json?.ok === true,
    brief(visitExtra),
  );
  const v = visitExtra.json?.besoeg ?? {};
  check(
    'extra: visit skjult, rev and score are the server own',
    !v.skjult && v.rev === 1 && v.bmo !== 6,
    v,
  );

  shared.guessed = crypto.randomBytes(8).toString('hex');
  shared.guessedDraft = crypto.randomBytes(16).toString('hex');
  shared.missing = await get('sted', `id=${shared.guessed}`);
  check(
    'guess: sted with a guessed id is 404 mangler',
    refused(shared.missing, 404, 'mangler'),
    brief(shared.missing),
  );
  for (const [h, body] of [
    ['skjul', { type: 'sted', id: shared.guessed, rev: 1, skjult: true }],
    ['slet', { type: 'sted', id: shared.guessed, rev: 1 }],
    ['gendan', { type: 'sted', id: shared.guessed }],
    [
      'besoeg-gem',
      {
        sted: shared.guessed,
        besoeg: { ...shared.visitBase, uid: crypto.randomBytes(16).toString('hex') },
      },
    ],
    ['sted-gem', { sted: { ...shared.base, id: shared.guessed, rev: 1 } }],
  ]) {
    const r = await post(h, body);
    check(`guess: ${h} with a guessed id is 404 mangler`, refused(r, 404, 'mangler'), brief(r));
  }
}

async function draftsIgnoreExtraFields() {
  const draftsBefore = sql('SELECT COUNT(*) AS n FROM kladde')[0].n;
  const draftGuess = await post('kladde-slet', { id: shared.guessedDraft });
  check(
    'guess: kladde-slet with a guessed id answers ok and deletes nothing',
    draftGuess.status === 200 && sql('SELECT COUNT(*) AS n FROM kladde')[0].n === draftsBefore,
    brief(draftGuess),
  );
  const otherMember = await post('skjul', {
    type: 'besoeg',
    id: shared.guessed,
    rev: 1,
    skjult: true,
  });
  check(
    'guess: skjul besoeg with a guessed id answers like the sted one',
    otherMember.text === shared.missing.text,
    [otherMember.text, shared.missing.text],
  );

  const dupe = await request('h=sted-gem', {
    method: 'POST',
    rawBody: `{"sted":{"id":"${shared.placeId}","rev":1,"navn":"Foerste","by":"Testby","lat":55.68,"lon":12.57,"bun":3,"navn":"Anden"}}`,
    cookie: A,
  });
  shared.dupeRead = await get('sted', `id=${shared.placeId}`);
  check(
    'dupe: duplicate keys are refused or the last one wins everywhere',
    dupe.status === 400 ||
      (dupe.json?.sted?.navn === 'Anden' && shared.dupeRead.json?.sted?.navn === 'Anden'),
    [brief(dupe), shared.dupeRead.json?.sted?.navn],
  );
}

async function theLastKeyWins() {
  const revNow = shared.dupeRead.json?.sted?.rev;
  const dupeRev = await request('h=skjul', {
    method: 'POST',
    rawBody: `{"type":"sted","id":"${shared.placeId}","rev":${revNow},"skjult":false,"skjult":true,"rev":${revNow}}`,
    cookie: A,
  });
  check(
    'dupe: duplicate skjult keys act on the last value only',
    dupeRev.status === 400 ||
      (dupeRev.status === 200 &&
        Boolean((await get('sted', `id=${shared.placeId}`)).json?.sted?.skjult)),
    brief(dupeRev),
  );
  const unhide = await get('sted', `id=${shared.placeId}`);
  if (unhide.json?.sted?.skjult)
    await post('skjul', {
      type: 'sted',
      id: shared.placeId,
      rev: unhide.json.sted.rev,
      skjult: false,
    });

  shared.current = (await get('sted', `id=${shared.placeId}`)).json?.sted;
  for (const [label, body] of [
    [
      'rev as text',
      { sted: { ...shared.base, id: shared.placeId, rev: String(shared.current.rev) } },
    ],
    ['lat as text', { sted: { ...shared.base, lat: '55.68' } }],
    ['bun as text', { sted: { ...shared.base, bun: '3' } }],
    ['lukket as text', { sted: { ...shared.base, lukket: '1' } }],
  ]) {
    const r = await post('sted-gem', body);
    check(
      `string-number: sted-gem ${label} is 422`,
      r.status === 422 && r.json?.fejl === 'ugyldig',
      brief(r),
    );
    if (r.status === 200 && r.json?.sted?.id && r.json.sted.id !== shared.placeId)
      await post('slet', { type: 'sted', id: r.json.sted.id, rev: r.json.sted.rev });
  }
}

async function doubledKeysAreRefused() {
  await draftsIgnoreExtraFields();
  await theLastKeyWins();
}

async function wrongTypesAreRefused() {
  const visitString = await post('besoeg-gem', {
    sted: shared.placeId,
    besoeg: { ...shared.visitBase, uid: crypto.randomBytes(16).toString('hex'), ost: '4.5' },
  });
  check(
    'string-number: besoeg-gem ost as text is 422',
    visitString.status === 422,
    brief(visitString),
  );
  const skjulString = await post('skjul', {
    type: 'sted',
    id: shared.placeId,
    rev: shared.current.rev,
    skjult: 'true',
  });
  check(
    'string-number: skjul with skjult as text is 422',
    skjulString.status === 422,
    brief(skjulString),
  );
  const slutString = await finishPublish({ nr: '1', rod: '0'.repeat(64), ed: 'x', ml: 'x' });
  check(
    'string-number: udgiv-slut with nr as text is 422',
    slutString.status === 422,
    brief(slutString),
  );
}

async function doubledAndWrongTypesAreRefused() {
  await doubledKeysAreRefused();
  await wrongTypesAreRefused();
}

export async function extraAndDoubledFields() {
  await extraFieldsAreIgnored();
  await doubledAndWrongTypesAreRefused();
}

async function sqlIsOnlyText() {
  const nasty = [
    `O'Brien "x"; DROP TABLE sted;--`,
    `' OR '1'='1`,
    `Robert'); DELETE FROM besoeg; --`,
    `%_ 50% \\ \\' x`,
  ];
  const nastyIds = [];
  for (const text of nasty) {
    const r = await post('sted-gem', {
      sted: { ...shared.base, navn: text, by: text.slice(0, 40) },
    });
    const id = r.json?.sted?.id;
    nastyIds.push(id);
    const back = (await get('sted', `id=${id}`)).json?.sted;
    check(
      `sql: navn and by ${JSON.stringify(text)} round-trip unchanged`,
      r.status === 200 && back?.navn === text && back?.by === text.slice(0, 40),
      [brief(r), back?.navn],
    );
    const cheese = text.slice(0, 30).trim();
    const visit = await post('besoeg-gem', {
      sted: id,
      besoeg: {
        ...shared.visitBase,
        uid: crypto.randomBytes(16).toString('hex'),
        ostetype: cheese,
      },
    });
    check(
      `sql: ostetype ${JSON.stringify(cheese)} round-trips`,
      visit.status === 200 && visit.json?.besoeg?.ostetype === cheese,
      brief(visit),
    );
  }
  const webText = 'https://eksempel.dk/a;b=1&c=(x)--%27%22?q=1;DROP';
  const webSave = await post('sted-gem', {
    sted: { ...shared.base, navn: 'Web sted', web: webText, menu: webText },
  });
  check(
    'sql: web and menu with quotes round-trip',
    webSave.json?.sted?.web === webText && webSave.json?.sted?.menu === webText,
    brief(webSave),
  );
  const listed = (await get('steder')).json?.steder ?? [];
  check(
    'sql: every nasty name shows in steder',
    nasty.every(t => listed.some(p => p.navn === t)),
    listed.length,
  );
  const exported = (await get('eksport', 'format=json')).json?.indhold ?? '';
  check(
    'sql: every nasty name is in the export',
    nasty.every(t => exported.includes(JSON.stringify(t).slice(1, -1))),
  );
  check(
    'sql: tables intact',
    sql(
      "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('sted','besoeg','medlem','logbog')",
    )[0].n === 4,
  );
  shared.markup = '<img src=x onerror=alert(1)><b>fed</b>';
  shared.markupSave = await post('sted-gem', { sted: { ...shared.base, navn: shared.markup } });
}

async function markupIsOnlyText() {
  check(
    'markup: a name with markup is stored as text',
    shared.markupSave.status === 200 &&
      (await get('sted', `id=${shared.markupSave.json?.sted?.id}`)).json?.sted?.navn ===
        shared.markup,
    brief(shared.markupSave),
  );
  const usedCode = invite('Test C');
  const expiredCode = invite('Test D');
  shared.freshCode = invite('Test E');
  for (const c of [usedCode, expiredCode, shared.freshCode]) secrets.add(c);
  phpRun(
    "db_run('UPDATE invitation SET brugt = ? WHERE kode_h = ?', [now(), lookup('kode', $argv[1])]); echo '1';",
    [usedCode],
  );
  phpRun(
    "db_run('UPDATE invitation SET udloeber = ? WHERE kode_h = ?', [now() - 1, lookup('kode', $argv[1])]); echo '1';",
    [expiredCode],
  );
  clearLimits(baseEnv);
  const fresh = await post('invit-se', { kode: shared.freshCode }, null);
  check(
    'invite: a live code shows the name',
    fresh.status === 200 && fresh.json?.navn === 'Test E',
    brief(fresh),
  );
  shared.kinds = {
    unknown: () => crypto.randomBytes(32).toString('base64url').slice(0, 43),
    used: () => usedCode,
    expired: () => expiredCode,
  };
  shared.times = { unknown: [], used: [], expired: [] };
  shared.bodies = new Set();
}

export async function injectedText() {
  await sqlIsOnlyText();
  await markupIsOnlyText();
}

export async function strangeParameters() {
  for (const query of ['id[]=x', 'id=%ff%fe', `id=${'a'.repeat(5000)}`, "id='%20OR%20'1'='1"]) {
    const r = await get('sted', query);
    check(
      `params: sted ${query.slice(0, 20)} is answered cleanly`,
      [400, 404, 422].includes(r.status),
      brief(r),
    );
  }

  const draftId = crypto.randomBytes(16).toString('hex');
  const mine = await post('sted-gem', { sted: { ...shared.base, navn: 'Fortryd mig' } });
  const theirUndo = await post('fortryd', { aendring: mine.json?.aendring }, B);
  check(
    "undo: another member cannot undo A's change",
    theirUndo.status >= 400 && theirUndo.status < 500,
    brief(theirUndo),
  );
  check(
    'undo: the place is still there',
    (await get('sted', `id=${mine.json?.sted?.id}`)).status === 200,
  );
  const fakeUndo = await post('fortryd', { aendring: crypto.randomBytes(8).toString('hex') });
  check(
    'undo: a guessed change id is refused',
    fakeUndo.status >= 400 && fakeUndo.status < 500,
    brief(fakeUndo),
  );
  for (const [label, rawBody] of [
    ['lat 1e400', `{"sted":{"navn":"Stor","by":"Testby","lat":1e400,"lon":12.5,"bun":3}}`],
    [
      'bun 2^63',
      `{"sted":{"navn":"Stor","by":"Testby","lat":55.6,"lon":12.5,"bun":9223372036854775808}}`,
    ],
    [
      'rev -1',
      `{"sted":{"id":"${mine.json?.sted?.id}","rev":-1,"navn":"Stor","by":"Testby","lat":55.6,"lon":12.5,"bun":3}}`,
    ],
    [
      'rev 2^53+1',
      `{"sted":{"id":"${mine.json?.sted?.id}","rev":9007199254740993,"navn":"Stor","by":"Testby","lat":55.6,"lon":12.5,"bun":3}}`,
    ],
  ]) {
    const r = await request('h=sted-gem', { method: 'POST', rawBody, cookie: A });
    check(
      `numbers: sted-gem ${label} is refused cleanly`,
      [400, 409, 422].includes(r.status),
      brief(r),
    );
  }
  const many = await get('logbog', 'antal=100000');
  check(
    'params: logbog never gives more than 100 lines',
    many.status !== 200 || (many.json?.linjer ?? []).length <= 100,
    (many.json?.linjer ?? []).length,
  );

  const signedDraft = (rev, key = ed.privateKey) => {
    const boks = box();
    const message = Buffer.from(`bmo-studio/v1/kladde|1|${draftId}|${rev}|${boks}`);
    return { id: draftId, rev, boks, sig: crypto.sign(null, message, key).toString('base64url') };
  };
  const otherDraft = await post('kladde-gem', signedDraft(0), B);
  if (otherDraft.status === 200) {
    const { rev } = otherDraft.json;
    const stranger = crypto.generateKeyPairSync('ed25519').privateKey;
    for (const [label, body] of [
      ['no signature', { ...signedDraft(rev), sig: undefined }],
      ["a stranger's signature", signedDraft(rev, stranger)],
      ['the signature of another box', { ...signedDraft(rev), boks: box() }],
    ]) {
      const r = await post('kladde-gem', body, B);
      check(
        `draft: a stolen session with ${label} can't write over a draft`,
        refused(r, 422, 'ugyldig', 'sig'),
        brief(r),
      );
    }
    const overwrite = await post('kladde-gem', signedDraft(rev), stale);
    check(
      "draft: saving over another member's draft with a stale Face ID is 403 trin",
      refused(overwrite, 403, 'trin'),
      brief(overwrite),
    );
  } else {
    check('draft: a draft can be made to attack', false, brief(otherDraft));
  }

  const rotateEnv = { ...baseEnv, STUDIO_TEST_STOP: 'locked' };
  delete rotateEnv.STUDIO_MODE;
  const keyBefore = phpRun('echo json_encode(key_version());');
  const rotation = admin(['noegler', 'roter'], rotateEnv);
  const keyAfter = phpRun('echo json_encode(key_version());');
  check(
    'hook: STUDIO_TEST_STOP does nothing without STUDIO_MODE=test',
    rotation.status === 0 && keyAfter === keyBefore + 1,
    [rotation.status, keyBefore, keyAfter, rotation.stderr.slice(0, 200)],
  );
  const loginAfter = await post('ind-start', {}, null);
  check(
    'hook: login still starts after that rotation',
    loginAfter.status === 200 && Boolean(loginAfter.json?.valg),
    brief(loginAfter),
  );

  const idle = mint('Test B').cookie;
  secrets.add(idle);
  fs.writeFileSync(path.join(data, 'test-offset'), '1801', { mode: 0o600 });
  const idleRead = await get('hjem', '', idle);
  fs.writeFileSync(path.join(data, 'test-offset'), '43201', { mode: 0o600 });
  shared.oldRead = await get('hjem', '', A);
  fs.rmSync(path.join(data, 'test-offset'), { force: true });
  check('session: idle for 30 minutes is 401', refused(idleRead, 401, 'ind'), brief(idleRead));
}
