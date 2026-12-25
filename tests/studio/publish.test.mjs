import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit } from '../support/browsers.mjs';
import { ROOT } from '../support/paths.mjs';

const buildName = process.env.STUDIO_BUILD || 'studio/dist';
const build = path.resolve(ROOT, buildName);
const appFolder = path.join(build, 'app');
const NODE = process.execPath;
let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : `: ${String(detail).slice(0, 400)}`}`);
}

const AUTHENTICATOR = {
  protocol: 'ctap2',
  ctap2Version: 'ctap2_1',
  transport: 'internal',
  hasResidentKey: true,
  hasUserVerification: true,
  isUserVerified: true,
  hasPrf: true,
  automaticPresenceSimulation: true,
};

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const b64u = bytes => Buffer.from(bytes).toString('base64url');
const sha = (...parts) => crypto.createHash('sha256').update(Buffer.concat(parts)).digest();
const iso = unix => new Date(unix * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
const message = (nr, tid, key, rod, log) =>
  ['bmo-studio/v1/udgivet', String(nr), tid, String(key), rod, log].join('\n');

function rootHex(leaves) {
  const walk = list => {
    if (list.length === 0) return sha();
    if (list.length === 1) return list[0];
    let size = 1;
    while (size * 2 < list.length) size *= 2;
    return sha(Buffer.of(1), walk(list.slice(0, size)), walk(list.slice(size)));
  };
  return walk(leaves.map(leaf => sha(Buffer.of(0), Buffer.from(leaf)))).toString('hex');
}

function makeTeam(secret) {
  const seed = info =>
    Buffer.from(crypto.hkdfSync('sha256', secret, Buffer.alloc(0), `bmo-studio/v1/${info}`, 32));
  const prefix = Buffer.from('302e020100300506032b657004220420', 'hex');
  const edKey = crypto.createPrivateKey({
    key: Buffer.concat([prefix, seed('sign-ed25519')]),
    format: 'der',
    type: 'pkcs8',
  });
  const mlKey = crypto.createPrivateKey({
    key: seed('sign-ml-dsa-87'),
    format: 'raw-seed',
    asymmetricKeyType: 'ml-dsa-87',
  });
  return {
    ed: text => b64u(crypto.sign(null, Buffer.from(text), edKey)),
    ml: text => b64u(crypto.sign(null, Buffer.from(text), mlKey)),
    edPublic: crypto.createPublicKey(edKey).export({ format: 'jwk' }).x,
    mlPublic: b64u(crypto.createPublicKey(mlKey).export({ format: 'raw-public' })),
  };
}

function portOpen(port) {
  return new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function makeSite(label) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), `studio-publish-${label}-`));
  const env = { ...process.env, STUDIO_DATA: data, STUDIO_TEST: '1', STUDIO_NODE: NODE };
  const admin = (args, extra = {}) => {
    const run = spawnSync('php', [path.join(appFolder, 'studio_admin.php'), ...args], {
      encoding: 'utf8',
      timeout: 60000,
      env: { ...env, ...extra },
    });
    return { code: run.status, out: (run.stdout ?? '') + (run.stderr ?? '') };
  };
  const php = (code, args = []) => {
    const run = spawnSync(
      'php',
      ['-r', 'require getenv("STUDIO_APP") . "/start.php"; ' + code, '--', ...args],
      { encoding: 'utf8', env: { ...env, STUDIO_APP: appFolder }, maxBuffer: 64 * 1024 * 1024 },
    );
    try {
      return JSON.parse(run.stdout);
    } catch {
      return { phpFejl: (run.stderr || run.stdout).slice(0, 400) };
    }
  };
  const sql = (query, params = []) =>
    php('echo json_encode(db_run($argv[1], json_decode($argv[2], true))->fetchAll());', [
      query,
      JSON.stringify(params),
    ]);
  const mint = name => {
    const run = spawnSync(
      'php',
      [path.join(ROOT, 'tests/support/studio-session.php'), '--json', name],
      {
        encoding: 'utf8',
        env: { ...env, STUDIO_APP: appFolder },
      },
    );
    return JSON.parse(run.stdout);
  };
  const renew = who =>
    php('echo json_encode(session_create($argv[1], $argv[2]));', [who.medlem, who.passkey]);
  let offset = 0;
  const advance = seconds => {
    offset += seconds;
    fs.writeFileSync(path.join(data, 'test-offset'), String(offset), { mode: 0o600 });
  };
  const file = () => path.join(data, 'udgivet.json');
  const read = () => (fs.existsSync(file()) ? fs.readFileSync(file(), 'utf8') : null);
  return { data, env, admin, php, sql, mint, renew, advance, file, read };
}

function importPlaces(site) {
  const text = execFileSync(NODE, [path.join(ROOT, 'studio/places-to-json.mjs')], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const target = path.join(site.data, 'import.json');
  fs.writeFileSync(target, text);
  const run = site.admin(['importer', target]);
  fs.rmSync(target);
  return run;
}

async function startServer(port, site, extra = {}) {
  const server = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(build, 'public'),
      path.join(ROOT, 'tests/support/studio-router.php'),
    ],
    {
      env: { ...site.env, STUDIO_PORT: String(port), PHP_CLI_SERVER_WORKERS: '4', ...extra },
      stdio: 'ignore',
      detached: true,
    },
  );
  for (let attempt = 0; attempt < 100 && !(await portOpen(port)); attempt += 1) await pause(100);
  return async () => {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {}
    for (let attempt = 0; attempt < 50 && (await portOpen(port)); attempt += 1) await pause(100);
    if (await portOpen(port)) {
      try {
        process.kill(-server.pid, 'SIGKILL');
      } catch {}
      for (let attempt = 0; attempt < 30 && (await portOpen(port)); attempt += 1) await pause(100);
    }
  };
}

function client(port) {
  const origin = `http://localhost:${port}`;
  const request = (h, { method = 'GET', body, cookie } = {}) => {
    const head = { 'User-Agent': 'bollekort-build/1.0', 'Sec-Fetch-Site': 'same-origin' };
    if (method === 'POST') {
      head.Origin = origin;
      head['Content-Type'] = 'application/json';
    }
    if (cookie) head.Cookie = `studio=${cookie}`;
    const payload = body === undefined ? undefined : JSON.stringify(body);
    return new Promise((resolve, reject) => {
      const req = http.request(
        { host: '127.0.0.1', port, path: `/api.php?h=${h}`, method, headers: head },
        res => {
          const parts = [];
          res.on('data', part => parts.push(part));
          res.on('end', () => {
            const text = Buffer.concat(parts).toString();
            let json = null;
            try {
              json = JSON.parse(text);
            } catch {}
            resolve({ status: res.statusCode, text, json });
          });
        },
      );
      req.on('error', reject);
      if (payload !== undefined) req.write(payload);
      req.end();
    });
  };
  return {
    get: (h, cookie) => request(h, { cookie }),
    post: (h, body, cookie) => request(h, { method: 'POST', body: body ?? {}, cookie }),
  };
}

