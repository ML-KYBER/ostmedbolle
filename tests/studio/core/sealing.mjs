import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../support/paths.mjs';
import { emptyFolder } from '../../support/server.mjs';
import { setTimeout as pause } from 'node:timers/promises';
import { admin, check, driver, driverLater, php, shared, site } from './common.mjs';

export async function sealingAndLookups() {
  check(
    'sealing: opens',
    shared.broken.aaben === 'Testbageriet' && shared.broken.null === true,
    shared.broken,
  );
  check(
    'sealing: every changed byte throws',
    shared.broken.overlevede === 0 && shared.broken.laengde > 42,
    shared.broken,
  );
  check(
    'sealing: moved to another row, column or table throws',
    shared.broken.raekke && shared.broken.kolonne && shared.broken.tabel,
    shared.broken,
  );
  check(
    'sealing: wrong key version and short values throw',
    shared.broken.version && shared.broken.kort,
    shared.broken,
  );
  const lookupA = driver(shared.work, 'opslag');
  const lookupB = driver(shared.work, 'opslag');
  check(
    'lookup: stable',
    /^[0-9a-f]{64}$/.test(lookupA.kode) &&
      lookupA.kode === lookupB.kode &&
      lookupA.kid === lookupB.kid,
    [lookupA, lookupB],
  );
  check(
    'lookup: differs per purpose',
    lookupA.kode !== lookupA.kid && lookupA.ukendt_afvist === true,
  );
  const b64 = driver(shared.work, 'b64u');
  check('b64u: strict', b64.rundtur === true && b64.afvist?.every(Boolean), b64);

  shared.log = driver(shared.work, 'logbog');
  check(
    'logbog: 50 lines verify',
    shared.log.hel?.hel === true && shared.log.hel.antal === 50 && shared.log.hel.brud === null,
    shared.log.hel ?? shared.log,
  );
  check(
    'logbog: append needs tx and a known kind',
    shared.log.uden_tx_afvist === true && shared.log.ukendt_afvist === true,
  );
  check(
    'logbog: head and lines',
    shared.log.hoved === true &&
      JSON.stringify(shared.log.seneste) === '[[50,50],[49,49],[48,48]]' &&
      shared.log.foer === 45,
    shared.log,
  );
}

async function everyChangedLineIsFound() {
  for (const [name, line] of [
    ['tekst', 25],
    ['felt', 30],
    ['art', 31],
    ['medlem', 32],
    ['fjernet', 20],
    ['byttet', 10],
    ['sidste', 50],
  ])
    check(
      `logbog: ${name} breaks at ${line}`,
      shared.log[name]?.hel === false && shared.log[name].brud === line,
      shared.log[name],
    );
  check('logbog: whole again after restore', shared.log.efter?.hel === true, shared.log.efter);
  const emptied = driver(emptyFolder('studio-core-empty-'), 'logbog-tom');
  check(
    'logbog: a new database is whole with no lines',
    emptied.ny?.hel === true && emptied.ny.antal === 0 && emptied.fem?.hel === true,
    emptied,
  );
  check(
    'logbog: emptied lines and anchor read as broken',
    emptied.tom?.hel === false && emptied.tom.antal === 0,
    emptied.tom,
  );
  shared.anchored = emptyFolder('studio-core-anchor-');
  const anchorRows = driver(shared.anchored, 'sql', {
    sql: "SELECT COUNT(*) AS n FROM meta WHERE k = 'logbog'",
  });
  const newCheck = admin(shared.anchored, ['logbog', 'tjek']);
  check(
    'logbog: a new database gets its anchor when it is made',
    anchorRows.raekker?.[0]?.n === 1 &&
      newCheck.status === 0 &&
      /hel: 0 linjer/.test(newCheck.stdout),
    [anchorRows, newCheck.stdout],
  );
  driver(shared.anchored, 'sql', { sql: "DELETE FROM meta WHERE k = 'logbog'" });
  const noAnchor = admin(shared.anchored, ['logbog', 'tjek']);
  check(
    'cli: logbog tjek calls a missing anchor broken',
    noAnchor.status === 1 && /mangler sit anker/.test(noAnchor.stdout),
    noAnchor.stdout,
  );
  const anchorMade = admin(shared.anchored, ['logbog', 'anker']);
  const anchorAgain = admin(shared.anchored, ['logbog', 'anker']);
  check(
    'cli: logbog anker anchors an empty database once',
    anchorMade.status === 0 &&
      /fået sit anker/.test(anchorMade.stdout) &&
      admin(shared.anchored, ['logbog', 'tjek']).status === 0 &&
      anchorAgain.status === 0 &&
      /allerede/.test(anchorAgain.stdout),
    anchorMade.stdout + anchorMade.stderr + anchorAgain.stdout,
  );
  php(path.join(ROOT, 'tests/support/studio/session.php'), [], {
    STUDIO_MODE: 'test',
    STUDIO_DATA: shared.anchored,
    STUDIO_APP: path.join(site, 'app'),
  });
}

