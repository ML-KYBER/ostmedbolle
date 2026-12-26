import crypto from 'node:crypto';
import { makeTeam } from '../../support/studio/team.mjs';
import {
  IDS,
  b64u,
  check,
  greens,
  importPlaces,
  publishWith,
  refused,
  rowMap,
  shared,
  startServer,
  withOne,
} from './common.mjs';

export async function apiAsksWho() {
  check('api: import of 119 places', importPlaces(shared.site).code === 0);
  shared.stop = await startServer(shared.port, shared.site);
  shared.who = shared.site.mint('Test A');
  shared.A = shared.who.cookie;
  shared.team = makeTeam(crypto.randomBytes(32));

  check(
    'api: sikkerhed without a session is 401',
    refused(await shared.api.get('sikkerhed'), 401, 'ind'),
  );
  check(
    'api: logbog without a session is 401',
    refused(await shared.api.get('logbog'), 401, 'ind'),
  );
  check(
    'api: sikkerhed as POST is 405',
    refused(await shared.api.post('sikkerhed', {}, shared.A), 405, 'metode'),
  );
  check(
    'api: logbog antal 101 is 422',
    refused(await shared.api.get('logbog&antal=101', shared.A), 422, 'ugyldig'),
  );
  check(
    'api: logbog art with an unknown kind is 422',
    refused(await shared.api.get('logbog&art=ind,hack', shared.A), 422, 'ugyldig'),
  );
  check(
    'api: logbog foer 0 is 422',
    refused(await shared.api.get('logbog&foer=0', shared.A), 422, 'ugyldig'),
  );

  shared.reply = await shared.api.get('sikkerhed', shared.A);
  const rows = rowMap(shared.reply);
  check(
    'api: eight rows in the spec order',
    JSON.stringify((shared.reply.json?.tjek ?? []).map(row => row.id)) === JSON.stringify(IDS),
    shared.reply.text,
  );
  check(
    'api: every row has ok true, false or null and a stat',
    (shared.reply.json?.tjek ?? []).every(
      row =>
        [true, false, null].includes(row.ok) && typeof row.stat === 'string' && row.stat.length > 0,
    ),
  );
  check('api: tid is the check time', Number.isInteger(shared.reply.json?.tid));
  check('api: forbindelse is grey on the test server', rows.forbindelse?.ok === null);
  check(
    'api: login is green with one passkey',
    rows.login?.ok === true && /1 medlem, 1 passkey/.test(rows.login.stat),
    rows.login?.stat,
  );
  check(
    'api: data is green with a key version',
    rows.data?.ok === true && /nøgle version 1/.test(rows.data.stat),
    rows.data?.stat,
  );
  check('api: e2e is red before any team key exists', rows.e2e?.ok === false, rows.e2e?.stat);
  check(
    'api: udgivelser is grey before the first publish',
    rows.udgivelser?.ok === null,
    rows.udgivelser?.stat,
  );
  check(
    'api: logbog is green',
    rows.logbog?.ok === true && /kæden er hel/.test(rows.logbog.stat),
    rows.logbog?.stat,
  );
  check(
    'api: backup is grey waiting for the key',
    rows.backup?.ok === null && /Venter på backupnøglen/.test(rows.backup.stat),
    rows.backup?.stat,
  );
  check('api: three green rows at the start', greens(shared.reply) === 3, greens(shared.reply));
}

export async function apiStaysGreen() {
  for (let again = 0; again < 6; again += 1) {
    const repeat = rowMap(await shared.api.get('sikkerhed', shared.A));
    check(
      `api: data stays green on a sample of 20 values (run ${again + 1})`,
      repeat.data?.ok === true,
      repeat.data?.stat,
    );
  }

  const saved = await shared.api.post(
    'noegler-gem',
    { x: b64u(crypto.randomBytes(32)), k: b64u(crypto.randomBytes(1568)), sk: withOne(125) },
    shared.A,
  );
  const made = await shared.api.post(
    'hold-opret',
    { hold: withOne(1661), ed: shared.team.edPublic, ml: shared.team.mlPublic },
    shared.A,
  );
  check(
    'api: device keys and team key stored',
    saved.status === 200 && made.json?.hold_nr === 1,
    made.text,
  );
  shared.reply = await shared.api.get('sikkerhed', shared.A);
  check(
    'api: e2e is green when this passkey holds the team key',
    rowMap(shared.reply).e2e?.ok === true && /version 1/.test(rowMap(shared.reply).e2e.stat),
    rowMap(shared.reply).e2e?.stat,
  );
  check('api: four green rows with a team key', greens(shared.reply) === 4, greens(shared.reply));

  const other = shared.site.mint('Test B');
  const otherRow = rowMap(await shared.api.get('sikkerhed', other.cookie)).e2e;
  check(
    'api: a device without the team key is grey, not green',
    otherRow?.ok === null,
    otherRow?.stat,
  );
  const noPrf = shared.site.mint('Test B', false);
  const noPrfRow = rowMap(await shared.api.get('sikkerhed', noPrf.cookie)).e2e;
  check('api: a passkey without PRF is grey', noPrfRow?.ok === null, noPrfRow?.stat);

  const published = await publishWith(shared.api, shared.A, shared.team);
  check(
    'api: first publish succeeds',
    published.finish?.status === 200,
    published.finish?.text ?? published.start.text,
  );
  shared.reply = await shared.api.get('sikkerhed', shared.A);
  check(
    'api: udgivelser is green after the publish',
    rowMap(shared.reply).udgivelser?.ok === true &&
      /Udgivelse 1, 119 steder/.test(rowMap(shared.reply).udgivelser.stat),
    rowMap(shared.reply).udgivelser?.stat,
  );
}

export async function apiTurnsGreen() {
  check('api: five green rows after the publish', greens(shared.reply) === 5, greens(shared.reply));

  const pair = {
    x: crypto.generateKeyPairSync('x25519').publicKey.export({ format: 'jwk' }).x,
    k: b64u(crypto.generateKeyPairSync('ml-kem-1024').publicKey.export({ format: 'raw-public' })),
  };
  check(
    'api: the backup key is stored',
    shared.site.admin(['backup', 'noegle', pair.x, pair.k]).code === 0,
  );
  const waiting = rowMap(await shared.api.get('sikkerhed', shared.A)).backup;
  check(
    'api: backup is grey with a key and no backup yet',
    waiting?.ok === null && /første backup/.test(waiting.stat),
    waiting?.stat,
  );
  const made2 = shared.site.admin(['backup']);
  check('api: a backup is made', made2.code === 0, made2.out);
  const fresh = rowMap(await shared.api.get('sikkerhed', shared.A)).backup;
  check(
    'api: backup is green when the newest is under 8 days old',
    fresh?.ok === true,
    fresh?.stat,
  );
  check(
    'api: six green rows with a fresh backup',
    greens(await shared.api.get('sikkerhed', shared.A)) === 6,
  );

  shared.stats = JSON.stringify(rowMap(await shared.api.get('sikkerhed', shared.A)));
}
