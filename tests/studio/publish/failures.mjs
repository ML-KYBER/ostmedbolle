import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createStudioClient } from '../../support/studio/client.mjs';
import { startStudio, studioCopy } from '../../support/studio/server.mjs';
import { createStudioSite } from '../../support/studio/site.mjs';
import { makeTeam } from '../../support/studio/team.mjs';
import { b64u, check, importPlaces, refused, startServer, withOne } from './common.mjs';
import { publishWith } from './publication.mjs';
import { poll } from '../../support/studio/suite.mjs';

const FILES = ['afledt/steder.json', 'afledt/anmeldt.json', 'udgivet.json'];

const saveDeviceKeys = (api, cookie) =>
  api.post(
    'noegler-gem',
    { x: b64u(crypto.randomBytes(32)), k: b64u(crypto.randomBytes(1568)), sk: withOne(125) },
    cookie,
  );

const setUp = async (port, part, start = startServer) => {
  const site = createStudioSite(`studio-publish-${part}`);
  check(`${part}: import of 119 places`, importPlaces(site).code === 0);
  const stop = await start(port, site);
  const api = createStudioClient(port);
  const { cookie } = site.mint('Test A');
  const team = makeTeam(crypto.randomBytes(32));
  await saveDeviceKeys(api, cookie);
  await api.post(
    'hold-opret',
    { hold: withOne(1661), ed: team.edPublic, ml: team.mlPublic },
    cookie,
  );
  const publish = async () => (await publishWith(api, cookie, team, { site })).finish;
  return { site, stop, api, cookie, team, publish };
};

const aSecondEditor = async ({ site, api, cookie, team }) => {
  const second = site.mint('Test B');
  await saveDeviceKeys(api, second.cookie);
  site.sql("UPDATE session SET handling = 'adgang'");
  const given = await api.post(
    'hold-pak',
    { hold_nr: 1, pakker: [{ passkey: second.passkey, hold: withOne(1661) }] },
    cookie,
  );
  check('overlap: the second editor gets the team key', given.status === 200, given.text);
  const publish = async () => (await publishWith(api, second.cookie, team, { site })).finish;
  return { site, api, cookie: second.cookie, publish };
};

const visiblePlace = async ({ api, cookie }) =>
  (await api.get('steder', cookie)).json.steder.find(place => place.besog > 0 && !place.skjult);

const hidePlace = async studio => {
  const { id, rev, slug } = await visiblePlace(studio);
  await studio.api.post('skjul', { type: 'sted', id, rev, skjult: 1 }, studio.cookie);
  return slug;
};

const publicFiles = ({ site }) =>
  FILES.map(name => {
    const file = path.join(site.data, name);
    return fs.statSync(file).isFile() ? fs.readFileSync(file, 'utf8') : null;
  });

const leftovers = ({ site }) =>
  ['', 'afledt']
    .flatMap(folder => fs.readdirSync(path.join(site.data, folder)))
    .filter(name => name.includes('.ny-'));

const editions = ({ site }) => site.sql('SELECT COUNT(*) AS n FROM udgivelse')[0].n;

const aFileThatCannotBeReplaced = async (studio, name) => {
  const file = path.join(studio.site.data, name);
  const aside = `${file}.til-side`;
  const before = publicFiles(studio);
  fs.renameSync(file, aside);
  fs.mkdirSync(file);
  const reply = await studio.publish();
  fs.rmdirSync(file);
  fs.renameSync(aside, file);
  check(`failures: ${name} cannot be replaced: 500 server`, refused(reply, 500, 'server'));
  check(
    `failures: ${name} cannot be replaced: all three files stay as they were`,
    JSON.stringify(publicFiles(studio)) === JSON.stringify(before) && !leftovers(studio).length,
    leftovers(studio),
  );
};

const aCommitThatFails = async studio => {
  const before = publicFiles(studio);
  const count = editions(studio);
  studio.site.sql(
    'CREATE TABLE proeve (medlem TEXT REFERENCES medlem (id) DEFERRABLE INITIALLY DEFERRED)',
  );
  studio.site.sql(
    "CREATE TRIGGER proeve_udgiv AFTER INSERT ON udgivelse BEGIN INSERT INTO proeve VALUES ('ingen'); END",
  );
  const reply = await studio.publish();
  studio.site.sql('DROP TRIGGER proeve_udgiv');
  studio.site.sql('DROP TABLE proeve');
  check('failures: the database cannot commit: 500 server', refused(reply, 500, 'server'));
  check(
    'failures: the database cannot commit: no edition, all three files stay as they were',
    editions(studio) === count &&
      JSON.stringify(publicFiles(studio)) === JSON.stringify(before) &&
      !leftovers(studio).length,
    [editions(studio), leftovers(studio)],
  );
};

