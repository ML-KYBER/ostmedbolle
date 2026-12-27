import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createStudioClient } from '../../support/studio/client.mjs';
import { createStudioSite } from '../../support/studio/site.mjs';
import { makeTeam } from '../../support/studio/team.mjs';
import { b64u, check, importPlaces, refused, startServer, withOne } from './common.mjs';
import { publishWith } from './publication.mjs';

const FILES = ['afledt/steder.json', 'afledt/anmeldt.json', 'udgivet.json'];

const setUp = async port => {
  const site = createStudioSite('studio-publish-failures');
  check('failures: import of 119 places', importPlaces(site).code === 0);
  const stop = await startServer(port, site);
  const api = createStudioClient(port);
  const { cookie } = site.mint('Test A');
  const team = makeTeam(crypto.randomBytes(32));
  await api.post(
    'noegler-gem',
    { x: b64u(crypto.randomBytes(32)), k: b64u(crypto.randomBytes(1568)), sk: withOne(125) },
    cookie,
  );
  await api.post(
    'hold-opret',
    { hold: withOne(1661), ed: team.edPublic, ml: team.mlPublic },
    cookie,
  );
  const publish = async () => (await publishWith(api, cookie, team)).finish;
  return { site, stop, api, cookie, publish };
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
  const studio = await setUp(port);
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