async function anchorsAndCeilings() {
  driver(shared.anchored, 'sql', { sql: "DELETE FROM meta WHERE k = 'logbog'" });
  const anchorRefused = admin(shared.anchored, ['logbog', 'anker']);
  check(
    'cli: logbog anker refuses once a member exists',
    anchorRefused.status === 1 && admin(shared.anchored, ['logbog', 'tjek']).status === 1,
    anchorRefused.stdout,
  );
  const ceiling = emptyFolder('studio-core-ceiling-');
  const flood = driver(ceiling, 'afvist-loft', { antal: 70 });
  check(
    'logbog: past 60 refusals an hour one line marks the ceiling and the rest write nothing',
    flood.linjer === 61 &&
      flood.tomme === 9 &&
      flood.sidste?.grund === 'loft' &&
      flood.hel === true,
    flood,
  );
  fs.writeFileSync(path.join(ceiling, 'test-offset'), '3600', { mode: 0o600 });
  const nextHour = driver(ceiling, 'afvist-loft', { antal: 5 });
  check(
    'logbog: the next hour writes refusals again',
    nextHour.linjer === 66 && nextHour.tomme === 0 && nextHour.sidste?.grund === 'test',
    nextHour,
  );
  const memberCeiling = driver(emptyFolder('studio-core-afvist-'), 'afvist-medlem');
  check(
    'logbog: a full ceiling of anonymous refusals still lets a member refusal write its line',
    memberCeiling.anonymeTomme === 1 && memberCeiling.foerste === true,
    memberCeiling,
  );
  check(
    'logbog: a member has a ceiling of its own, marked with the member',
    memberCeiling.egneTomme === 1 &&
      memberCeiling.loft === 'loft' &&
      memberCeiling.loftMedlem === true &&
      memberCeiling.hel === true,
    memberCeiling,
  );
  const tjek = admin(shared.work, ['logbog', 'tjek']);
  check(
    'cli: logbog tjek',
    tjek.status === 0 && /hel: 50 linjer/.test(tjek.stdout),
    tjek.stdout + tjek.stderr,
  );
  check(
    'cli: logbog vis',
    /Testbageriet 50/.test(admin(shared.work, ['logbog', 'vis', '3']).stdout),
  );

  shared.turn = emptyFolder('studio-core-rotation-');
  shared.before = driver(shared.turn, 'rotation-forbered');
  shared.rotated = admin(shared.turn, ['noegler', 'roter']);
  check(
    'rotation: runs',
    shared.rotated.status === 0 && /nøgle 2/.test(shared.rotated.stdout),
    shared.rotated.stdout + shared.rotated.stderr,
  );
  shared.after = driver(shared.turn, 'rotation-tjek');
  shared.gone = Object.keys(shared.before.vaerdier ?? {}).filter(
    key => !(key in (shared.after.vaerdier ?? {})),
  );
}