const thenItWorks = async (studio, slug) => {
  const reply = await studio.publish();
  const [open, reviewed, signed] = publicFiles(studio).map(text => JSON.parse(text));
  check('failures: the next publish goes through', reply?.status === 200, reply?.text);
  check(
    'failures: and all three files agree that the place is gone',
    !(slug in open) &&
      !(slug in reviewed) &&
      signed.blade.length === 118 &&
      signed.nr === reply.json?.nr,
  );
  check(
    'failures: udgivet tjek accepts the file',
    studio.site.admin(['udgivet', 'tjek']).code === 0,
  );
};

const aMapWithoutPlaces = async studio => {
  const before = publicFiles(studio);
  studio.site.sql('UPDATE sted SET skjult = 1');
  const start = await studio.api.post('udgiv-start', {}, studio.cookie);
  check('failures: a map without places is refused', refused(start, 409, 'tom'), start.status);
  check(
    'failures: and the last publication stays',
    (await studio.publish()) === null &&
      JSON.stringify(publicFiles(studio)) === JSON.stringify(before),
  );
};

export async function failedPublications(port) {
  const studio = await setUp(port, 'failures');
  try {
    check('failures: a first publish', (await studio.publish())?.status === 200);
    const hidden = await hidePlace(studio);
    await aFileThatCannotBeReplaced(studio, 'afledt/anmeldt.json');
    await aFileThatCannotBeReplaced(studio, 'udgivet.json');
    await aCommitThatFails(studio);
    await thenItWorks(studio, hidden);
    await aMapWithoutPlaces(studio);
  } finally {
    await studio.stop();
    fs.rmSync(studio.site.data, { recursive: true, force: true });
  }
}

// Whoever commits edition 2 waits right after the commit until the file `held` is gone.
const HOLD_EDITION_TWO = `
        $hold = data_dir_ready() . '/hold';
        if (is_file($hold) && db_int('SELECT MAX(nr) FROM udgivelse') === 2 && @rename($hold, $hold . 't')) {
            for ($i = 0; $i < 600 && is_file($hold . 't'); $i++) {
                usleep(50000);
                clearstatcache();
            }
        }`;

const startWithAHold = async (port, site) => {
  const build = studioCopy();
  const file = path.join(build, 'app/database.php');
  const [before, after, ...more] = fs.readFileSync(file, 'utf8').split("$pdo->exec('COMMIT');");
  check('overlap: the place for the hold is found once', after !== undefined && !more.length);
  fs.writeFileSync(file, `${before}$pdo->exec('COMMIT');${HOLD_EDITION_TWO}${after}`);
  const env = { STUDIO_MODE: 'test', STUDIO_NODE: process.execPath };
  return (await startStudio({ build, port, data: site.data, env })).close;
};

export async function overlappingPublications(port) {
  const first = await setUp(port, 'overlap', startWithAHold);
  try {
    const second = await aSecondEditor(first);
    check('overlap: a first publish', (await first.publish())?.status === 200);
    const hold = path.join(first.site.data, 'hold');
    const slugs = [await hidePlace(first)];
    fs.writeFileSync(hold, '');
    const slow = first.publish();
    const isHeld = await poll(() => fs.existsSync(`${hold}t`), 20000);
    slugs.push(await hidePlace(second));
    const quick = await second.publish();
    const wasHeld = fs.existsSync(`${hold}t`);
    fs.rmSync(`${hold}t`, { force: true });
    const late = await slow;
    check(
      'overlap: edition 3 goes out while edition 2 waits after its commit',
      isHeld && wasHeld && quick?.json?.nr === 3 && late?.json?.nr === 2,
      [isHeld, wasHeld, quick?.text, late?.text],
    );
    const [open, reviewed, signed] = publicFiles(first).map(text => JSON.parse(text));
    check(
      'overlap: the older edition does not replace the newer one',
      signed.nr === 3 &&
        editions(first) === 3 &&
        signed.blade.length === 117 &&
        slugs.every(slug => !(slug in open) && !(slug in reviewed)),
      [signed.nr, signed.blade.length],
    );
    check(
      'overlap: nothing waits, nothing is left behind and udgivet tjek accepts the file',
      (await first.api.get('hjem', first.cookie)).json?.venter === 0 &&
        !leftovers(first).length &&
        first.site.admin(['udgivet', 'tjek']).code === 0,
      leftovers(first),
    );
  } finally {
    await first.stop();
    fs.rmSync(first.site.data, { recursive: true, force: true });
  }
}
