import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '../support/browsers.mjs';
import { ROOT } from '../support/paths.mjs';

const build = path.resolve(ROOT, process.env.STUDIO_BUILD || 'studio/dist');
let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : `: ${String(detail).slice(0, 300)}`}`);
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

function portOpen(port) {
  return new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function capture() {
  const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  const view = value => {
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (ArrayBuffer.isView(value))
      return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return null;
  };
  const send = (kind, value) => {
    const bytes = view(value);
    if (bytes && bytes.length >= 16) window.__e2eTest(kind, hex(bytes));
  };
  const fromB64u = text =>
    Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), char =>
      char.charCodeAt(0),
    );
  const container = navigator.credentials;
  if (container) {
    const grab = credential => {
      const first = credential?.getClientExtensionResults?.()?.prf?.results?.first;
      if (first) send('prf', first);
      return credential;
    };
    const create = container.create.bind(container);
    const get = container.get.bind(container);
    container.create = options => create(options).then(grab);
    container.get = options => {
      window.__e2eTest('get', '');
      return get(options).then(grab);
    };
  }
  const random = Crypto.prototype.getRandomValues;
  Crypto.prototype.getRandomValues = function (array) {
    const out = random.call(this, array);
    if (array.byteLength >= 32) send('random', array);
    return out;
  };
  const subtle = SubtleCrypto.prototype;
  for (const [name, kind] of [
    ['deriveBits', 'derive'],
    ['decrypt', 'decrypt'],
    ['decapsulateBits', 'derive'],
  ]) {
    const original = subtle[name];
    if (typeof original !== 'function') continue;
    subtle[name] = function (...args) {
      return original.apply(this, args).then(out => {
        send(kind, out);
        return out;
      });
    };
  }
  const encapsulate = subtle.encapsulateBits;
  if (typeof encapsulate === 'function') {
    subtle.encapsulateBits = function (...args) {
      return encapsulate.apply(this, args).then(out => {
        send('derive', out.sharedKey);
        return out;
      });
    };
  }
  const importKey = subtle.importKey;
  subtle.importKey = function (format, data, algorithm, ...rest) {
    const bytes = view(data);
    const name = typeof algorithm === 'string' ? algorithm : algorithm?.name;
    if (bytes && format === 'pkcs8') send('import', bytes.subarray(16));
    if (bytes && (format === 'raw-seed' || (format === 'raw' && name === 'HKDF')))
      send('import', bytes);
    return importKey.call(this, format, data, algorithm, ...rest);
  };
  const exportKey = subtle.exportKey;
  subtle.exportKey = function (format, key) {
    return exportKey.call(this, format, key).then(out => {
      if (format === 'jwk' && out?.d) send('export', fromB64u(out.d));
      if (['pkcs8', 'raw-seed', 'raw-private'].includes(format)) send('export', out);
      return out;
    });
  };
  document.addEventListener('securitypolicyviolation', event =>
    window.__e2eTest('violation', `${event.violatedDirective} ${event.blockedURI}`),
  );
}

async function main() {
  const ref = await import(
    pathToFileURL(path.join(ROOT, 'tests/support/studio-e2e-reference.mjs')).href
  );
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-e2e-site-'));
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-e2e-data-'));
  for (const part of ['public', 'app']) {
    fs.cpSync(path.join(build, part), path.join(site, part), {
      recursive: true,
      filter: source => !path.basename(source).startsWith('._'),
    });
  }
  const port = Number(process.argv[2]) || (await freePort());
  if (await portOpen(port)) {
    console.log(`port ${port} is busy`);
    console.log('ok 0, fail 1');
    process.exit(1);
  }
  const server = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(site, 'public'),
      path.join(ROOT, 'tests/support/studio-router.php'),
    ],
    {
      env: {
        ...process.env,
        STUDIO_DATA: data,
        STUDIO_PORT: String(port),
        PHP_CLI_SERVER_WORKERS: '4',
      },
      stdio: 'ignore',
      detached: true,
    },
  );
  for (let attempt = 0; attempt < 100 && !(await portOpen(port)); attempt += 1) await pause(100);
  const base = `http://localhost:${port}`;
  let offset = 0;
  const advance = seconds => {
    offset += seconds;
    fs.writeFileSync(path.join(data, 'test-offset'), String(offset));
  };
  const cli = (...args) => {
    const run = spawnSync('php', [path.join(site, 'app/studio_admin.php'), ...args], {
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, STUDIO_DATA: data, STUDIO_TEST: '1' },
    });
    return { code: run.status, out: run.stdout ?? '' };
  };
  const inviteCode = (...args) => /#invit=([A-Za-z0-9_-]{43})/.exec(cli(...args).out)?.[1];
  const php = (code, ...args) =>
    spawnSync(
      'php',
      ['-r', 'require getenv("STUDIO_APP") . "/start.php"; ' + code, '--', ...args],
      {
        encoding: 'utf8',
        env: { ...process.env, STUDIO_DATA: data, STUDIO_APP: path.join(site, 'app') },
      },
    ).stdout ?? '';

  const record = {
    bodies: [],
    captured: [],
    gets: { A: 0, B: 0, C: 0 },
    errors: [],
    violations: [],
  };
  const browser = await chromium.launch();
  const contexts = [];
  const open = async (who, options = AUTHENTICATOR) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    contexts.push(context);
    await context.exposeBinding('__e2eTest', (source, kind, value) => {
      if (kind === 'get') record.gets[who] += 1;
      else if (kind === 'violation') record.violations.push(value);
      else record.captured.push({ who, kind, hex: value });
    });
    await context.addInitScript(capture);
    const page = await context.newPage();
    page.on('request', request => {
      record.bodies.push({ who, url: request.url(), body: request.postData() ?? '' });
    });
    page.on('pageerror', error =>
      record.errors.push(`${who}: ${error.message} ${error.stack ?? ''}`),
    );
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options });
    return page;
  };
  const join = async (page, code) => {
    await page.goto(`${base}/#invit=${code}`);
    await page.waitForSelector('#invit:not([hidden])', { timeout: 10000 });
    await page.click('#invit-knap');
    await page.waitForSelector('body[data-vis="app"]', { timeout: 20000 });
  };
  const stateOf = page =>
    page.evaluate(() =>
      import('/assets/js/core/state.js').then(({ state }) => ({
        locked: state.locked,
        reason: state.lockReason ?? null,
      })),
    );
  const waitState = async (page, test) => {
    let last = null;
    for (let attempt = 0; attempt < 150; attempt += 1) {
      last = await stateOf(page);
      if (test(last)) return last;
      await pause(100);
    }
    return last;
  };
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
  const keys = (page, fn, arg) =>
    page.evaluate(`(async () => {
      const m = window.__e2eModules ?? (window.__e2eModules = {
        keys: await import('/assets/js/keys/e2e-keys.js'),
        wrap: await import('/assets/js/keys/hybrid-wrap.js'),
        pq: await import('/assets/js/keys/post-quantum.js'),
        b64: await import('/assets/js/core/base64url.js'),
        api: await import('/assets/js/core/api-client.js'),
      });
      return (${fn.toString()})(m, ${JSON.stringify(arg ?? null)});
    })()`);
  const faceId = async page => {
    await page.waitForSelector('.trin-ark', { timeout: 10000 });
    await page.click('.trin-ark .knapper .btn:not(.papir)');
  };
  const sent = (who, h) =>
    record.bodies.filter(item => item.who === who && new URL(item.url).searchParams.get('h') === h);
  const lastBody = (who, h) => JSON.parse(sent(who, h).at(-1)?.body || '{}');
  const buf = text => Buffer.from(text, 'base64url');

  try {
    await run({
      ref,
      open,
      join,
      cli,
      inviteCode,
      php,
      advance,
      stateOf,
      waitState,
      call,
      keys,
      faceId,
      sent,
      lastBody,
      buf,
      record,
      data,
    });
  } catch (error) {
    check('no exception', false, error?.stack ?? error);
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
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
    fs.rmSync(site, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
}

async function run(t) {
  const { ref, call, keys, faceId, sent, lastBody, buf, record } = t;
  const throws = fn => {
    try {
      fn();
      return false;
    } catch {
      return true;
    }
  };
  const attempt = fn => {
    try {
      return fn();
    } catch {
      return null;
    }
  };
  const marker = `hemmelig-kladde-${randomBytes(6).toString('hex')}`;
  const noteMarker = `hemmelig-note-${randomBytes(6).toString('hex')}`;
  const draftId = randomBytes(16).toString('hex');
  const draftValue = {
    id: draftId,
    trin: 2,
    sted: { ny: { navn: 'Testbageriet', by: 'Testby' } },
    detaljer: { note: marker },
  };

  const codeA = t.inviteCode('inviter', 'Test A');
  const codeB = t.inviteCode('inviter', 'Test B');
  check('cli: two invites', codeA && codeB);
  const pA = await t.open('A');
  await t.join(pA, codeA);
  const stateA = await t.waitState(pA, state => state.locked === false);
  check('first device: unlocks after registering', stateA.locked === false, JSON.stringify(stateA));
  check('first device: stores its device keys', sent('A', 'noegler-gem').length === 1);
  check('first device: makes the team key', sent('A', 'hold-opret').length === 1);
  check('engine: native in Chromium', (await keys(pA, m => m.pq.engine())) === 'native');
  const meA = (await call(pA, 'mig')).body;
  const passkeyA = meA.passkey?.id;
  const keysA = (await call(pA, 'noegler')).body;
  check(
    'noegler: team key 1 with its public keys',
    keysA.hold_nr === 1 && keysA.signatur?.nr === 1 && keysA.min?.hold_nr === 1,
    JSON.stringify(keysA).slice(0, 200),
  );

  const saved = await keys(
    pA,
    async (m, input) => {
      const boks = await m.keys.sealDraft(input.id, input.value);
      const reply = await m.api.post('kladde-gem', { id: input.id, rev: 0, boks });
      return { boks, rev: reply.rev };
    },
    { id: draftId, value: draftValue },
  );
  check('draft: saved with rev 1', saved.rev === 1);

  const pB = await t.open('B');
  await t.join(pB, codeB);
  const stateB = await t.waitState(pB, state => state.reason === 'venter');
  check(
    'second device: waits for access',
    stateB.locked === true && stateB.reason === 'venter',
    JSON.stringify(stateB),
  );
  check(
    'second device: stores keys, no team key of its own',
    sent('B', 'noegler-gem').length === 1 && sent('B', 'hold-opret').length === 0,
  );
  const passkeyB = (await call(pB, 'mig')).body.passkey?.id;
  const draftsWaiting = await call(pB, 'kladder');
  check(
    'second device: kladder is 403 laast before the grant',
    draftsWaiting.status === 403 && draftsWaiting.body.fejl === 'laast',
  );
  const lockedSeal = await keys(pB, m =>
    m.keys.sealDraft('0'.repeat(32), {}).then(
      () => 'sealed',
      error => `${error.code} ${error.reason}`,
    ),
  );
  check(
    'second device: sealDraft refuses while waiting',
    lockedSeal === 'laast venter',
    lockedSeal,
  );

  const pending = await keys(pA, m => m.keys.pendingGrants());
  check(
    'mangler: the second device shows up',
    pending.length === 1 && pending[0].passkey === passkeyB && pending[0].navn === 'Test B',
    JSON.stringify(pending),
  );
  check(
    'mangler: carries the public halves',
    (await call(pA, 'noegler')).body.mangler?.[0]?.k?.length === 2091,
  );
  await pA.evaluate(() =>
    import('/assets/js/core/shell.js').then(shell => shell.navigate('#hjem')),
  );
  const grantButton = pA.locator('button:has-text("Giv adgang")');
  await grantButton.waitFor({ timeout: 10000 });
  check(
    'Hjem: names the member and the device',
    (await pA.locator('li:has(button:has-text("Giv adgang"))').textContent()).includes('Test B'),
  );
  const getsBefore = record.gets.A;
  const packsBefore = sent('A', 'hold-pak').length;
  await grantButton.click();
  await pA.waitForSelector('.trin-ark', { timeout: 10000 });
  check(
    'grant: asks for Face ID before anything is sent',
    sent('A', 'hold-pak').length === packsBefore,
  );
  const packed = pA.waitForResponse(response => response.url().includes('h=hold-pak'), {
    timeout: 20000,
  });
  await faceId(pA);
  const packResponse = await packed;
  check('grant: hold-pak accepted', packResponse.status() === 200, packResponse.status());
  check(
    'grant: exactly one fresh Face ID',
    record.gets.A === getsBefore + 1,
    record.gets.A - getsBefore,
  );
  const order = record.bodies
    .filter(item => item.who === 'A')
    .map(item => new URL(item.url).searchParams.get('h'));
  check(
    'grant: the step-up comes before the wrap',
    order.lastIndexOf('trin-slut') < order.lastIndexOf('hold-pak'),
  );
  await pA
    .waitForSelector('#toast:has-text("Test B har fået adgang")', { timeout: 5000 })
    .catch(() => {});
  check(
    'grant: Hjem says it is done',
    (await pA.locator('#toast').textContent()).includes('Test B'),
  );
  check('mangler: empty after the grant', (await call(pA, 'noegler')).body.mangler?.length === 0);

  await pB.locator('button:has-text("Lås op")').click();
  await faceId(pB);
  const openedB = await t.waitState(pB, state => state.locked === false);
  check(
    'second device: one Face ID unlocks it after the grant',
    openedB.locked === false,
    JSON.stringify(openedB),
  );
  const readByB = await keys(
    pB,
    async (m, id) => {
      const { kladder } = await m.api.get('kladder');
      const row = kladder.find(item => item.id === id);
      return row ? m.keys.openDraft(id, row.boks) : null;
    },
    draftId,
  );
  check(
    'second device: opens the draft the first wrote',
    JSON.stringify(readByB) === JSON.stringify(draftValue),
    JSON.stringify(readByB),
  );

  const creation = lastBody('A', 'hold-opret');
  const noeglerA = lastBody('A', 'noegler-gem');
  const noeglerB = lastBody('B', 'noegler-gem');
  const grantBody = lastBody('A', 'hold-pak');
  const captured = (who, kind, size) =>
    [
      ...new Set(
        record.captured
          .filter(
            item =>
              item.who === who && item.kind === kind && (!size || item.hex.length === size * 2),
          )
          .map(item => item.hex),
      ),
    ].map(hex => Buffer.from(hex, 'hex'));
  const prfA = captured('A', 'prf');
  const prfB = captured('B', 'prf');
  check('capture: PRF bytes seen on both devices', prfA.length >= 1 && prfB.length >= 1);
  const teamSecret = captured('A', 'random', 32).find(candidate =>
    ref
      .edPublic(ref.hkdf('sha256', candidate, 'bmo-studio/v1/sign-ed25519'))
      .equals(buf(creation.ed ?? '')),
  );
  check(
    'reference: the Ed25519 key comes from a team secret made in the page',
    Boolean(teamSecret),
  );
  const secretSeen = teamSecret ?? Buffer.alloc(32);
  const team = ref.teamKeys(secretSeen);
  check('reference: same Ed25519 public key', team.edPublic.equals(buf(creation.ed ?? '')));
  check('reference: same ML-DSA-87 public key', team.mlPublic.equals(buf(creation.ml ?? '')));
  const bundleA =
    attempt(() => ref.openSk(ref.deviceKey(prfA[0]), passkeyA, buf(noeglerA.sk))) ??
    Buffer.alloc(96);
  const bundleB =
    attempt(() => ref.openSk(ref.deviceKey(prfB[0]), passkeyB, buf(noeglerB.sk))) ??
    Buffer.alloc(96);
  check(
    'reference: the sk envelope opens and holds the posted public halves',
    ref.bundlePublic(bundleA).x.equals(buf(noeglerA.x)) &&
      ref.bundlePublic(bundleA).k.equals(buf(noeglerA.k)) &&
      ref.bundlePublic(bundleB).k.equals(buf(noeglerB.k)),
  );
  check(
    'reference: a changed sk byte fails',
    throws(() => {
      const box = buf(noeglerA.sk);
      box[60] ^= 1;
      ref.openSk(ref.deviceKey(prfA[0]), passkeyA, box);
    }),
  );
  check(
    'reference: the first device own wrap opens',
    attempt(() => ref.unwrap(buf(creation.hold), bundleA, ref.aad.hold(1, passkeyA)))?.equals(
      secretSeen,
    ) === true,
  );
  const grantWrap = buf(grantBody.pakker?.[0]?.hold ?? '');
  check(
    'reference: the browser wrap for the second device opens in Node',
    attempt(() => ref.unwrap(grantWrap, bundleB, ref.aad.hold(1, passkeyB)))?.equals(secretSeen) ===
      true,
  );
  check(
    'wrap: under another passkey id fails',
    throws(() => ref.unwrap(grantWrap, bundleB, ref.aad.hold(1, passkeyA))),
  );
  check(
    'wrap: under another hold_nr fails',
    throws(() => ref.unwrap(grantWrap, bundleB, ref.aad.hold(2, passkeyB))),
  );
  check(
    'wrap: a changed byte fails',
    throws(() => {
      const box = Buffer.from(grantWrap);
      box[700] ^= 1;
      ref.unwrap(box, bundleB, ref.aad.hold(1, passkeyB));
    }),
  );
  check(
    'reference: the browser draft opens in Node',
    JSON.stringify(
      attempt(() => ref.openValue('kladde', team.draftKey, draftId, buf(saved.boks))),
    ) === JSON.stringify(draftValue),
  );

  const otherId = randomBytes(16).toString('hex');
  const nodeDraft = ref
    .sealValue('kladde', team.draftKey, otherId, 1, { fra: 'node', tal: 7 })
    .toString('base64url');
  const flips = await keys(
    pA,
    async (m, input) => {
      const attempt = promise =>
        promise.then(
          () => 'opened',
          () => 'refused',
        );
      const { decode, encode } = m.b64;
      const changed = (text, at, value) => {
        const box = decode(text);
        box[at] = value ?? box[at] ^ 1;
        return encode(box);
      };
      const note = await m.keys.sealNote(input.id, input.note);
      return {
        node: await m.keys.openDraft(input.otherId, input.nodeDraft),
        otherId: await attempt(m.keys.openDraft(input.otherId, input.boks)),
        flipped: await attempt(m.keys.openDraft(input.id, changed(input.boks, 40))),
        holdNr: await attempt(m.keys.openDraft(input.id, changed(input.boks, 1, 2))),
        note,
        noteBack: await m.keys.openNote(input.otherId, input.nodeNote),
        noteAsDraft: await attempt(m.keys.openDraft(input.id, note)),
      };
    },
    {
      id: draftId,
      otherId,
      boks: saved.boks,
      nodeDraft,
      note: noteMarker,
      nodeNote: ref.sealValue('note', team.draftKey, otherId, 1, 'fra node').toString('base64url'),
    },
  );
  check(
    'Node draft opens in the browser',
    JSON.stringify(flips.node) === '{"fra":"node","tal":7}',
    JSON.stringify(flips.node),
  );
  check('draft: opened under another draft id fails', flips.otherId === 'refused');
  check('draft: a changed envelope byte fails', flips.flipped === 'refused');
  check('draft: another hold_nr fails', flips.holdNr === 'refused');
  check('note: a note is not a draft', flips.noteAsDraft === 'refused');
  check(
    'note: browser note opens in Node',
    attempt(() => ref.openValue('note', team.draftKey, draftId, buf(flips.note))) === noteMarker,
  );
  check('note: Node note opens in the browser', flips.noteBack === 'fra node');

  const nodeBundle = randomBytes(96);
  const nodePublic = ref.bundlePublic(nodeBundle);
  const secret = randomBytes(32);
  const passing = await keys(
    pA,
    async (m, input) => {
      const { decode, encode } = m.b64;
      const out = encode(
        await m.wrap.wrap(
          decode(input.secret),
          { x: decode(input.x), k: decode(input.k) },
          input.aad,
        ),
      );
      const back = encode(
        await m.wrap.unwrap(decode(input.envelope), decode(input.bundle), input.aad),
      );
      const other = await m.wrap
        .unwrap(decode(input.envelope), decode(input.bundle), `${input.aad}x`)
        .then(
          () => 'opened',
          () => 'refused',
        );
      return { out, back, other };
    },
    {
      secret: secret.toString('base64url'),
      x: nodePublic.x.toString('base64url'),
      k: nodePublic.k.toString('base64url'),
      bundle: nodeBundle.toString('base64url'),
      aad: ref.aad.backup('studio-test.bmo'),
      envelope: ref
        .wrap(secret, nodePublic, ref.aad.backup('studio-test.bmo'))
        .toString('base64url'),
    },
  );
  check(
    'wrap: browser wrap opens in Node',
    attempt(() =>
      ref.unwrap(buf(passing.out), nodeBundle, ref.aad.backup('studio-test.bmo')),
    )?.equals(secret) === true,
  );
  check('wrap: Node wrap opens in the browser', buf(passing.back).equals(secret));
  check('wrap: the browser refuses other associated data', passing.other === 'refused');

  const kemSeed = randomBytes(64);
  const mlSeedVector = Buffer.from(
    '47c1e94a1273fa43176e62328bf68d6e66a43862705a7eed3562cdac2f979e7b',
    'hex',
  );
  const message = 'bmo-studio/v1/udgivet\n1\n2026-12-04T00:00:00Z\n1\n00\n00';
  const pq = await keys(
    pA,
    async (m, input) => {
      const { decode, encode } = m.b64;
      const signer = m.keys.signers();
      const nodeSigned = await m.pq.dsaVerify(
        decode(input.mlPublic),
        input.message,
        decode(input.nodeSignature),
      );
      return {
        kem: encode(await m.pq.kemPublicKey(decode(input.kemSeed))),
        vector: encode(await m.pq.dsaPublicKey(decode(input.mlSeed))),
        key: signer.key,
        ed: encode(await signer.ed(input.message)),
        ml: encode(await signer.ml(input.message)),
        nodeSigned,
      };
    },
    {
      kemSeed: kemSeed.toString('base64url'),
      mlSeed: mlSeedVector.toString('base64url'),
      message,
      mlPublic: team.mlPublic.toString('base64url'),
      nodeSignature: ref.dsaSign(team.mlSeed, message).toString('base64url'),
    },
  );
  check(
    'post-quantum: the same seed gives the same ML-KEM public key as Node',
    buf(pq.kem).equals(ref.kemPublic(kemSeed)),
  );
  check(
    'vector: ML-DSA-87 public key from the seed in the browser',
    createHash('sha256').update(buf(pq.vector)).digest('hex') ===
      '23d66017b61e3ae0e8ff37b301585211378358458750dd7a1202b4690473e80f',
  );
  const vector = ref.teamKeys(Buffer.alloc(32, 9));
  check(
    'vector: draft key and seeds',
    vector.draftKey.toString('hex') ===
      '885f4328900f95412a33b459be44676c32327da0225859e142f669aa5d277866' &&
      vector.edSeed.toString('hex') ===
        'a2d55bc0c205191fb58c3726fbb6e17206695be78316c33f6a3ae5e83b2cacf2' &&
      vector.mlSeed.equals(mlSeedVector),
  );
  check(
    'vector: Ed25519 public key',
    vector.edPublic.toString('base64url') === 'Yhe-ihcSUI2HlWWDvjZCwEf2GAdtOeY8985tjTettco',
  );
  check('signers: key number 1', pq.key === 1);
  check(
    'signers: Ed25519 signature verifies in Node',
    ref.edVerify(team.edPublic, message, buf(pq.ed)),
  );
  check(
    'signers: ML-DSA-87 signature verifies in Node',
    buf(pq.ml).length === 4627 && ref.dsaVerify(team.mlPublic, message, buf(pq.ml)),
  );
  check('post-quantum: a Node ML-DSA-87 signature verifies in the browser', pq.nodeSigned === true);

  const again = await call(pA, 'noegler-gem', noeglerA);
  check(
    'noegler-gem twice is 409 optaget',
    again.status === 409 && again.body.fejl === 'optaget',
    JSON.stringify(again),
  );
  const createAgain = await call(pA, 'hold-opret', creation);
  check(
    'hold-opret twice is 409 optaget',
    createAgain.status === 409 && createAgain.body.fejl === 'optaget',
    JSON.stringify(createAgain),
  );
  t.advance(301);
  const stale = await call(pA, 'hold-pak', grantBody);
  check(
    'hold-pak with a stale Face ID is 403 trin',
    stale.status === 403 && stale.body.fejl === 'trin',
    JSON.stringify(stale),
  );
  const stepped = pA.evaluate(() =>
    import('/assets/js/keys/sign-in.js').then(signIn => signIn.stepUp()),
  );
  await faceId(pA);
  check('step-up: passes', (await stepped) === true);
  await t.waitState(pA, state => state.locked === false);
  const wrongNr = await call(pA, 'hold-pak', { ...grantBody, hold_nr: 2 });
  check(
    'hold-pak with another hold_nr is 409 rev',
    wrongNr.status === 409 && wrongNr.body.fejl === 'rev',
    JSON.stringify(wrongNr),
  );
  const twice = await call(pA, 'hold-pak', grantBody);
  check(
    'hold-pak for a device that has the key is 409 optaget',
    twice.status === 409 && twice.body.fejl === 'optaget',
    JSON.stringify(twice),
  );
  const unknown = await call(pA, 'hold-pak', {
    hold_nr: 1,
    pakker: [{ passkey: 'f'.repeat(16), hold: grantBody.pakker[0].hold }],
  });
  check('hold-pak for an unknown passkey is 404', unknown.status === 404, JSON.stringify(unknown));
  const shortWrap = await call(pA, 'hold-pak', {
    hold_nr: 1,
    pakker: [{ passkey: passkeyB, hold: saved.boks }],
  });
  check(
    'hold-pak checks the wrap size',
    shortWrap.status === 422 && shortWrap.body.felt === 'pakker',
    JSON.stringify(shortWrap),
  );
  const badShape = await call(pA, 'noegler-gem', { x: noeglerA.x, k: noeglerA.x, sk: noeglerA.sk });
  check(
    'noegler-gem checks sizes before state',
    badShape.status === 422 && badShape.body.felt === 'k',
    JSON.stringify(badShape),
  );

  const createTwice = await call(pA, 'kladde-gem', { id: draftId, rev: 0, boks: saved.boks });
  check(
    'kladde-gem: rev 0 on an existing draft is 409 rev',
    createTwice.status === 409 && createTwice.body.fejl === 'rev',
  );
  const updated = await call(pA, 'kladde-gem', { id: draftId, rev: 1, boks: saved.boks });
  check(
    'kladde-gem: an update gives the next rev',
    updated.status === 200 && updated.body.rev === 2,
    JSON.stringify(updated),
  );
  const staleRev = await call(pA, 'kladde-gem', { id: draftId, rev: 1, boks: saved.boks });
  check(
    'kladde-gem: a stale rev is 409 rev',
    staleRev.status === 409 && staleRev.body.fejl === 'rev',
  );
  const missing = await call(pA, 'kladde-gem', { id: otherId, rev: 4, boks: saved.boks });
  check('kladde-gem: an unknown draft is 404', missing.status === 404);
  const oldKey = buf(saved.boks);
  oldKey[1] = 2;
  const wrongKey = await call(pA, 'kladde-gem', {
    id: otherId,
    rev: 0,
    boks: oldKey.toString('base64url'),
  });
  check(
    'kladde-gem: a box under another hold_nr is 422',
    wrongKey.status === 422 && wrongKey.body.felt === 'boks',
  );
  const scratch = randomBytes(16).toString('hex');
  await call(pA, 'kladde-gem', { id: scratch, rev: 0, boks: saved.boks });
  const removed = await call(pA, 'kladde-slet', { id: scratch });
  const listed = (await call(pB, 'kladder')).body.kladder ?? [];
  check(
    'kladde-slet: removes the draft',
    removed.status === 200 &&
      !listed.some(item => item.id === scratch) &&
      listed.some(item => item.id === draftId && item.rev === 2),
  );
  check(
    'kladder: rows carry id, rev, aendret, medlem, boks',
    listed.every(item => ['id', 'rev', 'aendret', 'medlem', 'boks'].every(key => key in item)),
  );
  t.advance(301);
  const staleStore = await call(pA, 'noegler-gem', noeglerA);
  check(
    'noegler-gem with a stale Face ID is 403 trin',
    staleStore.status === 403 && staleStore.body.fejl === 'trin',
    JSON.stringify(staleStore),
  );
  const staleDelete = await call(pA, 'kladde-slet', { id: draftId });
  check(
    'kladde-slet with a stale Face ID is 403 trin and keeps the draft',
    staleDelete.status === 403 &&
      staleDelete.body.fejl === 'trin' &&
      ((await call(pB, 'kladder')).body.kladder ?? []).some(item => item.id === draftId),
    JSON.stringify(staleDelete),
  );
  const staleSave = await call(pA, 'kladde-gem', { id: draftId, rev: 2, boks: saved.boks });
  check(
    'kladde-gem works on a session alone',
    staleSave.status === 200 && staleSave.body.rev === 3,
    JSON.stringify(staleSave),
  );

  await pA.reload();
  await pA.waitForSelector('body[data-klar]', { timeout: 10000 });
  const reloaded = await t.stateOf(pA);
  check(
    'reload: the session stays and the keys are gone',
    (await pA.getAttribute('body', 'data-vis')) === 'app' && reloaded.locked === true,
    JSON.stringify(reloaded),
  );
  const lockedOpen = await keys(
    pA,
    (m, input) =>
      m.keys.openDraft(input.id, input.boks).then(
        () => 'opened',
        error => error.code,
      ),
    { id: draftId, boks: saved.boks },
  );
  check('reload: drafts stay shut', lockedOpen === 'laast', lockedOpen);
  const getsReload = record.gets.A;
  await pA.locator('button:has-text("Lås op")').click();
  await faceId(pA);
  const unlocked = await t.waitState(pA, state => state.locked === false);
  check(
    'reload: one Face ID unlocks',
    unlocked.locked === false && record.gets.A === getsReload + 1,
    record.gets.A - getsReload,
  );
  const reopened = await keys(pA, (m, input) => m.keys.openDraft(input.id, input.boks), {
    id: draftId,
    boks: saved.boks,
  });
  check('reload: the draft opens again', JSON.stringify(reopened) === JSON.stringify(draftValue));

  const codeC = t.inviteCode('inviter-enhed', 'Test B');
  const pC = await t.open('C', { ...AUTHENTICATOR, hasPrf: false });
  await t.join(pC, codeC);
  await pC.evaluate(() => {
    const link = document.createElement('a');
    link.href = '#login';
    document.body.append(link);
    link.click();
  });
  await pC.waitForSelector('body[data-vis="login"]', { timeout: 15000 });
  await pC.waitForSelector('body[data-klar]', { timeout: 10000 });
  await pC.click('#ind-knap');
  await pC.waitForSelector('body[data-vis="app"]', { timeout: 20000 });
  const meC = (await call(pC, 'mig')).body;
  check('no PRF: logs in', meC.inde === true && meC.passkey?.prf === false, JSON.stringify(meC));
  const draftsC = await call(pC, 'kladder');
  check('no PRF: kladder is 403 laast', draftsC.status === 403 && draftsC.body.fejl === 'laast');
  const saveC = await call(pC, 'kladde-gem', { id: otherId, rev: 0, boks: saved.boks });
  check('no PRF: kladde-gem is 403 laast', saveC.status === 403 && saveC.body.fejl === 'laast');
  const storeC = await call(pC, 'noegler-gem', noeglerB);
  check('no PRF: noegler-gem is 403 laast', storeC.status === 403 && storeC.body.fejl === 'laast');
  const plainC = await keys(pC, async m => ({
    seal: await m.keys.sealDraft('0'.repeat(32), {}).then(
      () => 'sealed',
      error => `${error.code} ${error.reason}`,
    ),
    text: m.keys.lockMessage(),
    grants: await m.keys.pendingGrants(),
  }));
  check(
    'no PRF: a plain "this device can not unlock" state',
    plainC.seal === 'laast uden-prf' &&
      plainC.text.startsWith('Denne enhed kan ikke låse op') &&
      plainC.grants.length === 0,
    JSON.stringify(plainC),
  );
  check('no PRF: never in mangler', (await call(pA, 'noegler')).body.mangler?.length === 0);

  const codeD = t.inviteCode('inviter-enhed', 'Test B');
  const pD = await t.open('D');
  await t.join(pD, codeD);
  const waitingD = await t.waitState(pD, state => state.reason === 'venter');
  check('attack a: a new device waits', waitingD.reason === 'venter', JSON.stringify(waitingD));
  const passkeyD = (await call(pD, 'mig')).body.passkey?.id;
  const thiefStep = pA.evaluate(() => import('/assets/js/keys/sign-in.js').then(m => m.stepUp()));
  await faceId(pA);
  await thiefStep;
  const targetD = (await call(pA, 'noegler')).body.mangler?.find(item => item.passkey === passkeyD);
  const thiefSecret = randomBytes(32);
  const thiefWrap = ref.wrap(
    thiefSecret,
    { x: buf(targetD?.x ?? ''), k: buf(targetD?.k ?? '') },
    ref.aad.hold(1, passkeyD),
  );
  const thiefGrant = await call(pA, 'hold-pak', {
    hold_nr: 1,
    pakker: [{ passkey: passkeyD, hold: thiefWrap.toString('base64url') }],
  });
  check('attack a: the thief grants a secret of his own', thiefGrant.status === 200);
  const fooling = pD.evaluate(() => import('/assets/js/keys/sign-in.js').then(m => m.stepUp()));
  await faceId(pD);
  await fooling;
  const fooledD = await t.waitState(
    pD,
    state => state.reason === 'falsk' || state.locked === false,
  );
  check(
    'attack a: the device refuses the false team key and stays locked',
    fooledD.locked === true && fooledD.reason === 'falsk',
    JSON.stringify(fooledD),
  );
  const sealD = await keys(pD, m =>
    m.keys.sealDraft('1'.repeat(32), { x: 1 }).then(
      () => 'sealed',
      error => `${error.code} ${error.reason}`,
    ),
  );
  check('attack a: no draft is sealed under the false key', sealD === 'laast falsk', sealD);
  check(
    'attack a: the device hands the wrap back',
    sent('D', 'hold-retur').length === 1 && (await call(pD, 'noegler')).body.min?.hold === null,
  );
  check(
    'attack a: and shows up in mangler again',
    (await call(pA, 'noegler')).body.mangler?.some(item => item.passkey === passkeyD) === true,
  );
  check('attack a: the hand-back is a noegle line', /noegle/.test(t.cli('logbog', 'vis', '3').out));
  const regrant = pA.evaluate(
    id => import('/assets/js/keys/e2e-keys.js').then(m => m.grant(id)),
    passkeyD,
  );
  await faceId(pA);
  check(
    'attack a: the device can be granted again',
    (await regrant.catch(error => error.message)) === true,
  );
  const unlockD = pD.evaluate(() => import('/assets/js/keys/sign-in.js').then(m => m.stepUp()));
  await faceId(pD);
  await unlockD;
  const openedD = await t.waitState(pD, state => state.locked === false);
  check('attack a: after a true grant the device opens', openedD.locked === false);
  const readByD = await keys(
    pD,
    async (m, id) => {
      const { kladder } = await m.api.get('kladder');
      const row = kladder.find(item => item.id === id);
      return row ? m.keys.openDraft(id, row.boks) : null;
    },
    draftId,
  ).catch(() => null);
  check(
    'attack a: and reads the team draft',
    JSON.stringify(readByD) === JSON.stringify(draftValue),
  );
  check('pin: written once, after the first good unlock', sent('D', 'aftryk-gem').length === 1);
  const signaturD = (await call(pD, 'noegler')).body.signatur;
  const printD = ref.teamPrint(buf(signaturD.ed), buf(signaturD.ml)).subarray(0, 8).toString('hex');
  const shownD = await keys(pD, m => m.keys.pinnedKeys?.()?.aftryk ?? null);
  check(
    'pin: 16 hex characters in groups of four, from the public keys',
    shownD === printD.replace(/(.{4})(?=.)/g, '$1 '),
    shownD,
  );
  const thiefTeam = ref.teamKeys(thiefSecret);
  const emptyRoot = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const fakeTime = '2026-12-04T00:00:00Z';
  const fakeMessage = ['bmo-studio/v1/udgivet', '1', fakeTime, '1', emptyRoot, '0'.repeat(64)].join(
    '\n',
  );
  const fakeFile = JSON.stringify({
    v: 1,
    nr: 1,
    tid: fakeTime,
    noegle: 1,
    rod: emptyRoot,
    log: '0'.repeat(64),
    sig: {
      ed25519: ref.edSign(thiefTeam.edSeed, fakeMessage).toString('base64url'),
      mldsa87: ref.dsaSign(thiefTeam.mlSeed, fakeMessage).toString('base64url'),
    },
    hash: [],
    blade: [],
  });
  const fakeCheck = await pD.evaluate(
    ([text, given]) =>
      import('/assets/js/publish/publish.js')
        .then(m => m.verifySnapshot(text, given))
        .then(r => r.fejl ?? 'ok'),
    [
      fakeFile,
      {
        nr: 1,
        ed: thiefTeam.edPublic.toString('base64url'),
        ml: thiefTeam.mlPublic.toString('base64url'),
      },
    ],
  );
  check(
    'pin: verifySnapshot refuses keys other than the pinned ones',
    fakeCheck === 'noegle',
    fakeCheck,
  );
  const originalEd = t.php(
    'echo base64_encode(db_run("SELECT ed FROM hold WHERE nr = 1")->fetchColumn());',
  );
  t.php(
    'tx(static fn () => db_run("UPDATE hold SET ed = ? WHERE nr = 1", [seal("hold", "ed", "1", $argv[1])]));',
    thiefTeam.edPublic.toString('base64url'),
  );
  await pD.reload();
  await pD.waitForSelector('body[data-klar]', { timeout: 10000 });
  const swapUnlock = pD.evaluate(() => import('/assets/js/keys/sign-in.js').then(m => m.stepUp()));
  await faceId(pD);
  await swapUnlock;
  const swappedD = await t.waitState(
    pD,
    state => state.reason === 'aftryk' || state.locked === false,
  );
  check(
    'attack b: a swapped public key row makes a pinned device refuse',
    swappedD.locked === true && swappedD.reason === 'aftryk',
    JSON.stringify(swappedD),
  );
  check('attack b: and it keeps its wrap', sent('D', 'hold-retur').length === 1);
  t.php(
    'tx(static fn () => db_run("UPDATE hold SET ed = ? WHERE nr = 1", [base64_decode($argv[1])]));',
    originalEd,
  );

  const draftRev = (await call(pA, 'kladder')).body.kladder?.find(item => item.id === draftId)?.rev;
  t.advance(301);
  const overOther = await call(pB, 'kladde-gem', { id: draftId, rev: draftRev, boks: saved.boks });
  check(
    "drafts: saving over another member's draft with a stale Face ID is 403 trin",
    overOther.status === 403 && overOther.body.fejl === 'trin',
    JSON.stringify(overOther),
  );
  const memberB = (await call(pB, 'mig')).body.medlem?.id;
  const ownBefore = (await call(pB, 'kladder')).body.kladder?.filter(
    item => item.medlem === memberB,
  ).length;
  const capIds = Array.from({ length: 101 - (ownBefore ?? 0) }, () =>
    randomBytes(16).toString('hex'),
  );
  const capReplies = await pB.evaluate(
    async ([ids, boks]) => {
      const out = [];
      for (const id of ids) {
        const reply = await fetch('/api.php?h=kladde-gem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, rev: 0, boks }),
        });
        out.push(`${reply.status} ${(await reply.json()).fejl ?? ''}`.trim());
      }
      return out;
    },
    [capIds, saved.boks],
  );
  check(
    'drafts: 100 per member, the next save is 409 fuld',
    capReplies.slice(0, -1).every(item => item === '200') && capReplies.at(-1) === '409 fuld',
    capReplies.slice(-3).join(','),
  );
  const freshB = pB.evaluate(() => import('/assets/js/keys/sign-in.js').then(m => m.stepUp()));
  await faceId(pB);
  await freshB;
  const freed = await call(pB, 'kladde-slet', { id: capIds[0] });
  const afterFree = await call(pB, 'kladde-gem', { id: capIds.at(-1), rev: 0, boks: saved.boks });
  check(
    'drafts: a deleted draft frees its place under the cap',
    freed.status === 200 && afterFree.status === 200,
    JSON.stringify(afterFree),
  );
  const overFresh = await call(pB, 'kladde-gem', { id: draftId, rev: draftRev, boks: saved.boks });
  check(
    "drafts: with a fresh Face ID another member's draft can be saved",
    overFresh.status === 200,
    JSON.stringify(overFresh),
  );

  await pause(300);
  const leaksFound = leaks(record, ref, [
    secretSeen,
    team.draftKey,
    team.edSeed,
    team.mlSeed,
    ...prfA.map(ref.deviceKey),
    ...prfB.map(ref.deviceKey),
    bundleA,
    bundleB,
  ]);
  check('capture: secrets were seen in the pages', leaksFound.secrets > 20, leaksFound.secrets);
  check(
    'no request body holds the PRF bytes, a device key, a bundle, the team secret or a derived key',
    record.bodies.length > 40 && leaksFound.hits.length === 0,
    leaksFound.hits.join(' | '),
  );
  const files = ['studio.sqlite', 'studio.sqlite-wal', 'studio.sqlite-shm']
    .map(name => path.join(t.data, name))
    .filter(file => fs.existsSync(file));
  const stored = Buffer.concat(files.map(file => fs.readFileSync(file)));
  check(
    'database: holds no plain draft or note text',
    stored.length > 0 &&
      !stored.includes(marker) &&
      !stored.includes(noteMarker) &&
      !stored.includes('Testbageriet'),
  );
  check(
    'no request to the noble engine in Chromium',
    !record.bodies.some(item => item.url.includes('post-quantum-noble')),
  );
  check('no policy violation', record.violations.length === 0, record.violations.join(' | '));
  const mine = record.errors.filter(error => /e2e-keys|hybrid-wrap|post-quantum/.test(error));
  check('no page error from the key modules', mine.length === 0, mine.join(' | '));
  if (record.errors.length > mine.length)
    console.log(`note: page errors from other modules: ${record.errors.length - mine.length}`);
  check('logbog: the chain verifies', t.cli('logbog', 'tjek').code === 0);
  const deviceLines = JSON.parse(
    t.php(
      'echo json_encode(array_values(array_filter(log_lines(null, 100), static fn (array $l): bool => $l["art"] === "noegle" && !isset($l["tekst"]["hold"]))));',
    ) || '[]',
  );
  const printA = createHash('sha256')
    .update(Buffer.concat([buf(noeglerA.x ?? ''), buf(noeglerA.k ?? '')]))
    .digest('hex')
    .slice(0, 16);
  check(
    'logbog: a new device key is a noegle line with the member, the passkey and its fingerprint',
    deviceLines.some(
      line =>
        line.tekst?.passkey === passkeyA &&
        line.tekst.aftryk === printA &&
        line.medlem === meA.medlem?.id,
    ) && deviceLines.length >= 3,
    JSON.stringify(deviceLines).slice(0, 300),
  );
  check(
    'logbog: the team key and the grant are lines',
    (t.cli('logbog', 'vis', '200').out.match(/noegle/g) ?? []).length >= 2,
  );
}

