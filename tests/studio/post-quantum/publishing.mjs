import crypto from 'node:crypto';
import { chromium, webkit } from '../../support/browsers.mjs';
import { check, sha256 } from './common.mjs';
import { firstRound, laterRound, merge, pageRound } from './engines.mjs';

const leafHash = text => sha256(Buffer.concat([Buffer.from([0]), Buffer.from(text, 'utf8')]));

function treeRoot(hashes) {
  if (hashes.length === 0) return sha256(Buffer.alloc(0));
  if (hashes.length === 1) return hashes[0];
  let split = 1;
  while (split * 2 < hashes.length) split *= 2;
  return sha256(
    Buffer.concat([
      Buffer.from([1]),
      treeRoot(hashes.slice(0, split)),
      treeRoot(hashes.slice(split)),
    ]),
  );
}

const isoTime = unix => `${new Date(unix * 1000).toISOString().slice(0, 19)}Z`;

function inApp(page, fn, arg) {
  return page.evaluate(`(async () => {
    const m = window.__pqTest ?? (window.__pqTest = {
      keys: await import('/assets/js/keys/e2e-keys.js'),
      pq: await import('/assets/js/keys/post-quantum.js'),
      b64: await import('/assets/js/core/base64url.js'),
      state: await import('/assets/js/core/state.js'),
      reasons: await import('/assets/js/keys/lock-reasons.js'),
    });
    return (${fn.toString()})(m, ${JSON.stringify(arg ?? null)});
  })()`);
}

function call(page, h, body) {
  return page.evaluate(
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
}

async function openApp(browser, server, token, problems, vendor) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: 'studio', value: token, url: server.base }]);
  context.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/assets/vendor/')) vendor.push(request);
  });
  const page = await context.newPage();
  page.on('pageerror', error => problems.push(error.message));
  await page.goto(`${server.base}/`);
  await page.waitForSelector('body[data-vis="app"]', { timeout: 20000 });
  return { context, page };
}

async function unlock(page, server, prf) {
  server.renew('laas-op');
  return inApp(page, (m, bytes) => m.keys.unlock(Uint8Array.from(bytes)), [...prf]);
}

function verifyFile(label, server, run) {
  const { slut, file, keys, message, signed, nr } = run;
  check(
    `${label}: udgiv-slut accepts both signatures`,
    slut?.status === 200 && slut.body.nr === nr,
    JSON.stringify(slut),
  );
  let snapshot = null;
  try {
    snapshot = JSON.parse(file.body.fil);
  } catch {}
  check(
    `${label}: udgivet.json carries the two signatures`,
    snapshot?.nr === nr &&
      snapshot.sig?.ed25519 === signed.ed &&
      snapshot.sig?.mldsa87 === signed.ml,
    file?.body?.fil,
  );
  const team = keys.body.signatur;
  const ed = crypto.createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: team.ed },
    format: 'jwk',
  });
  const ml = crypto.createPublicKey({
    key: Buffer.from(team.ml, 'base64url'),
    format: 'raw-public',
    asymmetricKeyType: 'ml-dsa-87',
  });
  const text = Buffer.from(message);
  check(
    `${label}: Node verifies the Ed25519 signature`,
    crypto.verify(null, text, ed, Buffer.from(signed.ed, 'base64url')),
  );
  check(
    `${label}: Node verifies the ML-DSA-87 signature`,
    crypto.verify(null, text, ml, Buffer.from(signed.ml, 'base64url')),
  );
  const tjek = server.cli('udgivet', 'tjek');
  check(
    `${label}: udgivet tjek accepts the file`,
    tjek.status === 0,
    `${tjek.stdout}${tjek.stderr}`,
  );
}

async function publish(page, server) {
  server.renew();
  const start = await call(page, 'udgiv-start', {});
  if (start.status !== 200)
    return { slut: start, file: { body: {} }, keys: { body: {} }, signed: {} };
  const { nr, tid, noegle, log, blade } = start.body;
  const rod = treeRoot(blade.map(leafHash)).toString('hex');
  const message = ['bmo-studio/v1/udgivet', nr, isoTime(tid), noegle, rod, log].join('\n');
  const signed = await inApp(
    page,
    async (m, text) => {
      const signer = m.keys.signers();
      const begin = performance.now();
      const ml = await signer.ml(text);
      const mlMs = performance.now() - begin;
      const ed = await signer.ed(text);
      return { ed: m.b64.encode(ed), ml: m.b64.encode(ml), mlMs };
    },
    message,
  );
  server.renew('udgiv');
  const slut = await call(page, 'udgiv-slut', { nr, rod, ed: signed.ed, ml: signed.ml });
  return {
    slut,
    file: await call(page, 'udgivet', null),
    keys: await call(page, 'noegler', null),
    message,
    signed,
    nr,
    leaves: blade.length,
  };
}