const refused = (reply, status, code, field) =>
  reply?.status === status &&
  reply.json?.ok === false &&
  reply.json.fejl === code &&
  (field === undefined || reply.json.felt === field);

async function publishWith(api, cookie, team, tweak = {}) {
  const start = await api.post('udgiv-start', {}, cookie);
  if (start.status !== 200) return { start, finish: null };
  const leaves = start.json.blade;
  const rod = tweak.rod ?? rootHex(leaves);
  const nr = tweak.nr ?? start.json.nr;
  const text = message(nr, iso(start.json.tid), start.json.noegle, rod, start.json.log);
  const body = {
    nr,
    rod,
    ed: (tweak.edBy ?? team).ed(text),
    ml: (tweak.mlBy ?? team).ml(text),
  };
  if (tweak.before) await tweak.before();
  const finish = await api.post('udgiv-slut', body, cookie);
  return { start, finish, rod, leaves, body };
}

async function runApi(port) {
  const site = makeSite('api');
  const api = client(port);
  let stop = async () => {};
  try {
    const imported = importPlaces(site);
    check('api: import of 119 places', imported.code === 0, imported.out);
    stop = await startServer(port, site);
    const memberA = site.mint('Test A');
    let A = memberA.cookie;
    const team = makeTeam(crypto.randomBytes(32));
    const other = makeTeam(crypto.randomBytes(32));
    const withOne = size => b64u(Buffer.concat([Buffer.of(1), crypto.randomBytes(size - 1)]));

    check(
      'api: udgiv-start without a session is 401',
      refused(await api.post('udgiv-start', {}), 401, 'ind'),
    );
    check('api: udgivet without a session is 401', refused(await api.get('udgivet'), 401, 'ind'));
    check('api: udgiv-slut as GET is 405', refused(await api.get('udgiv-slut', A), 405, 'metode'));
    check(
      'api: udgiv-start before any team key is 403 laast',
      refused(await api.post('udgiv-start', {}, A), 403, 'laast'),
    );
    const puls = await api.get('puls');
    check('api: the test server runs Node (puls pq)', puls.json?.pq === true, puls.text);

    const saved = await api.post(
      'noegler-gem',
      { x: b64u(crypto.randomBytes(32)), k: b64u(crypto.randomBytes(1568)), sk: withOne(125) },
      A,
    );
    const made = await api.post(
      'hold-opret',
      { hold: withOne(1661), ed: team.edPublic, ml: team.mlPublic },
      A,
    );
    check(
      'api: device keys and team key stored',
      saved.status === 200 && made.json?.hold_nr === 1,
      made.text,
    );
    check(
      'api: udgivet is null before the first publish',
      (await api.get('udgivet', A)).json?.fil === null,
    );
    const venterBefore = (await api.get('hjem', A)).json?.venter;
    check(
      'api: hjem.venter counts the imported places before the first publish',
      venterBefore === 119,
      venterBefore,
    );

    const first = await publishWith(api, A, team);
    check(
      'api: first publish succeeds with nr 1',
      first.finish?.status === 200 && first.finish.json.nr === 1,
      first.finish?.text ?? first.start.text,
    );
    const publicLeaves = site.php('echo json_encode(public_leaves());');
    check(
      'api: udgiv-start leaves equal public_leaves()',
      JSON.stringify(first.leaves) === JSON.stringify(publicLeaves),
      publicLeaves.phpFejl,
    );
    check(
      'api: udgiv-start gives nr, unix tid, noegle and log',
      first.start.json.nr === 1 &&
        Number.isInteger(first.start.json.tid) &&
        first.start.json.noegle === 1 &&
        /^[0-9a-f]{64}$/.test(first.start.json.log),
    );
    const phpRoot = site.php(
      "echo json_encode(bin2hex(merkle_root(array_map('merkle_leaf_hash', public_leaves()))));",
    );
    check('api: PHP root equals the Node reference root', phpRoot === first.rod, phpRoot);
    const fileOne = site.read();
    const one = JSON.parse(fileOne ?? 'null');
    check('api: udgivet.json exists', one !== null);
    check(
      'api: file keys in the spec order',
      JSON.stringify(Object.keys(one ?? {})) ===
        JSON.stringify(['v', 'nr', 'tid', 'noegle', 'rod', 'log', 'sig', 'hash', 'blade']),
    );
    check(
      'api: file v 1, nr 1, noegle 1, rod',
      one?.v === 1 && one.nr === 1 && one.noegle === 1 && one.rod === first.rod,
    );
    check(
      'api: file tid is the start time as ISO',
      one?.tid === iso(first.start.json.tid),
      one?.tid,
    );
    check('api: file log is the head at start', one?.log === first.start.json.log);
    check(
      'api: file leaves equal public_leaves()',
      JSON.stringify(one?.blade) === JSON.stringify(publicLeaves),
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
    check('api: file is mode 600', (fs.statSync(site.file()).mode & 0o777) === 0o600);
    check(
      'api: udgivet route gives the file text',
      (await api.get('udgivet', A)).json?.fil === fileOne,
    );
    const tjek = site.admin(['udgivet', 'tjek']);
    check(
      'cli: udgivet tjek accepts the file',
      tjek.code === 0 && /Alt passer/.test(tjek.out),
      tjek.out,
    );
    const vis = site.admin(['udgivet', 'vis']);
    check(
      'cli: udgivet vis shows nr and places',
      vis.code === 0 && /Udgivelse 1/.test(vis.out) && /Steder: 119/.test(vis.out),
      vis.out,
    );
    const marked = site.sql('SELECT COUNT(*) AS n FROM sted WHERE udgivet >= ?', [
      first.start.json.tid,
    ])[0]?.n;
    check('api: sted.udgivet set on every published place', marked === 119, marked);
    check('api: hjem.venter is 0 after publishing', (await api.get('hjem', A)).json?.venter === 0);
    const lastLine = site.sql('SELECT art FROM logbog ORDER BY nr DESC LIMIT 1')[0]?.art;
    check('api: the Logbog gets an udgiv line', lastLine === 'udgiv', lastLine);
    const udgivText = site.php('echo json_encode(log_lines(null, 1)[0]["tekst"]);');
    check(
      'api: the udgiv line holds nr, antal and rod',
      udgivText?.nr === 1 && udgivText.antal === 119 && udgivText.rod === first.rod,
      JSON.stringify(udgivText),
    );
    const replay = await api.post('udgiv-slut', first.body, A);
    check(
      'api: the same udgiv-slut again is 409 rev (one use)',
      refused(replay, 409, 'rev'),
      replay.text,
    );
    const derivedOpen = JSON.parse(
      fs.readFileSync(path.join(site.data, 'afledt/steder.json'), 'utf8'),
    );
    const derivedSeen = JSON.parse(
      fs.readFileSync(path.join(site.data, 'afledt/anmeldt.json'), 'utf8'),
    );
    const leafValues = publicLeaves.map(text => JSON.parse(text));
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
      ...fs.readdirSync(site.data),
      ...fs.readdirSync(path.join(site.data, 'afledt')),
    ].filter(name => name.includes('.ny-'));
    check('api: no temp files left', leftovers.length === 0, leftovers);

    site.advance(1);
    A = site.renew(memberA);
    const places = (await api.get('steder', A)).json.steder;
    const toClose = places.find(place => !place.lukket && place.besog > 0);
    const toHide = places.find(place => place.id !== toClose.id && place.besog > 0);
    const closeReply = await api.post(
      'sted-gem',
      { sted: { id: toClose.id, rev: toClose.rev, lukket: 1 } },
      A,
    );
    const hideReply = await api.post(
      'skjul',
      { type: 'sted', id: toHide.id, rev: toHide.rev, skjult: 1 },
      A,
    );
    check(
      'api: close one place and hide another',
      closeReply.status === 200 && hideReply.status === 200,
      closeReply.text + hideReply.text,
    );
    const venterTwo = (await api.get('hjem', A)).json?.venter;
    check('api: hjem.venter counts the two changes', venterTwo === 2, venterTwo);
    const link = path.join(site.data, 'forrige.json');
    fs.linkSync(site.file(), link);
    const inodeBefore = fs.statSync(site.file()).ino;
    const second = await publishWith(api, A, team);
    check(
      'api: second publish has the next nr',
      second.finish?.status === 200 && second.finish.json.nr === 2,
      second.finish?.text,
    );
    check(
      'api: written through a temp file and a rename (new inode, old link keeps nr 1)',
      fs.statSync(site.file()).ino !== inodeBefore &&
        JSON.parse(fs.readFileSync(link, 'utf8')).nr === 1 &&
        JSON.parse(site.read()).nr === 2,
    );
    const two = JSON.parse(site.read());
    const closedSlug = toClose.slug;
    const hiddenSlug = toHide.slug;
    const openTwo = JSON.parse(fs.readFileSync(path.join(site.data, 'afledt/steder.json'), 'utf8'));
    const seenTwo = JSON.parse(
      fs.readFileSync(path.join(site.data, 'afledt/anmeldt.json'), 'utf8'),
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
    check('cli: udgivet tjek accepts the second file', site.admin(['udgivet', 'tjek']).code === 0);

    const original = site.read();
    const tamper = (change, pattern, label, code = 1) => {
      const file = JSON.parse(original);
      change(file);
      fs.writeFileSync(site.file(), JSON.stringify(file));
      const run = site.admin(['udgivet', 'tjek']);
      check(`cli tamper: ${label}`, run.code === code && pattern.test(run.out), run.out);
      fs.writeFileSync(site.file(), original);
    };
    const flipHex = text => (text[0] === '0' ? '1' : '0') + text.slice(1);
    tamper(
      file => {
        file.blade[4] = file.blade[4].replace('"navn":"', '"navn":"X');
      },
      /117 af 118 steder passer[\s\S]*Sted nr\. 5 passer ikke/,
      'one byte in a leaf drops that place and keeps the rest',
    );
    tamper(
      file => {
        file.hash[7] = flipHex(file.hash[7]);
      },
      /Roden passer ikke/,
      'a changed hash entry refuses the file',
    );
    tamper(
      file => {
        file.rod = flipHex(file.rod);
      },
      /Ed25519-signaturen passer ikke/,
      'a changed rod refuses the file',
    );
    tamper(
      file => {
        const sig = Buffer.from(file.sig.ed25519, 'base64url');
        sig[10] ^= 1;
        file.sig.ed25519 = sig.toString('base64url');
      },
      /Ed25519-signaturen passer ikke/,
      'a changed Ed25519 signature refuses the file',
    );
    tamper(
      file => {
        const sig = Buffer.from(file.sig.mldsa87, 'base64url');
        sig[100] ^= 1;
        file.sig.mldsa87 = sig.toString('base64url');
      },
      /ML-DSA-87-signaturen passer ikke/,
      'a changed ML-DSA-87 signature refuses the file',
    );
    tamper(
      file => {
        file.nr = 1;
      },
      /Ed25519-signaturen passer ikke/,
      'a changed nr refuses the file',
    );
    fs.writeFileSync(site.file(), fs.readFileSync(link));
    const rolled = site.admin(['udgivet', 'tjek']);
    check(
      'cli: an older snapshot put back is flagged',
      rolled.code === 1 && /ældre fil er lagt tilbage/.test(rolled.out),
      rolled.out,
    );
    fs.writeFileSync(site.file(), original);
    fs.rmSync(link);
    const noNode = site.admin(['udgivet', 'tjek'], { STUDIO_NODE: '/findes/ikke/node' });
    check(
      'cli: without Node the ML-DSA-87 check fails closed',
      noNode.code === 1 && /kunne ikke tjekkes/.test(noNode.out),
      noNode.out,
    );

    const count = () => site.sql('SELECT COUNT(*) AS n FROM udgivelse')[0].n;
    const unchanged = () => site.read() === original && count() === 2;
    const someone = places.find(
      place => place.id !== toClose.id && place.id !== toHide.id && place.besog > 0,
    );
    let someoneRev = someone.rev;
    const changed = await publishWith(api, A, team, {
      before: async () => {
        const reply = await api.post(
          'sted-gem',
          { sted: { id: someone.id, rev: someoneRev, web: 'https://example.com/ny' } },
          A,
        );
        someoneRev = reply.json?.sted?.rev ?? someoneRev;
      },
    });
    check(
      'refused: data changed between start and slut is 409 rev',
      refused(changed.finish, 409, 'rev'),
      changed.finish?.text,
    );
    check('refused: nothing written after 409', unchanged());
    const expired = await publishWith(api, A, team, { before: async () => site.advance(121) });
    check(
      'refused: an expired candidate is 409 rev',
      refused(expired.finish, 409, 'rev'),
      expired.finish?.text,
    );
    A = site.renew(memberA);
    const unknownText = message(4, iso(1), 1, 'ab'.repeat(32), '0'.repeat(64));
    const unknown = await api.post(
      'udgiv-slut',
      { nr: 4, rod: 'ab'.repeat(32), ed: team.ed(unknownText), ml: team.ml(unknownText) },
      A,
    );
    check('refused: an unknown candidate is 409 rev', refused(unknown, 409, 'rev'), unknown.text);
    const wrongNr = await publishWith(api, A, team, { nr: 4 });
    check(
      'refused: a wrong nr is 409 rev',
      refused(wrongNr.finish, 409, 'rev'),
      wrongNr.finish?.text,
    );
    const lowNr = await publishWith(api, A, team, { nr: 2 });
    check('refused: an old nr is 409 rev', refused(lowNr.finish, 409, 'rev'), lowNr.finish?.text);
    const afvistBefore = site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n;
    const foreign = await publishWith(api, A, other);
    check(
      'refused: signatures from another team secret are 422',
      refused(foreign.finish, 422, 'ugyldig', 'ed'),
      foreign.finish?.text,
    );
    const onlyEd = await publishWith(api, A, team, { mlBy: other });
    check(
      'refused: only the Ed25519 signature valid is 422 ml',
      refused(onlyEd.finish, 422, 'ugyldig', 'ml'),
      onlyEd.finish?.text,
    );
    const onlyMl = await publishWith(api, A, team, { edBy: other });
    check(
      'refused: only the ML-DSA-87 signature valid is 422 ed',
      refused(onlyMl.finish, 422, 'ugyldig', 'ed'),
      onlyMl.finish?.text,
    );
    const afvistAfter = site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n;
    check(
      'refused: each bad signature writes an afvist line',
      afvistAfter - afvistBefore === 3,
      afvistAfter - afvistBefore,
    );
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
      check(
        `refused: a bad ${field} is 422`,
        refused(await api.post('udgiv-slut', body, A), 422, 'ugyldig', field),
      );
    }
    const staleStart = await api.post('udgiv-start', {}, A);
    site.advance(301);
    const staleText = message(
      staleStart.json.nr,
      iso(staleStart.json.tid),
      1,
      rootHex(staleStart.json.blade),
      staleStart.json.log,
    );
    const stale = await api.post(
      'udgiv-slut',
      {
        nr: staleStart.json.nr,
        rod: rootHex(staleStart.json.blade),
        ed: team.ed(staleText),
        ml: team.ml(staleText),
      },
      A,
    );
    check('refused: a stale Face ID is 403 trin', refused(stale, 403, 'trin'), stale.text);
    A = site.renew(memberA);
    const memberB = site.mint('Test B');
    check(
      'refused: a device without the team key gets 403 laast at start',
      refused(await api.post('udgiv-start', {}, memberB.cookie), 403, 'laast'),
    );
    const lockedFinish = await api.post(
      'udgiv-slut',
      { nr: 3, rod: 'ab'.repeat(32), ed: b64u(Buffer.alloc(64)), ml: b64u(Buffer.alloc(4627)) },
      memberB.cookie,
    );
    check(
      'refused: a device without the team key gets 403 laast at slut',
      refused(lockedFinish, 403, 'laast'),
      lockedFinish.text,
    );
    site.sql('UPDATE passkey SET prf = 0 WHERE id = ?', [memberA.passkey]);
    check(
      'refused: a passkey without PRF gets 403 laast',
      refused(await api.post('udgiv-start', {}, A), 403, 'laast'),
    );
    site.sql('UPDATE passkey SET prf = 1 WHERE id = ?', [memberA.passkey]);
    check('refused: none of the refusals wrote a file or a row', unchanged(), `${count()}`);

    await stop();
    stop = await startServer(port, site, { STUDIO_NODE: '/findes/ikke/node' });
    A = site.renew(memberA);
    const pqBefore = site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n;
    const noNodePublish = await publishWith(api, A, team);
    check(
      'no Node: a valid publish fails closed with 500 server',
      refused(noNodePublish.finish, 500, 'server'),
      noNodePublish.finish?.text,
    );
    const pqLine = site.php('echo json_encode(log_lines(null, 1)[0]);');
    check(
      'no Node: an afvist line with grund pq',
      pqLine?.art === 'afvist' &&
        pqLine.tekst?.grund === 'pq' &&
        site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n === pqBefore + 1,
      JSON.stringify(pqLine),
    );
    check('no Node: nothing written', unchanged());
    await stop();
    stop = await startServer(port, site);
    A = site.renew(memberA);
    site.advance(301);
    const staleFlood = [];
    for (let i = 0; i < 32; i++)
      staleFlood.push(
        await api.post(
          'udgiv-slut',
          { nr: 3, rod: 'ab'.repeat(32), ed: b64u(Buffer.alloc(64)), ml: b64u(Buffer.alloc(4627)) },
          A,
        ),
      );
    check(
      'limits: 32 udgiv-slut posts with a stale Face ID all answer 403 trin',
      staleFlood.every(reply => refused(reply, 403, 'trin')),
      staleFlood.map(reply => reply.status).join(','),
    );
    site.php(
      "db_run('UPDATE session SET trin = ? WHERE h = ?', [now(), lookup('session', $argv[1])]); echo 1;",
      [A],
    );
    const third = await publishWith(api, A, team);
    check(
      'api: after the refusals and a fresh Face ID a publish still works with nr 3',
      third.finish?.status === 200 && third.finish.json.nr === 3,
      third.finish?.text,
    );
    check('cli: udgivet tjek accepts the third file', site.admin(['udgivet', 'tjek']).code === 0);
    const venter = async () => (await api.get('hjem', A)).json?.venter;
    check('pending: 0 right after a publish', (await venter()) === 0);
    const noted = places.find(
      place => ![toClose.id, toHide.id, someone.id].includes(place.id) && place.besog > 0,
    );
    const notedVisit = (await api.get(`sted&id=${noted.id}`, A)).json.sted.besog[0];
    const noteSave = await api.post(
      'besoeg-gem',
      {
        sted: noted.id,
        besoeg: { id: notedVisit.id, rev: notedVisit.rev, note: b64u(crypto.randomBytes(60)) },
      },
      A,
    );
    check('pending: a private note is saved', noteSave.status === 200, noteSave.text);
    check('pending: a note save leaves the count at 0', (await venter()) === 0);
    const renamed = (await api.get(`sted&id=${noted.id}`, A)).json.sted;
    await api.post(
      'sted-gem',
      { sted: { id: noted.id, rev: renamed.rev, navn: `${renamed.navn} Ny` } },
      A,
    );
    check('pending: a name change makes it 1', (await venter()) === 1);
    const fourth = await publishWith(api, A, team);
    check(
      'pending: after the publish it is 0',
      fourth.finish?.status === 200 && (await venter()) === 0,
      fourth.finish?.text,
    );
    A = site.renew(memberA);
    site.advance(1);
    const twinA = await api.post('udgiv-start', {}, A);
    site.advance(1);
    const twinB = await api.post('udgiv-start', {}, A);
    const twinText = message(
      twinA.json.nr,
      iso(twinA.json.tid),
      twinA.json.noegle,
      rootHex(twinA.json.blade),
      twinA.json.log,
    );
    const twinBody = {
      nr: twinA.json.nr,
      rod: rootHex(twinA.json.blade),
      ed: team.ed(twinText),
      ml: team.ml(twinText),
    };
    const twinFirst = await api.post('udgiv-slut', twinBody, A);
    const refusalsBefore = site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n;
    const repeated = await api.post('udgiv-slut', twinBody, A);
    check(
      'repeat: two candidates with one nr, the first publish goes through',
      twinFirst.status === 200 && twinB.json?.nr === twinA.json.nr,
      twinFirst.text,
    );
    check(
      'repeat: a repeated udgiv-slut is 409 rev and writes no refusal line',
      refused(repeated, 409, 'rev') &&
        site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n === refusalsBefore,
      repeated.text,
    );
    const rotated = site.admin(['noegler', 'roter']);
    check('rotation: noegler roter runs', rotated.code === 0, rotated.out);
    const signedHead = site.php(`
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
    const afterRotation = site.admin(['udgivet', 'tjek']);
    check(
      'rotation: udgivet tjek still accepts the file',
      afterRotation.code === 0,
      afterRotation.out,
    );
    A = site.renew(memberA);
    const rowsOf = async () =>
      Object.fromEntries(
        ((await api.get('sikkerhed', A)).json?.tjek ?? []).map(row => [row.id, row]),
      );
    const beforeRewrite = await rowsOf();
    check(
      'sikkerhed: after the rotation the udgivelser and logbog rows are green',
      beforeRewrite.udgivelser?.ok === true && beforeRewrite.logbog?.ok === true,
      JSON.stringify([beforeRewrite.udgivelser, beforeRewrite.logbog]),
    );
    site.php(`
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
      site.admin(['logbog', 'tjek']).code === 0,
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
    const rewritten = site.admin(['udgivet', 'tjek']);
    check(
      'rewrite: a rewritten line 2 fails udgivet tjek',
      rewritten.code === 1 && /Logbogen passer ikke/.test(rewritten.out),
      rewritten.out,
    );
    return { file: site.read(), keys: { nr: 1, ed: team.edPublic, ml: team.mlPublic } };
  } finally {
    await stop();
    fs.rmSync(site.data, { recursive: true, force: true });
  }
}

async function runBrowser(port, fromApi) {
  const site = makeSite('ui');
  const base = `http://localhost:${port}`;
  const errors = [];
  const violations = [];
  const contexts = [];
  let stop = async () => {};
  const browser = await chromium.launch();
  try {
    check('ui: import of 119 places', importPlaces(site).code === 0);
    stop = await startServer(port, site);
    const inviteCode = name =>
      /#invit=([A-Za-z0-9_-]{43})/.exec(site.admin(['inviter', name]).out)?.[1];
    const open = async who => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      contexts.push(context);
      await context.exposeBinding('__publishViolation', (source, value) => violations.push(value));
      await context.addInitScript(() =>
        document.addEventListener('securitypolicyviolation', event =>
          window.__publishViolation(`${event.violatedDirective} ${event.blockedURI}`),
        ),
      );
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(`${who}: ${error.message}`));
      const cdp = await context.newCDPSession(page);
      await cdp.send('WebAuthn.enable');
      await cdp.send('WebAuthn.addVirtualAuthenticator', { options: AUTHENTICATOR });
      return page;
    };
    const join = async (page, code) => {
      await page.goto(`${base}/#invit=${code}`);
      await page.waitForSelector('#invit:not([hidden])', { timeout: 15000 });
      await page.click('#invit-knap');
      await page.waitForSelector('body[data-vis="app"]', { timeout: 30000 });
    };
    const poll = async (read, test, tries = 300) => {
      let last = null;
      for (let attempt = 0; attempt < tries; attempt += 1) {
        last = await read();
        if (test(last)) return last;
        await pause(100);
      }
      return last;
    };
    const stateOf = page =>
      page.evaluate(() =>
        import('/assets/js/core/state.js').then(({ state }) => ({
          locked: state.locked,
          reason: state.lockReason ?? null,
          pending: state.pending,
        })),
      );
    const call = (page, h, body) =>
      page.evaluate(
        ([action, payload]) =>
          fetch(
            `/api.php?h=${action}`,
            payload === null
              ? {}
              : {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload),
                },
          ).then(async response => ({ status: response.status, body: await response.json() })),
        [h, body ?? null],
      );
    const begin = page =>
      page.evaluate(() =>
        import('/assets/js/publish/publish.js').then(module => {
          window.__raw = window.__raw ?? [];
          window.__runs = window.__runs ?? [];
          const raw = module.publishNow();
          window.__raw.push(raw);
          window.__runs.push(
            raw.then(
              value => ({ ok: true, value }),
              error => ({ ok: false, code: error?.code ?? null, name: error?.name ?? null }),
            ),
          );
          return window.__runs.length - 1;
        }),
      );
    const outcome = (page, index) => page.evaluate(at => window.__runs[at], index);
    const sheet = async page => {
      await page.waitForSelector('.udgiv-ark', { timeout: 30000 });
      return page.evaluate(() => ({
        text: document.querySelector('.udgiv-ark').textContent,
        items: [...document.querySelectorAll('.udgiv-ark li')].map(item => item.textContent),
        sheets: document.querySelectorAll('.udgiv-ark').length,
        problem: document.querySelector('.udgiv-ark .besked')?.textContent ?? '',
      }));
    };
    const settle = page =>
      page.waitForSelector('.udgiv-ark', { state: 'detached', timeout: 30000 });
    const confirm = async page => {
      await page.click('.udgiv-ark .knapper .btn:not(.papir)');
      await settle(page);
    };
    const cancel = async page => {
      await page.click('.udgiv-ark .knapper .btn.papir');
      await settle(page);
    };
    const verify = (page, text, keys) =>
      page.evaluate(
        ([fileText, pinned]) =>
          import('/assets/js/publish/publish.js').then(module =>
            module.verifySnapshot(fileText, pinned),
          ),
        [text, keys],
      );
    const fileNr = () => JSON.parse(site.read() ?? '{"nr":0}').nr;
    const edit = async (page, place, change) => {
      const fresh = (await call(page, 'sted?id=' + place.id)).body.sted ?? place;
      return call(page, 'sted-gem', { sted: { id: place.id, rev: fresh.rev, ...change } });
    };

    const pageA = await open('A');
    await join(pageA, inviteCode('Test A'));
    const unlockedA = await poll(
      () => stateOf(pageA),
      state => state.locked === false,
    );
    check(
      'ui: the first device unlocks with the team key',
      unlockedA.locked === false,
      JSON.stringify(unlockedA),
    );
    await pageA.evaluate(() => {
      location.hash = '#hjem';
    });
    const button = pageA.locator('button', { hasText: 'Udgiv nu' });
    await button.waitFor({ timeout: 30000 });
    await button.click();
    const firstSheet = await sheet(pageA);
    check(
      'ui: Hjem "Udgiv nu" opens the sheet as the first publish',
      /Første udgivelse/.test(firstSheet.text),
      firstSheet.text.slice(0, 200),
    );
    check(
      'ui: the first sheet names all 119 places as new',
      firstSheet.items.length === 119 &&
        firstSheet.items.every(item => item.startsWith('Ny på kortet')),
      firstSheet.items.length,
    );
    await confirm(pageA);
    await pageA.waitForFunction(
      () => document.getElementById('toast')?.textContent.includes('Udgivet'),
      null,
      { timeout: 30000 },
    );
    check('ui: the file exists with nr 1', fileNr() === 1);
    const fileOne = site.read();
    const tjekOne = site.admin(['udgivet', 'tjek']);
    check(
      'ui: udgivet tjek accepts the browser-signed file',
      tjekOne.code === 0 && /Alt passer/.test(tjekOne.out),
      tjekOne.out,
    );
    const leaves = site.php('echo json_encode(public_leaves());');
    check(
      'ui: the file leaves equal public_leaves()',
      JSON.stringify(JSON.parse(fileOne).blade) === JSON.stringify(leaves),
    );
    const pinned = (await call(pageA, 'noegler')).body.signatur;
    const verified = await verify(pageA, fileOne, pinned);
    check(
      'ui: verifySnapshot accepts the file',
      verified.ok === true &&
        verified.nr === 1 &&
        verified.faldet.length === 0 &&
        JSON.stringify(verified.blade) === JSON.stringify(leaves),
      JSON.stringify(verified).slice(0, 200),
    );
    const pendingAfter = await poll(
      () => stateOf(pageA),
      state => state.pending === 0,
    );
    check(
      'ui: state.pending is 0 after the publish',
      pendingAfter.pending === 0,
      pendingAfter.pending,
    );

    site.advance(1);
    const places = (await call(pageA, 'steder')).body.steder.filter(place => place.besog > 0);
    const [placeP, placeQ, placeR, placeS, placeT] = places;
    const editP = await edit(pageA, placeP, { by: 'Testby' });
    check(
      'ui: one place changed through the API',
      editP.status === 200,
      JSON.stringify(editP.body),
    );
    const runP = await begin(pageA);
    const sheetP = await sheet(pageA);
    check(
      'ui: the sheet names the changed place',
      sheetP.items.length === 1 &&
        sheetP.items[0].includes(placeP.navn) &&
        sheetP.items[0].startsWith('Ændret'),
      JSON.stringify(sheetP.items),
    );
    await confirm(pageA);
    const doneP = await outcome(pageA, runP);
    check(
      'ui: a second publish has the next nr',
      doneP.ok && doneP.value.nr === 2 && fileNr() === 2,
      JSON.stringify(doneP),
    );

    site.advance(1);
    await edit(pageA, placeQ, { web: 'https://example.com/q' });
    const runCancel = await begin(pageA);
    const sheetQ = await sheet(pageA);
    check(
      'ui: the sheet names the next change',
      sheetQ.items.some(item => item.includes(placeQ.navn)),
      JSON.stringify(sheetQ.items),
    );
    await cancel(pageA);
    const cancelled = await outcome(pageA, runCancel);
    check(
      'ui: a cancelled sheet rejects and publishes nothing',
      cancelled.ok === false && cancelled.code === 'afbrudt' && fileNr() === 2,
      JSON.stringify(cancelled),
    );
    const waiting = await poll(
      () => stateOf(pageA),
      state => state.pending > 0,
    );
    check(
      'ui: state.pending counts what waits after a cancel',
      waiting.pending === 1,
      waiting.pending,
    );

    const runOne = await begin(pageA);
    const sheetOne = await sheet(pageA);
    const runTwo = await begin(pageA);
    const runThree = await begin(pageA);
    const shared = await pageA.evaluate(
      ([b, c]) => window.__raw[b] === window.__raw[c],
      [runTwo, runThree],
    );
    check('ui: calls during a publish share one follow-up', shared === true);
    check('ui: one sheet at a time', sheetOne.sheets === 1);
    await confirm(pageA);
    const doneOne = await outcome(pageA, runOne);
    check(
      'ui: the running publish finishes first',
      doneOne.ok && doneOne.value.nr === 3,
      JSON.stringify(doneOne),
    );
    const doneTwo = await outcome(pageA, runTwo);
    const doneThree = await outcome(pageA, runThree);
    check(
      'ui: the follow-up runs once and stops on an unchanged map without a sheet',
      doneTwo.ok &&
        doneTwo.value.uaendret === true &&
        doneTwo.value.nr === 3 &&
        doneThree.ok &&
        doneThree.value.nr === 3 &&
        fileNr() === 3 &&
        (await pageA.locator('.udgiv-ark, .trin-ark').count()) === 0,
      JSON.stringify([doneTwo, doneThree]),
    );
    const toastSame = await pageA.evaluate(
      () => document.getElementById('toast')?.textContent ?? '',
    );
    check(
      'ui: an unchanged map says so in a toast',
      /Intet nyt at udgive/.test(toastSame),
      toastSame,
    );

    site.advance(1);
    await edit(pageA, placeS, { web: 'https://example.com/s' });
    const runRetry = await begin(pageA);
    await sheet(pageA);
    await edit(pageA, placeR, { web: 'https://example.com/r' });
    await confirm(pageA);
    const sheetRetry = await sheet(pageA);
    check(
      'ui: data changed after start: a new sheet names the change',
      sheetRetry.items.some(item => item.includes(placeR.navn)),
      JSON.stringify(sheetRetry.items),
    );
    await confirm(pageA);
    const doneRetry = await outcome(pageA, runRetry);
    check(
      'ui: the retried publish succeeds',
      doneRetry.ok && doneRetry.value.nr === 4,
      JSON.stringify(doneRetry),
    );
    const fileFour = site.read();

    await edit(pageA, placeT, { web: 'https://example.com/t' });
    site.advance(250);
    const runStale = await begin(pageA);
    await pageA.waitForSelector('.trin-ark, .udgiv-ark', { timeout: 30000 });
    const faceFirst = await pageA.evaluate(
      () => Boolean(document.querySelector('.trin-ark')) && !document.querySelector('.udgiv-ark'),
    );
    check('ui: with a stale Face ID the Face ID sheet comes first', faceFirst);
    if (faceFirst) await pageA.click('.trin-ark .knapper .btn:not(.papir)');
    await sheet(pageA);
    await confirm(pageA);
    const doneStale = await outcome(pageA, runStale);
    check(
      'ui: the publish after the Face ID succeeds',
      doneStale.ok && doneStale.value.nr === 5,
      JSON.stringify(doneStale),
    );

    const fileSix = site.read();
    fs.writeFileSync(site.file(), fileFour);
    const runRollback = await begin(pageA);
    const sheetRollback = await sheet(pageA);
    check(
      'ui: an older snapshot put back is flagged in the sheet',
      /ældre/.test(sheetRollback.problem),
      sheetRollback.problem,
    );
    await cancel(pageA);
    await outcome(pageA, runRollback);
    fs.writeFileSync(site.file(), fileSix);

    const cases = [];
    const sixText = fileSix;
    const mutate = change => {
      const file = JSON.parse(sixText);
      change(file);
      return JSON.stringify(file);
    };
    const flipHex = text => (text[0] === '0' ? '1' : '0') + text.slice(1);
    const flipSig = (text, at) => {
      const bytes = Buffer.from(text, 'base64url');
      bytes[at] ^= 1;
      return bytes.toString('base64url');
    };
    cases.push([
      'one byte in a leaf drops only that place',
      mutate(file => {
        file.blade[3] = file.blade[3].replace('"navn":"', '"navn":"Y');
      }),
      pinned,
      result =>
        result.ok &&
        result.faldet.length === 1 &&
        result.faldet[0] === 3 &&
        result.blade.length === result.antal - 1,
    ]);
    cases.push([
      'a changed hash entry refuses the file',
      mutate(file => {
        file.hash[2] = flipHex(file.hash[2]);
      }),
      pinned,
      result => !result.ok && result.fejl === 'rod',
    ]);
    cases.push([
      'a changed rod refuses the file',
      mutate(file => {
        file.rod = flipHex(file.rod);
      }),
      pinned,
      result => !result.ok && result.fejl === 'ed',
    ]);
    cases.push([
      'a changed Ed25519 signature refuses the file',
      mutate(file => {
        file.sig.ed25519 = flipSig(file.sig.ed25519, 5);
      }),
      pinned,
      result => !result.ok && result.fejl === 'ed',
    ]);
    cases.push([
      'a changed ML-DSA-87 signature refuses the file',
      mutate(file => {
        file.sig.mldsa87 = flipSig(file.sig.mldsa87, 99);
      }),
      pinned,
      result => !result.ok && result.fejl === 'ml',
    ]);
    cases.push([
      'another key number refuses the file',
      sixText,
      { ...pinned, nr: 2 },
      result => !result.ok && result.fejl === 'noegle',
    ]);
    cases.push([
      'a broken file refuses',
      '{"v":1',
      pinned,
      result => !result.ok && result.fejl === 'format',
    ]);
    if (fromApi) {
      cases.push([
        'another team key refuses the file',
        sixText,
        fromApi.keys,
        result => !result.ok && result.fejl === 'noegle',
      ]);
      cases.push([
        'a pinned page refuses a good file under keys other than its own',
        fromApi.file,
        fromApi.keys,
        result => !result.ok && result.fejl === 'noegle',
      ]);
    }
    for (const [label, text, keys, test] of cases) {
      const result = await verify(pageA, text, keys);
      check(
        `verifySnapshot: ${label}`,
        test(result),
        JSON.stringify({ ...result, blade: result.blade?.length }),
      );
    }
    if (fromApi) {
      const looseContext = await browser.newContext();
      contexts.push(looseContext);
      const loose = await looseContext.newPage();
      await loose.goto(base);
      const nodeSigned = await verify(loose, fromApi.file, fromApi.keys);
      check(
        'verifySnapshot: a server-written, Node-signed file verifies where no pin is held',
        nodeSigned.ok && nodeSigned.nr === 5 && nodeSigned.faldet.length === 0,
        JSON.stringify({ ...nodeSigned, blade: nodeSigned.blade?.length }),
      );
      await loose.close();
    }

    const pageB = await open('B');
    await join(pageB, inviteCode('Test B'));
    const waitingB = await poll(
      () => stateOf(pageB),
      state => state.reason === 'venter',
    );
    check(
      'ui: a second device waits for the team key',
      waitingB.reason === 'venter',
      JSON.stringify(waitingB),
    );
    const runB = await begin(pageB);
    const lockedB = await outcome(pageB, runB);
    check(
      'ui: without the team key publishNow leaves the changes waiting',
      lockedB.ok === false && lockedB.code === 'laast' && lockedB.name === 'LockedError',
      JSON.stringify(lockedB),
    );
    const toastB = await pageB.evaluate(() => document.getElementById('toast')?.textContent ?? '');
    check('ui: and says so', /venter på at blive udgivet/.test(toastB), toastB);
    check('ui: nothing published from the waiting device', fileNr() === 5);

    const finalCheck = site.admin(['udgivet', 'tjek']);
    check('ui: udgivet tjek accepts the last file', finalCheck.code === 0, finalCheck.out);
    check('ui: no page errors', errors.length === 0, errors.join(' | '));
    check('ui: no content policy violations', violations.length === 0, violations.join(' | '));
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    await browser.close();
    await stop();
    fs.rmSync(site.data, { recursive: true, force: true });
  }
}