function leaks(record, ref, extra) {
  const points = new Set();
  const secrets = new Map();
  const add = bytes => {
    if (bytes && bytes.length >= 16 && bytes.some(byte => byte !== 0))
      secrets.set(bytes.toString('hex'), bytes);
  };
  for (const item of record.captured) {
    const bytes = Buffer.from(item.hex, 'hex');
    if (bytes.length === 32 && ['random', 'import'].includes(item.kind))
      points.add(ref.x25519Public(bytes).toString('hex'));
  }
  for (const item of record.captured) {
    if (item.kind === 'derive' && points.has(item.hex)) continue;
    add(Buffer.from(item.hex, 'hex'));
  }
  for (const bytes of extra) add(Buffer.from(bytes));
  const hits = [];
  for (const item of record.bodies) {
    const text = `${item.url}\n${item.body}`;
    const decoded = (text.match(/[A-Za-z0-9_-]{22,}/g) ?? []).map(token =>
      Buffer.from(token, 'base64url'),
    );
    for (const [hex, bytes] of secrets) {
      const forms = [hex, bytes.toString('base64url'), bytes.toString('base64')];
      if (forms.some(form => text.includes(form)) || decoded.some(blob => blob.includes(bytes))) {
        hits.push(`${item.who} ${new URL(item.url).searchParams.get('h')} ${hex.slice(0, 12)}`);
      }
    }
  }
  return { secrets: secrets.size, hits };
}

main();
