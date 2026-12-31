import crypto from 'node:crypto';
import { publicationMessage, rootHex } from '../../support/studio/team.mjs';
import {
  b64u,
  check,
  confirmedForPublishing,
  iso,
  refused,
  shared,
  startServer,
} from './common.mjs';
import { publishWith } from './publication.mjs';

export async function apiRefuses() {
  const badBodies = [
    [{ nr: '3', rod: 'ab'.repeat(32), ed: 'a', ml: 'a' }, 'nr'],
    [{ nr: 3, rod: 'AB'.repeat(32), ed: 'a', ml: 'a' }, 'rod'],
    [{ nr: 3, rod: 'ab'.repeat(32), ed: b64u(Buffer.alloc(63)), ml: 'a' }, 'ed'],
    [
      { nr: 3, rod: 'ab'.repeat(32), ed: b64u(Buffer.alloc(64)), ml: b64u(Buffer.alloc(4626)) },
      'ml',
    ],
  ];
  for (const [body, field] of badBodies) {
    confirmedForPublishing();
    check(
      `refused: a bad ${field} is 422`,
      refused(await shared.api.post('udgiv-slut', body, shared.A), 422, 'ugyldig', field),
    );
  }
  const staleStart = await shared.api.post('udgiv-start', {}, shared.A);
  confirmedForPublishing();
  shared.site.advance(301);
  const staleText = publicationMessage(
    staleStart.json.nr,
    iso(staleStart.json.tid),
    1,
    rootHex(staleStart.json.blade),
    staleStart.json.log,
  );
  const stale = await shared.api.post(
    'udgiv-slut',
    {
      nr: staleStart.json.nr,
      rod: rootHex(staleStart.json.blade),
      ed: shared.team.ed(staleText),
      ml: shared.team.ml(staleText),
    },
    shared.A,
  );
  check('refused: a stale Face ID is 403 trin', refused(stale, 403, 'trin'), stale.text);
  shared.A = shared.site.renew(shared.memberA);
  const memberB = shared.site.mint('Test B');
  check(
    'refused: a device without the team key gets 403 laast at start',
    refused(await shared.api.post('udgiv-start', {}, memberB.cookie), 403, 'laast'),
  );
  confirmedForPublishing();
  const lockedFinish = await shared.api.post(
    'udgiv-slut',
    { nr: 3, rod: 'ab'.repeat(32), ed: b64u(Buffer.alloc(64)), ml: b64u(Buffer.alloc(4627)) },
    memberB.cookie,
  );
  check(
    'refused: a device without the team key gets 403 laast at slut',
    refused(lockedFinish, 403, 'laast'),
    lockedFinish.text,
  );
  shared.site.sql('UPDATE passkey SET prf = 0 WHERE id = ?', [shared.memberA.passkey]);
  const noPrf = await shared.api.post('udgiv-start', {}, shared.A);
  check('refused: the PRF flag alone refuses nothing', noPrf.status === 200, noPrf.text);
  shared.site.sql('UPDATE passkey SET prf = 1 WHERE id = ?', [shared.memberA.passkey]);
  check(
    'refused: none of the refusals wrote a file or a row',
    shared.unchanged(),
    `${shared.count()}`,
  );

  await shared.stop();
  shared.stop = await startServer(shared.port, shared.site, { STUDIO_NODE: '/findes/ikke/node' });
  shared.A = shared.site.renew(shared.memberA);
  const pqBefore = shared.site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n;
  const noNodePublish = await publishWith(shared.api, shared.A, shared.team);
  check(
    'no Node: a valid publish fails closed with 500 server',
    refused(noNodePublish.finish, 500, 'server'),
    noNodePublish.finish?.text,
  );
  const pqLine = shared.site.php('echo json_encode(log_lines(null, 1)[0]);');
  check(
    'no Node: an afvist line with grund pq',
    pqLine?.art === 'afvist' &&
      pqLine.tekst?.grund === 'pq' &&
      shared.site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n ===
        pqBefore + 1,
    JSON.stringify(pqLine),
  );
  check('no Node: nothing written', shared.unchanged());
  await shared.stop();
  shared.stop = await startServer(shared.port, shared.site);
  shared.A = shared.site.renew(shared.memberA);
  shared.site.advance(301);
  const staleFlood = [];
  for (let i = 0; i < 32; i++)
    staleFlood.push(
      await shared.api.post(
        'udgiv-slut',
        { nr: 3, rod: 'ab'.repeat(32), ed: b64u(Buffer.alloc(64)), ml: b64u(Buffer.alloc(4627)) },
        shared.A,
      ),
    );
  check(
    'limits: 32 udgiv-slut posts with a stale Face ID all answer 403 trin',
    staleFlood.every(reply => refused(reply, 403, 'trin')),
    staleFlood.map(reply => reply.status).join(','),
  );
  shared.site.php(
    "db_run('UPDATE session SET trin = ? WHERE h = ?', [now(), lookup('session', $argv[1])]); echo 1;",
    [shared.A],
  );
  const third = await publishWith(shared.api, shared.A, shared.team);
  check(
    'api: after the refusals and a fresh Face ID a publish still works with nr 3',
    third.finish?.status === 200 && third.finish.json.nr === 3,
    third.finish?.text,
  );
  check(
    'cli: udgivet tjek accepts the third file',
    shared.site.admin(['udgivet', 'tjek']).code === 0,
  );
  shared.venter = async () => (await shared.api.get('hjem', shared.A)).json?.venter;
}