async function rotationClearsSessions() {
  check(
    'rotation: only the unused invite is gone',
    shared.gone.length === 1 && shared.gone[0].startsWith('invitation.navn.'),
    shared.gone,
  );
  const keys = Object.keys(shared.before.vaerdier ?? {}).filter(
    key => key !== 'meta.v.logbog' && !shared.gone.includes(key),
  );
  check(
    'rotation: every value opens unchanged',
    keys.length === 40 &&
      keys.every(
        key =>
          JSON.stringify(shared.after.vaerdier?.[key]?.v) ===
          JSON.stringify(shared.before.vaerdier[key].v),
      ),
    keys.filter(
      key =>
        JSON.stringify(shared.after.vaerdier?.[key]?.v) !==
        JSON.stringify(shared.before.vaerdier[key].v),
    ),
  );
  check(
    'rotation: every value sealed under key 2',
    Object.values(shared.after.vaerdier ?? {}).every(value => value.nv === 2) &&
      shared.after.version === 2,
  );
  check('rotation: lookups recomputed', shared.after.opslag === true);
  check(
    'rotation: chain verifies with a noegle line',
    shared.after.logbog?.hel === true &&
      shared.after.logbog.antal === 6 &&
      shared.after.sidste?.art === 'noegle',
    shared.after,
  );
  check(
    'rotation: sessions, challenges, unused invites gone',
    shared.after.session === 0 &&
      shared.after.udfordring === 0 &&
      shared.after.invitation_ny === 0 &&
      shared.after.invitation_brugt === 1 &&
      shared.after.forsoeg === 0,
    shared.after,
  );
}

export async function theLogbookIsAChain() {
  await everyChangedLineIsFound();
  await anchorsAndCeilings();
  await rotationClearsSessions();
}

function retiredKeysAreDeleted() {
  const retired = path.join(shared.turn, 'noegler/udgaaet');
  const first = path.join(retired, 'master-1.key');
  const second = `${first}.0a1b2c3d`;
  fs.copyFileSync(first, second);
  const remove = (...args) => admin(shared.turn, ['noegler', 'slet', ...args]);
  const kept = () => fs.existsSync(first) && fs.existsSync(second);
  const refused = (run, text) => run.status === 1 && text.test(run.stdout) && kept();

  const bare = remove();
  check('delete key: no number is usage and 2', bare.status === 2 && /Brug:/.test(bare.stdout), [
    bare.status,
    bare.stdout,
  ]);

  const stray = path.join(retired, 'master-2.key');
  fs.copyFileSync(path.join(shared.turn, 'noegler/master-2.key'), stray);
  const current = remove('2');
  check(
    'delete key: the key in use is refused',
    refused(current, /er i brug/) && fs.existsSync(stray),
    current.stdout + current.stderr,
  );
  fs.unlinkSync(stray);

  const missing = remove('7');
  check(
    'delete key: a version that is not retired is refused',
    refused(missing, /ingen udgået nøgle 7/),
    missing.stdout + missing.stderr,
  );

  driver(shared.turn, 'sql', {
    sql: "INSERT INTO meta (k, v) VALUES ('proeve', X'01010000')",
  });
  const named = remove('1');
  check(
    'delete key: a version that a sealed value still names is refused',
    refused(named, /forseglet med den i databasen: 1\./),
    named.stdout + named.stderr,
  );
  driver(shared.turn, 'sql', { sql: "DELETE FROM meta WHERE k = 'proeve'" });

  const link = path.join(shared.turn, 'spor');
  fs.linkSync(first, link);
  const old = fs.readFileSync(first);
  const done = remove('1');
  check(
    'delete key: every file of the version is gone',
    done.status === 0 && fs.readdirSync(retired).length === 0,
    [done.stdout + done.stderr, fs.readdirSync(retired)],
  );
  const left = fs.readFileSync(link);
  check(
    'delete key: the bytes are written over',
    left.length === old.length && !left.equals(old),
    left.length,
  );
  const listed = admin(shared.turn, ['noegler', 'vis']).stdout;
  check('delete key: noegler vis no longer lists it', !/Nøgle 1 /.test(listed), listed);
  const line = admin(shared.turn, ['logbog', 'vis', '1']).stdout;
  const whole = admin(shared.turn, ['logbog', 'tjek']);
  check(
    'delete key: the logbook has the line and the chain is whole',
    /noegle .*"udgaaet":1/.test(line) && whole.status === 0,
    line + whole.stdout,
  );
}