const RESUME_ACTIONS = `<?php
declare(strict_types=1);
return [
    'test-trin' => ['method' => 'POST', 'needs' => 'session', 'limit' => null, 'run' => static function (array $b, ?array $s): array {
        tx(static function () use ($s): void {
            stepup_mark();
            log_append('trin', $s['medlem'], ['passkey' => $s['passkey']]);
        });
        return [];
    }],
];
`;

async function resumeIn(engine, launcher, port) {
  const site = makeSite(`resume-${engine}`);
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-publish-resume-site-'));
  for (const part of ['public', 'app']) {
    fs.cpSync(path.join(build, part), path.join(copy, part), {
      recursive: true,
      filter: source => !path.basename(source).startsWith('._'),
    });
  }
  fs.writeFileSync(path.join(copy, 'app/actions/zz-test.php'), RESUME_ACTIONS);
  check(`resume ${engine}: import of 119 places`, importPlaces(site).code === 0);
  const server = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(copy, 'public'),
      path.join(ROOT, 'tests/support/studio-router.php'),
    ],
    {
      env: { ...site.env, STUDIO_PORT: String(port), PHP_CLI_SERVER_WORKERS: '4' },
      stdio: 'ignore',
      detached: true,
    },
  );
  for (let attempt = 0; attempt < 100 && !(await portOpen(port)); attempt += 1) await pause(100);
  const base = `http://localhost:${port}`;
  const api = client(port);
  const browser = await launcher.launch();
  try {
    const member = site.mint('Test A');
    const other = site.mint('Test B');
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addCookies([{ name: 'studio', value: member.cookie, url: base }]);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/`);
    await page.waitForSelector('body[data-vis="app"]', { timeout: 20000 });
    const unlocked = await page.evaluate(async () => {
      const keys = await import('/assets/js/keys/e2e-keys.js');
      const apiClient = await import('/assets/js/core/api-client.js');
      window.__steps = 0;
      apiClient.onStepUp(async () => {
        await apiClient.post('test-trin');
        window.__steps += 1;
        return true;
      });
      window.__sheets = 0;
      new MutationObserver(records => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (
              node instanceof Element &&
              (node.matches('.udgiv-ark') || node.querySelector('.udgiv-ark'))
            ) {
              window.__sheets += 1;
            }
          }
        }
      }).observe(document.body, { childList: true, subtree: true });
      return keys.unlock(new Uint8Array(32).fill(7));
    });
    check(`resume ${engine}: the device unlocks`, unlocked === true);
    const begin = () =>
      page.evaluate(() =>
        import('/assets/js/publish/publish.js').then(module => {
          window.__done = window.__done ?? [];
          const index = window.__done.length;
          window.__done.push(null);
          module.publishNow().then(
            value => (window.__done[index] = { ok: true, value }),
            error => (window.__done[index] = { ok: false, code: error?.code ?? null }),
          );
          return index;
        }),
      );
    const confirmSheet = async () => {
      await page.waitForSelector('.udgiv-ark', { timeout: 30000 });
      await page.click('.udgiv-ark .knapper .btn:not(.papir)');
      await page.waitForSelector('.udgiv-ark', { state: 'detached', timeout: 30000 });
    };
    const settle = async index => {
      for (let attempt = 0; attempt < 300; attempt += 1) {
        const now = await page.evaluate(
          at => ({
            done: window.__done[at],
            sheet: Boolean(document.querySelector('.udgiv-ark')),
            sheets: window.__sheets,
            steps: window.__steps,
          }),
          index,
        );
        if (now.done) return now;
        if (now.sheet) {
          await page.click('.udgiv-ark .knapper .btn.papir');
          await page.waitForSelector('.udgiv-ark', { state: 'detached', timeout: 30000 });
        }
        await pause(100);
      }
      return { done: null };
    };
    const places = ((await api.get('steder', member.cookie)).json?.steder ?? []).filter(
      place => place.besog > 0,
    );
    const edit = async (place, web) => {
      const fresh = (await api.get(`sted&id=${place.id}`, member.cookie)).json?.sted ?? place;
      return api.post('sted-gem', { sted: { id: place.id, rev: fresh.rev, web } }, member.cookie);
    };
    const first = await begin();
    await confirmSheet();
    const firstDone = await settle(first);
    check(
      `resume ${engine}: the first publish goes through`,
      firstDone.done?.ok === true,
      JSON.stringify(firstDone),
    );

    const editA = await edit(places[0], 'https://example.com/a');
    const sheetsA = await page.evaluate(() => window.__sheets);
    const runA = await begin();
    await page.waitForSelector('.udgiv-ark', { timeout: 30000 });
    site.advance(301);
    await page.click('.udgiv-ark .knapper .btn:not(.papir)');
    const doneA = await settle(runA);
    check(
      `resume ${engine}: start, sheet, Face ID stale at the tap, step-up, slut: published with one tap`,
      editA.status === 200 &&
        doneA.done?.ok === true &&
        doneA.done.value?.nr === 2 &&
        doneA.sheets - sheetsA === 1 &&
        doneA.steps === 1 &&
        JSON.parse(site.read() ?? '{}').nr === 2,
      JSON.stringify({ edit: editA.status, ...doneA, sheetsA }),
    );

    const editB = await edit(places[1], 'https://example.com/b');
    const sheetsB = await page.evaluate(() => window.__sheets);
    const runB = await begin();
    await page.waitForSelector('.udgiv-ark', { timeout: 30000 });
    const lineB = await api.post('ud', {}, other.cookie);
    await page.click('.udgiv-ark .knapper .btn:not(.papir)');
    const doneB = await settle(runB);
    check(
      `resume ${engine}: a Logbog line from another session while the sheet is open: published with one tap`,
      editB.status === 200 &&
        lineB.status === 200 &&
        doneB.done?.ok === true &&
        doneB.done.value?.nr === 3 &&
        doneB.sheets - sheetsB === 1 &&
        site.admin(['udgivet', 'tjek']).code === 0,
      JSON.stringify({ edit: editB.status, line: lineB.status, ...doneB, sheetsB }),
    );
    check(`resume ${engine}: no page errors`, errors.length === 0, errors.join(' | '));
    await context.close();
  } finally {
    await browser.close();
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {}
    for (let attempt = 0; attempt < 50 && (await portOpen(port)); attempt += 1) await pause(100);
    if (await portOpen(port)) {
      try {
        process.kill(-server.pid, 'SIGKILL');
      } catch {}
    }
    fs.rmSync(copy, { recursive: true, force: true });
    fs.rmSync(site.data, { recursive: true, force: true });
  }
}

async function main() {
  const port =
    Number(process.env.STUDIO_PORT ?? /dist-(\d+)$/.exec(buildName)?.[1] ?? 0) ||
    (await freePort());
  if (!fs.existsSync(path.join(appFolder, 'start.php'))) {
    console.log(`no build in ${buildName}`);
    console.log('ok 0, fail 1');
    process.exit(1);
  }
  if (await portOpen(port)) {
    console.log(`port ${port} is busy`);
    console.log('ok 0, fail 1');
    process.exit(1);
  }
  let fromApi = null;
  try {
    fromApi = await runApi(port);
  } catch (error) {
    check('api: no exception', false, error?.stack ?? error);
  }
  try {
    await runBrowser(port, fromApi);
  } catch (error) {
    check('browser: no exception', false, error?.stack ?? error);
  }
  for (const [engine, launcher] of [
    ['chromium', chromium],
    ['webkit', webkit],
  ]) {
    try {
      await resumeIn(engine, launcher, port);
    } catch (error) {
      check(`resume ${engine}: no exception`, false, error?.stack ?? error);
    }
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
}

main();