export async function webkitFirst(server, results, report) {
  const browser = await webkit.launch();
  try {
    const plain = await browser.newContext();
    const page = await plain.newPage();
    await page.goto(`${server.base}/`);
    results.noble = await page.evaluate(pageRound, firstRound('noble', results, ['node']));
    await plain.close();

    const problems = [];
    const vendor = [];
    const app = await openApp(browser, server, report.tokenA, problems, vendor);
    check(
      'webkit: the app picks the noble engine',
      (await inApp(app.page, m => m.pq.engine())) === 'noble',
    );
    check(
      'webkit: unlock with a test PRF value',
      (await unlock(app.page, server, report.prf)) === true,
    );
    check(
      'webkit: unlocked',
      (await inApp(app.page, m => m.state.state.locked)) === false,
      await inApp(app.page, m => m.state.state.lockReason),
    );
    const draft = await inApp(
      app.page,
      async (m, id) => {
        const value = { navn: 'Test sted', tekst: 'Smør, ost og æøå' };
        const boks = await m.keys.sealDraft(id, value);
        const { key, ed } = m.keys.signers();
        const sig = m.b64.encode(await ed(`bmo-studio/v1/kladde|${key}|${id}|0|${boks}`));
        const send = { method: 'POST', headers: { 'Content-Type': 'application/json' } };
        const saved = await fetch('/api.php?h=kladde-gem', {
          ...send,
          body: JSON.stringify({ id, rev: 0, boks, sig }),
        });
        const list = await (await fetch('/api.php?h=kladder')).json();
        const item = list.kladder.find(entry => entry.id === id);
        const back = await m.keys.openDraft(id, item.boks);
        return { status: saved.status, same: JSON.stringify(back) === JSON.stringify(value) };
      },
      report.draftId,
    );
    check('webkit: a draft round trip', draft.status === 200 && draft.same, JSON.stringify(draft));
    server.renew();
    const place = await call(app.page, 'sted-gem', {
      sted: { navn: 'Test sted', by: 'Testby', lat: 55.68, lon: 12.57, bun: 3 },
    });
    server.renew();
    const visit = await call(app.page, 'besoeg-gem', {
      sted: place.body.sted?.id,
      besoeg: {
        uid: crypto.randomBytes(16).toString('hex'),
        dato: '2026-11-01',
        bolle: 4,
        smor: 4,
        ost: 4.5,
        kaffe: 3,
        sodt: 5,
      },
    });
    check(
      'webkit: a place with a visit is saved',
      place.status === 200 && visit.status === 200,
      JSON.stringify([place, visit]),
    );
    const run = await publish(app.page, server);
    report.webkitPublishMs = run.signed.mlMs;
    check('webkit: the publish holds the new place', run.leaves === 1, run.leaves);
    verifyFile('webkit publish', server, run);
    const statuses = await Promise.all(
      vendor.map(async request => (await request.response())?.status()),
    );
    check(
      'webkit: the vendor files load',
      statuses.length > 0 && statuses.every(status => status === 200),
      statuses.join(','),
    );
    check('webkit: no page errors', problems.length === 0, problems.join(' | '));
    await app.context.close();

    const blocked = await browser.newContext();
    await blocked.route('**/assets/vendor/**', route => route.abort());
    const lockedPage = await blocked.newPage();
    await lockedPage.goto(`${server.base}/`);
    const motor = await inApp(
      lockedPage,
      async (m, bytes) => ({
        unlocked: await m.keys.unlock(Uint8Array.from(bytes)),
        reason: m.state.state.lockReason,
        text: m.reasons.lockMessage(),
      }),
      [...report.prf],
    );
    check(
      'webkit: without the library the device is locked with the reason motor',
      motor.unlocked === false &&
        motor.reason === 'motor' &&
        motor.text === 'Denne browser kan ikke låse op endnu.',
      JSON.stringify(motor),
    );
    await blocked.close();

    const tampered = await browser.newContext();
    await tampered.route('**/assets/vendor/noble/hashes/sha3.js', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: `${await response.text()}\n` });
    });
    const tamperedPage = await tampered.newPage();
    await tamperedPage.goto(`${server.base}/`);
    const refused = await tamperedPage.evaluate(() =>
      import('/assets/js/keys/post-quantum.js').then(module =>
        module.engine().then(
          name => name,
          error => `fejl:${error.code ?? error.message}`,
        ),
      ),
    );
    check(
      'webkit: a changed vendor file is refused by its integrity hash',
      refused === 'fejl:motor',
      refused,
    );
    await tampered.close();
  } finally {
    await browser.close();
  }
}

export async function chromiumRun(server, results, report) {
  const browser = await chromium.launch();
  try {
    const problems = [];
    const vendor = [];
    const app = await openApp(browser, server, report.tokenB, problems, vendor);
    check(
      'chromium: the app picks the native engine',
      (await inApp(app.page, m => m.pq.engine())) === 'native',
    );
    check(
      'chromium: unlocks the keys the noble engine made',
      (await unlock(app.page, server, report.prf)) === true,
    );
    const draft = await inApp(
      app.page,
      async (m, id) => {
        const list = await (await fetch('/api.php?h=kladder')).json();
        const item = list.kladder.find(entry => entry.id === id);
        return JSON.stringify(await m.keys.openDraft(id, item.boks));
      },
      report.draftId,
    );
    check(
      'chromium: opens the draft sealed in webkit',
      draft === JSON.stringify({ navn: 'Test sted', tekst: 'Smør, ost og æøå' }),
      draft,
    );
    const run = await publish(app.page, server);
    check('chromium: the second publish has the next number', run.nr === 2, run.nr);
    verifyFile('chromium publish', server, run);
    results.chromium = await app.page.evaluate(
      pageRound,
      firstRound('chromium', results, ['node', 'noble']),
    );
    check(
      'chromium: no request goes to /assets/vendor/',
      vendor.length === 0,
      vendor.map(request => request.url()).join(' '),
    );
    check('chromium: no page errors', problems.length === 0, problems.join(' | '));
    await app.context.close();
  } finally {
    await browser.close();
  }
}

export async function webkitSecond(server, results) {
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${server.base}/`);
    merge(
      results.noble,
      await page.evaluate(pageRound, laterRound('noble', results, ['chromium'])),
    );
    await context.close();
  } finally {
    await browser.close();
  }
}
