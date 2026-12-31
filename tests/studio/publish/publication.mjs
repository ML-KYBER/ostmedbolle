import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { makeTeam, publicationMessage, rootHex } from '../../support/studio/team.mjs';
import {
  b64u,
  check,
  confirmedForPublishing,
  importPlaces,
  iso,
  refused,
  sha,
  shared,
  startServer,
  withOne,
} from './common.mjs';

export async function publishWith(api, cookie, team, tweak = {}) {
  const start = await api.post('udgiv-start', {}, cookie);
  if (start.status !== 200) return { start, finish: null };
  const leaves = start.json.blade;
  const rod = tweak.rod ?? rootHex(leaves);
  const nr = tweak.nr ?? start.json.nr;
  const text = publicationMessage(nr, iso(start.json.tid), start.json.noegle, rod, start.json.log);
  const body = {
    nr,
    rod,
    ed: (tweak.edBy ?? team).ed(text),
    ml: (tweak.mlBy ?? team).ml(text),
  };
  if (tweak.before) await tweak.before();
  confirmedForPublishing(tweak.site);
  const finish = await api.post('udgiv-slut', body, cookie);
  return { start, finish, rod, leaves, body };
}

export async function apiSetsUp() {
  const imported = importPlaces(shared.site);
  check('api: import of 119 places', imported.code === 0, imported.out);
  shared.stop = await startServer(shared.port, shared.site);
  shared.memberA = shared.site.mint('Test A');
  shared.A = shared.memberA.cookie;
  shared.team = makeTeam(crypto.randomBytes(32));
  shared.other = makeTeam(crypto.randomBytes(32));

  check(
    'api: udgiv-start without a session is 401',
    refused(await shared.api.post('udgiv-start', {}), 401, 'ind'),
  );
  check(
    'api: udgivet without a session is 401',
    refused(await shared.api.get('udgivet'), 401, 'ind'),
  );
  check(
    'api: udgiv-slut as GET is 405',
    refused(await shared.api.get('udgiv-slut', shared.A), 405, 'metode'),
  );
  check(
    'api: udgiv-start before any team key is 403 laast',
    refused(await shared.api.post('udgiv-start', {}, shared.A), 403, 'laast'),
  );
  const puls = await shared.api.get('puls');
  check('api: the test server runs Node (puls pq)', puls.json?.pq === true, puls.text);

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
  check(
    'api: udgivet is null before the first publish',
    (await shared.api.get('udgivet', shared.A)).json?.fil === null,
  );
  const venterBefore = (await shared.api.get('hjem', shared.A)).json?.venter;
  check(
    'api: hjem.venter counts the imported places before the first publish',
    venterBefore === 119,
    venterBefore,
  );

  shared.first = await publishWith(shared.api, shared.A, shared.team);
  check(
    'api: first publish succeeds with nr 1',
    shared.first.finish?.status === 200 && shared.first.finish.json.nr === 1,
    shared.first.finish?.text ?? shared.first.start.text,
  );
  shared.publicLeaves = shared.site.php('echo json_encode(public_leaves());');
  check(
    'api: udgiv-start leaves equal public_leaves()',
    JSON.stringify(shared.first.leaves) === JSON.stringify(shared.publicLeaves),
    shared.publicLeaves.phpFejl,
  );
  check(
    'api: udgiv-start gives nr, unix tid, noegle and log',
    shared.first.start.json.nr === 1 &&
      Number.isInteger(shared.first.start.json.tid) &&
      shared.first.start.json.noegle === 1 &&
      /^[0-9a-f]{64}$/.test(shared.first.start.json.log),
  );
  shared.phpRoot = shared.site.php(
    "echo json_encode(bin2hex(merkle_root(array_map('merkle_leaf_hash', public_leaves()))));",
  );
}