export async function apiCountsWhatWaits() {
  check('pending: 0 right after a publish', (await shared.venter()) === 0);
  const noted = shared.places.find(
    place =>
      ![shared.toClose.id, shared.toHide.id, shared.someone.id].includes(place.id) &&
      place.besog > 0,
  );
  const notedVisit = (await shared.api.get(`sted&id=${noted.id}`, shared.A)).json.sted.besog[0];
  const noteSave = await shared.api.post(
    'besoeg-gem',
    {
      sted: noted.id,
      besoeg: { id: notedVisit.id, rev: notedVisit.rev, note: b64u(crypto.randomBytes(60)) },
    },
    shared.A,
  );
  check('pending: a private note is saved', noteSave.status === 200, noteSave.text);
  check('pending: a note save leaves the count at 0', (await shared.venter()) === 0);
  const renamed = (await shared.api.get(`sted&id=${noted.id}`, shared.A)).json.sted;
  await shared.api.post(
    'sted-gem',
    { sted: { id: noted.id, rev: renamed.rev, navn: `${renamed.navn} Ny` } },
    shared.A,
  );
  check('pending: a name change makes it 1', (await shared.venter()) === 1);
  const fourth = await publishWith(shared.api, shared.A, shared.team);
  check(
    'pending: after the publish it is 0',
    fourth.finish?.status === 200 && (await shared.venter()) === 0,
    fourth.finish?.text,
  );
  shared.A = shared.site.renew(shared.memberA);
  shared.site.advance(1);
  const twinA = await shared.api.post('udgiv-start', {}, shared.A);
  shared.site.advance(1);
  const twinB = await shared.api.post('udgiv-start', {}, shared.A);
  const twinText = publicationMessage(
    twinA.json.nr,
    iso(twinA.json.tid),
    twinA.json.noegle,
    rootHex(twinA.json.blade),
    twinA.json.log,
  );
  const twinBody = {
    nr: twinA.json.nr,
    rod: rootHex(twinA.json.blade),
    ed: shared.team.ed(twinText),
    ml: shared.team.ml(twinText),
  };
  confirmedForPublishing();
  const twinFirst = await shared.api.post('udgiv-slut', twinBody, shared.A);
  const refusalsBefore = shared.site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0]
    .n;
  confirmedForPublishing();
  const repeated = await shared.api.post('udgiv-slut', twinBody, shared.A);
  check(
    'repeat: two candidates with one nr, the first publish goes through',
    twinFirst.status === 200 && twinB.json?.nr === twinA.json.nr,
    twinFirst.text,
  );
  check(
    'repeat: a repeated udgiv-slut is 409 rev and writes no refusal line',
    refused(repeated, 409, 'rev') &&
      shared.site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n ===
        refusalsBefore,
    repeated.text,
  );
  shared.rotated = shared.site.admin(['noegler', 'roter']);
}