export async function keysRotate() {
  check(
    'rotation: the old key file moves to noegler/udgaaet/ and is kept',
    fs.existsSync(path.join(shared.turn, 'noegler/udgaaet/master-1.key')) &&
      fs.existsSync(path.join(shared.turn, 'noegler/master-2.key')) &&
      fs.readdirSync(path.join(shared.turn, 'noegler')).sort().join(',') ===
        'master-2.key,udgaaet' &&
      (fs.statSync(path.join(shared.turn, 'noegler/udgaaet')).mode & 0o777) === 0o700 &&
      /noegler\/udgaaet\/: master-1\.key/.test(shared.rotated.stdout),
    fs.readdirSync(path.join(shared.turn, 'noegler')),
  );
  const retiredFile = ['noegler/udgaaet/master-1.key', 'noegler/master-1.key']
    .map(name => path.join(shared.turn, name))
    .find(file => fs.existsSync(file));
  const forged = driver(shared.turn, 'gammel-segl', {
    noegle: retiredFile ? fs.readFileSync(retiredFile, 'utf8') : '00'.repeat(32),
    nv: 1,
  });
  check(
    'rotation: a value sealed with the retired key is refused',
    forged.afvist === true && forged.nu === true && forged.version === 2,
    forged,
  );
  const shown = admin(shared.turn, ['noegler', 'vis']).stdout;
  check(
    'cli: noegler vis',
    /Nøgle 2 {2}master-2\.key {2}lavet [^\n]*i brug/.test(shown) &&
      /Nøgle 1 {2}master-1\.key {2}lavet [^\n]*udgået/.test(shown),
    shown,
  );

  retiredKeysAreDeleted();

  const held = emptyFolder('studio-core-held-');
  const flags = emptyFolder('studio-core-flags-');
  driver(held, 'rotation-forbered');
  const holding = driverLater(held, 'halten', {
    klar: path.join(flags, 'klar'),
    gaa: path.join(flags, 'gaa'),
  });
  for (let i = 0; i < 200 && !fs.existsSync(path.join(flags, 'klar')); i++) await pause(50);
  const heldTurn = admin(held, ['noegler', 'roter']);
  fs.writeFileSync(path.join(flags, 'gaa'), '1');
  const heldWrite = await holding;
  check(
    'rotation: a request that loaded its keys before seals and chains under the new key',
    heldTurn.status === 0 &&
      heldWrite.linje === 2 &&
      heldWrite.sted === 2 &&
      heldWrite.aaben === 'Holdt',
    [heldTurn.stdout + heldTurn.stderr, heldWrite],
  );
  const heldCheck = admin(held, ['logbog', 'tjek']);
  check(
    'rotation: logbog tjek is whole after a request held across it',
    heldCheck.status === 0,
    heldCheck.stdout,
  );
  const heldNext = admin(held, ['noegler', 'roter']);
  check(
    'rotation: the next rotation runs',
    heldNext.status === 0 &&
      /nøgle 3/.test(heldNext.stdout) &&
      fs.existsSync(path.join(held, 'noegler/udgaaet')) &&
      fs.readdirSync(path.join(held, 'noegler/udgaaet')).sort().join(',') ===
        'master-1.key,master-2.key',
    heldNext.stdout + heldNext.stderr,
  );

  shared.pq = (request, env) => driver(shared.work, 'pq', { foresp: request }, env);
  const self = shared.pq({ op: 'selvtest' }).svar;
  check(
    'pq: selvtest',
    self?.ok === true && self.mlkem === true && self.mldsa === true && /^v24/.test(self.node),
    self,
  );
  const dsa = crypto.generateKeyPairSync('ml-dsa-87');
  shared.message = Buffer.from('udgivelse 1');
  const signature = crypto.sign(null, shared.message, dsa.privateKey);
  shared.dsaPublic = dsa.publicKey.export({ format: 'raw-public' }).toString('base64url');
  shared.good = shared.pq({
    op: 'verificer',
    besked: shared.message.toString('base64url'),
    pk: shared.dsaPublic,
    sig: signature.toString('base64url'),
  });
  shared.flipped = Buffer.from(signature);
  shared.flipped[100] ^= 0x04;
}