export async function apiPublishes() {
  check(
    'api: PHP root equals the Node reference root',
    shared.phpRoot === shared.first.rod,
    shared.phpRoot,
  );
  const fileOne = shared.site.read();
  const one = JSON.parse(fileOne ?? 'null');
  check('api: udgivet.json exists', one !== null);
  check(
    'api: file keys in the spec order',
    JSON.stringify(Object.keys(one ?? {})) ===
      JSON.stringify(['v', 'nr', 'tid', 'noegle', 'rod', 'log', 'sig', 'hash', 'blade']),
  );
  check(
    'api: file v 1, nr 1, noegle 1, rod',
    one?.v === 1 && one.nr === 1 && one.noegle === 1 && one.rod === shared.first.rod,
  );
  check(
    'api: file tid is the start time as ISO',
    one?.tid === iso(shared.first.start.json.tid),
    one?.tid,
  );
  check('api: file log is the head at start', one?.log === shared.first.start.json.log);
  check(
    'api: file leaves equal public_leaves()',
    JSON.stringify(one?.blade) === JSON.stringify(shared.publicLeaves),
  );
  check(
    'api: file hashes are SHA-256 of 0x00 and the leaf',
    one?.hash.every(
      (hash, index) => hash === sha(Buffer.of(0), Buffer.from(one.blade[index])).toString('hex'),
    ),
  );
  check(
    'api: file signatures 64 and 4627 bytes',
    Buffer.from(one?.sig.ed25519 ?? '', 'base64url').length === 64 &&
      Buffer.from(one?.sig.mldsa87 ?? '', 'base64url').length === 4627,
  );
  check('api: file is mode 600', (fs.statSync(shared.site.file()).mode & 0o777) === 0o600);
  check(
    'api: udgivet route gives the file text',
    (await shared.api.get('udgivet', shared.A)).json?.fil === fileOne,
  );
  const tjek = shared.site.admin(['udgivet', 'tjek']);
  check(
    'cli: udgivet tjek accepts the file',
    tjek.code === 0 && /Alt passer/.test(tjek.out),
    tjek.out,
  );
  const vis = shared.site.admin(['udgivet', 'vis']);
  check(
    'cli: udgivet vis shows nr and places',
    vis.code === 0 && /Udgivelse 1/.test(vis.out) && /Steder: 119/.test(vis.out),
    vis.out,
  );
  const marked = shared.site.sql('SELECT COUNT(*) AS n FROM sted WHERE udgivet >= ?', [
    shared.first.start.json.tid,
  ])[0]?.n;
  check('api: sted.udgivet set on every published place', marked === 119, marked);
}