export async function apiAfterARotation() {
  check('rotation: noegler roter runs', shared.rotated.code === 0, shared.rotated.out);
  const signedHead = shared.site.php(`
      $file = json_decode(publish_read(), true);
      $heads = [];
      foreach (db_run("SELECT nr, tekst FROM logbog WHERE art = 'udgiv' ORDER BY nr")->fetchAll() as $row) {
        $before = db_run('SELECT * FROM logbog WHERE nr = ?', [$row['nr'] - 1])->fetch();
        $heads[json_decode(log_text($row), true)['nr']] = array_values(array_filter([$before['kaede'] ?? null, $before['aaben'] ?? null]));
      }
      echo json_encode(['nr' => $file['nr'], 'log' => $file['log'], 'heads' => $heads]);
    `);
  check(
    'rotation: the signed head still equals the chain value of the line before its udgiv line',
    signedHead.heads?.[signedHead.nr]?.includes(signedHead.log) === true,
    JSON.stringify(signedHead),
  );
  const afterRotation = shared.site.admin(['udgivet', 'tjek']);
  check(
    'rotation: udgivet tjek still accepts the file',
    afterRotation.code === 0,
    afterRotation.out,
  );
  shared.A = shared.site.renew(shared.memberA);
  const rowsOf = async () =>
    Object.fromEntries(
      ((await shared.api.get('sikkerhed', shared.A)).json?.tjek ?? []).map(row => [row.id, row]),
    );
  const beforeRewrite = await rowsOf();
  check(
    'sikkerhed: after the rotation the udgivelser and logbog rows are green',
    beforeRewrite.udgivelser?.ok === true && beforeRewrite.logbog?.ok === true,
    JSON.stringify([beforeRewrite.udgivelser, beforeRewrite.logbog]),
  );
  shared.site.php(`
      tx(static function (): void {
        db_run('UPDATE logbog SET tekst = ? WHERE nr = 2', [seal('logbog', 'tekst', '2', json_encode(['omskrevet' => true]))]);
        log_rechain();
      });
      try {
        tx(static function (): void {
          $previous = str_repeat("\\0", 32);
          foreach (db_run('SELECT nr, tid, medlem, art, tekst FROM logbog ORDER BY nr')->fetchAll() as $row) {
            $open = log_open_link($previous, $row['nr'], (int) $row['tid'], $row['medlem'], (string) $row['art'], log_text($row));
            db_run('UPDATE logbog SET aaben = ? WHERE nr = ?', [$open, $row['nr']]);
            $previous = hex2bin($open);
          }
        });
      } catch (Throwable) {
      }
      echo json_encode(1);
    `);
  check(
    'rewrite: the rechained Logbog passes logbog tjek on its own',
    shared.site.admin(['logbog', 'tjek']).code === 0,
  );
  const afterRewrite = await rowsOf();
  check(
    'sikkerhed: a signed head that no longer matches the Logbog turns udgivelser and logbog red',
    afterRewrite.udgivelser?.ok === false &&
      /Logbogen passer ikke/.test(afterRewrite.udgivelser.stat) &&
      afterRewrite.logbog?.ok === false &&
      /Logbogen passer ikke/.test(afterRewrite.logbog.stat),
    JSON.stringify([afterRewrite.udgivelser, afterRewrite.logbog]),
  );
  const rewritten = shared.site.admin(['udgivet', 'tjek']);
  check(
    'rewrite: a rewritten line 2 fails udgivet tjek',
    rewritten.code === 1 && /Logbogen passer ikke/.test(rewritten.out),
    rewritten.out,
  );
  return {
    file: shared.site.read(),
    keys: { nr: 1, ed: shared.team.edPublic, ml: shared.team.mlPublic },
  };
}