export async function apiKeepsCount() {
  check(
    'api: hjem.venter is 0 after publishing',
    (await shared.api.get('hjem', shared.A)).json?.venter === 0,
  );
  const lastLine = shared.site.sql('SELECT art FROM logbog ORDER BY nr DESC LIMIT 1')[0]?.art;
  check('api: the Logbog gets an udgiv line', lastLine === 'udgiv', lastLine);
  const udgivText = shared.site.php('echo json_encode(log_lines(null, 1)[0]["tekst"]);');
  check(
    'api: the udgiv line holds nr, antal and rod',
    udgivText?.nr === 1 && udgivText.antal === 119 && udgivText.rod === shared.first.rod,
    JSON.stringify(udgivText),
  );
  const spent = await shared.api.post('udgiv-slut', shared.first.body, shared.A);
  check(
    'api: a Face ID is good for one udgiv-slut only',
    refused(spent, 403, 'trin') && spent.json.handling === 'udgiv',
    spent.text,
  );
  confirmedForPublishing();
  const replay = await shared.api.post('udgiv-slut', shared.first.body, shared.A);
  check(
    'api: the same udgiv-slut again is 409 rev (one use)',
    refused(replay, 409, 'rev'),
    replay.text,
  );
  const derivedOpen = JSON.parse(
    fs.readFileSync(path.join(shared.site.data, 'afledt/steder.json'), 'utf8'),
  );
  const derivedSeen = JSON.parse(
    fs.readFileSync(path.join(shared.site.data, 'afledt/anmeldt.json'), 'utf8'),
  );
  const leafValues = shared.publicLeaves.map(text => JSON.parse(text));
  check(
    'api: derived steder.json has every slug, 0 for closed',
    leafValues.every(leaf => derivedOpen[leaf.slug] === (leaf.lukket ? 0 : 1)) &&
      Object.keys(derivedOpen).length === 119,
  );
  check(
    'api: derived anmeldt.json has 1 for every slug',
    Object.keys(derivedSeen).length === 119 &&
      Object.values(derivedSeen).every(value => value === 1),
  );
  const leftovers = [
    ...fs.readdirSync(shared.site.data),
    ...fs.readdirSync(path.join(shared.site.data, 'afledt')),
  ].filter(name => name.includes('.ny-'));
  check('api: no temp files left', leftovers.length === 0, leftovers);

  shared.site.advance(1);
  shared.A = shared.site.renew(shared.memberA);
  shared.places = (await shared.api.get('steder', shared.A)).json.steder;
  shared.toClose = shared.places.find(place => !place.lukket && place.besog > 0);
  shared.toHide = shared.places.find(place => place.id !== shared.toClose.id && place.besog > 0);
  const closeReply = await shared.api.post(
    'sted-gem',
    { sted: { id: shared.toClose.id, rev: shared.toClose.rev, lukket: 1 } },
    shared.A,
  );
  const hideReply = await shared.api.post(
    'skjul',
    { type: 'sted', id: shared.toHide.id, rev: shared.toHide.rev, skjult: 1 },
    shared.A,
  );
  check(
    'api: close one place and hide another',
    closeReply.status === 200 && hideReply.status === 200,
    closeReply.text + hideReply.text,
  );
  const venterTwo = (await shared.api.get('hjem', shared.A)).json?.venter;
  check('api: hjem.venter counts the two changes', venterTwo === 2, venterTwo);
  shared.link = path.join(shared.site.data, 'forrige.json');
  fs.linkSync(shared.site.file(), shared.link);
  const inodeBefore = fs.statSync(shared.site.file()).ino;
  const second = await publishWith(shared.api, shared.A, shared.team);
  check(
    'api: second publish has the next nr',
    second.finish?.status === 200 && second.finish.json.nr === 2,
    second.finish?.text,
  );
  check(
    'api: written through a temp file and a rename (new inode, old link keeps nr 1)',
    fs.statSync(shared.site.file()).ino !== inodeBefore &&
      JSON.parse(fs.readFileSync(shared.link, 'utf8')).nr === 1 &&
      JSON.parse(shared.site.read()).nr === 2,
  );
  const two = JSON.parse(shared.site.read());
  const closedSlug = shared.toClose.slug;
  const hiddenSlug = shared.toHide.slug;
  const openTwo = JSON.parse(
    fs.readFileSync(path.join(shared.site.data, 'afledt/steder.json'), 'utf8'),
  );
  const seenTwo = JSON.parse(
    fs.readFileSync(path.join(shared.site.data, 'afledt/anmeldt.json'), 'utf8'),
  );
  check(
    'api: derived steder.json holds 0 for the closed place',
    openTwo[closedSlug] === 0,
    openTwo[closedSlug],
  );
  check(
    'api: derived files leave out the hidden place',
    !(hiddenSlug in openTwo) && !(hiddenSlug in seenTwo) && Object.keys(openTwo).length === 118,
  );
  check(
    'api: the snapshot leaves out the hidden place',
    two.blade.length === 118 && !two.blade.some(text => JSON.parse(text).slug === hiddenSlug),
  );
  check(
    'api: the closed place stays with lukket 1',
    two.blade.some(text => JSON.parse(text).slug === closedSlug && JSON.parse(text).lukket === 1),
  );
  check(
    'cli: udgivet tjek accepts the second file',
    shared.site.admin(['udgivet', 'tjek']).code === 0,
  );

  shared.original = shared.site.read();
}
