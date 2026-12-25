import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';
import { createSuite } from '../../support/suite.mjs';

const port = Number(process.env.PORT || 8896);
const base = `http://127.0.0.1:${port}/`;
const REAL = Boolean(process.env.REAL);
const shots = process.env.SHOTS || '';

const { check, finish } = createSuite();

const KEY_SHAPE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{16}$/;
const TEXT = {
  taken: 'Det navn er optaget. Prøv et andet.',
  format: 'Navnet skal være 3 til 12 tegn: bogstaver, tal, mellemrum eller bindestreg.',
  limit: 'Du har allerede tre navne i denne browser.',
  code: 'Koden passer ikke.',
  released: 'Navnet er slettet.',
  confirm: 'Slet navnet og dets scores?',
};

const makeStub = () => {
  const stub = { names: new Map(), log: [], entries: [], count: 0, legacy: new Set() };
  const fold = n =>
    n
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[ -]/g, '')
      .replace(/[01i5]/g, c => ({ 0: 'o', 1: 'l', i: 'l', 5: 's' })[c]);
  const valid = n =>
    typeof n === 'string' &&
    [...n].length >= 3 &&
    [...n].length <= 12 &&
    /^[A-Za-z0-9ÆØÅÄÖÜÉæøåäöüé]+(?:[ -][A-Za-z0-9ÆØÅÄÖÜÉæøåäöüé]+)?$/.test(n);
  const boards = () => {
    const sorted = [...stub.entries].sort((a, b) => b.s - a.s);
    const top = sorted.map(e => ({ n: e.n, s: e.s })).slice(0, 10);
    return { day: top, all: top };
  };
  stub.fold = fold;
  stub.owned = key => [...stub.names.values()].filter(v => v.key === key).map(v => v.name);
  stub.handle = (method, body, url) => {
    stub.log.push({ method, body });
    if (method === 'GET') return [200, boards()];
    const ok = (data = {}) => [200, data];
    const fail = (status, error) => [status, { error }];
    switch (body.action) {
      case 'start':
        return ok({ token: `t${++stub.count}`, seed: stub.count });
      case 'chunk':
        return ok();
      case 'submit': {
        if (!valid(body.name)) return fail(400, 'name');
        if (!KEY_SHAPE.test(String(body.kode || ''))) return fail(400, 'kode');
        const f = fold(body.name);
        const have = stub.names.get(f);
        if (have && have.key !== body.kode) return fail(409, 'optaget');
        if (!have && stub.legacy.has(f)) stub.legacy.delete(f);
        else if (!have && stub.owned(body.kode).length >= 3) return fail(400, 'graense');
        if (!have) stub.names.set(f, { name: body.name, key: body.kode });
        const shown = stub.names.get(f).name;
        stub.entries.push({ n: shown, s: 7 });
        const rank = boards().day.findIndex(e => e.n === shown) + 1;
        return ok({ ...boards(), rank, score: 7, navn: shown });
      }
      case 'navne': {
        const own = stub.owned(body.kode);
        const med = body.med === body.kode ? [] : stub.owned(body.med);
        if (!own.length) return fail(400, 'kode');
        if (own.length + med.length > 3) return fail(400, 'graense');
        for (const name of med) stub.names.get(fold(name)).key = body.kode;
        return ok({ navne: stub.owned(body.kode) });
      }
      case 'slip': {
        const have = stub.names.get(fold(body.navn || ''));
        if (!have || have.key !== body.kode) return fail(400, 'kode');
        stub.names.delete(fold(body.navn));
        stub.entries = stub.entries.filter(e => fold(e.n) !== fold(body.navn));
        return ok({ ok: true });
      }
    }
    return fail(400, 'input');
  };
  return stub;
};

const launchContext = async (browser, kind, size, stub, extra = {}) => {
  const options =
    kind === 'iphone'
      ? { ...devices['iPhone 13'], viewport: size }
      : { viewport: size, hasTouch: false };
  const context = await browser.newContext(options);
  await context.addInitScript(
    ({ seed, refuse }) => {
      for (const key of ['bmo-rum', 'bmo-by', 'bmo-holger-hej', 'bmo-lulu', 'bmo-vogter'])
        localStorage.setItem(key, '1');
      sessionStorage.setItem('by-klar', '1');
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
      if (refuse) {
        Storage.prototype.setItem = function () {
          throw new DOMException('refused', 'QuotaExceededError');
        };
      }
    },
    { seed: extra.seed || {}, refuse: Boolean(extra.refuse) },
  );
  if (!REAL) {
    await context.route('**/api/score.php*', route => {
      const request = route.request();
      const body = request.method() === 'POST' ? JSON.parse(request.postData() || '{}') : null;
      const [status, data] = stub.handle(request.method(), body, request.url());
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });
    });
  }
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(`pageerror ${e}`));
  page.on('console', m => {
    if (/Content Security Policy|Trusted Type|violat/i.test(m.text())) problems.push(m.text());
  });
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', e =>
      console.log(`CSP violation ${e.violatedDirective}`),
    ),
  );
  await page.goto(base, { referer: base + 'pitch/' });
  await page.waitForSelector('.gade .uk', { timeout: 45000 });
  return { context, page, problems };
};

const playBot = async (page, id, token, seed) => {
  const run = JSON.parse(
    execFileSync(
      'node',
      [path.join(ROOT, 'tests/support/play-game.mjs'), id, String(seed), 'quick'],
      {
        maxBuffer: 1 << 26,
      },
    ),
  );
  const version = await page.evaluate(() =>
    import('/assets/js/games/sim/core.js').then(m => m.SIM_VERSION),
  );
  const t0 = Date.now();
  for (const [seq, chunk] of run.chunks.entries()) {
    const due = t0 + (chunk.end / 240) * 1000;
    if (due > Date.now()) await wait(due - Date.now());
    const body = { action: 'chunk', game: id, token, seq, end: chunk.end, ev: chunk.ev };
    if (seq === 0) body.head = { v: version, ...run.head };
    if (seq === run.chunks.length - 1) body.done = 1;
    await page.evaluate(
      body =>
        fetch('api/score.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }).then(r => r.status),
      body,
    );
  }
  return run.score;
};

const openOver = async (page, id = 'ost') => {
  const start = await page.evaluate(
    id =>
      fetch('api/score.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start', game: id }),
      }).then(r => r.json()),
    id,
  );
  const score = REAL ? await playBot(page, id, start.token, start.seed) : 7;
  await page.evaluate(
    async ({ id, token, score }) => {
      const [{ state }, { createRun }, { gameOver }] = await Promise.all([
        import('/assets/js/core/state.js'),
        import('/assets/js/games/run.js'),
        import('/assets/js/games/session.js'),
      ]);
      const run = createRun(id);
      run.token = token;
      run.game = { score };
      run.over = true;
      state.game = run;
      state.gameId = id;
      state.gameModule = { stop() {}, update() {}, draw() {} };
      state.mode = 'play';
      gameOver();
    },
    { id, token: start.token, score },
  );
  await page.waitForSelector('.over:not([hidden])');
  await wait(700);
};

const closeOver = page =>
  page.evaluate(() => {
    document.querySelector('.over').hidden = true;
  });

const store = page =>
  page.evaluate(() => ({
    kode: localStorage.getItem('bmo-navnekode'),
    navne: localStorage.getItem('bmo-navne'),
    navn: localStorage.getItem('bmo-navn'),
  }));

const savedText = page => page.evaluate(() => document.querySelector('.saved').textContent);

const save = async (page, name) => {
  await page.fill('.nm', name);
  await page.click('.save button[type=submit]');
  await page.waitForFunction(() => !document.querySelector('.save button[type=submit]').disabled);
  await wait(50);
  return savedText(page);
};

const serverOwns = (page, kode) =>
  page.evaluate(
    kode =>
      fetch('api/score.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'navne', game: 'ost', kode }),
      })
        .then(r => r.json())
        .then(d => d.navne || []),
    kode,
  );

const layoutOk = page =>
  page.evaluate(() => {
    const card = document.querySelector('.over .card');
    const box = card.getBoundingClientRect();
    const bad = [];
    for (const el of card.querySelectorAll(
      '.save :is(input, button, summary, li), .saved, .nm-kode',
    )) {
      if (el.offsetParent === null) continue;
      const r = el.getBoundingClientRect();
      if (r.width && (r.left < box.left - 2 || r.right > box.right + 2))
        bad.push(`${el.className || el.tagName} ${Math.round(r.left)}-${Math.round(r.right)}`);
    }
    return {
      bad,
      overflow: card.scrollWidth > card.clientWidth + 1,
      doc: document.documentElement.scrollWidth > innerWidth + 1,
    };
  });

const sheetShot = async (page, tag) => {
  if (!shots) return;
  const card = await page.$('.over .card');
  await card.screenshot({ path: path.join(shots, `${tag}.png`) });
};

async function scenario(browser, kind, size, label) {
  const stub = makeStub();
  stub.legacy.add(stub.fold('ABC'));
  const tag = `${label}`;
  const first = await launchContext(browser, kind, size, stub, { seed: { 'bmo-navn': 'ABC' } });
  const page = first.page;

  await openOver(page);
  const form = await page.evaluate(() => ({
    label: document.querySelector('.save label').textContent,
    hint: document.querySelector('.nm-hint').textContent,
    note: document.querySelector('.nm-note').textContent,
    noteHidden: document.querySelector('.nm-note').hidden,
    ownHidden: document.querySelector('.nm-own').hidden,
    value: document.querySelector('.nm').value,
    max: document.querySelector('.nm').maxLength,
    describedBy: document.querySelector('.nm').getAttribute('aria-describedby'),
  }));
  check(`${tag}: label and 12 character field`, form.label === 'Dit navn' && form.max === 12);
  check(`${tag}: hint ${form.hint}`, form.hint === '3 til 12 tegn. Brug ikke dit rigtige navn.');
  check(
    `${tag}: first save note shown, no own names yet`,
    form.note === 'Navnet bliver dit. Din browser gemmer en kode, der viser, at det er dig.' &&
      !form.noteHidden &&
      form.ownHidden,
  );
  check(`${tag}: old 3 letter name prefilled (${form.value})`, form.value === 'ABC');
  const before = await store(first.page);
  check(`${tag}: no key in storage before the save click`, !before.kode && !before.navne);
  check(`${tag}: form fits the card`, (await layoutOk(page)).bad.length === 0);
  await sheetShot(page, `${tag}-1-form`);

  let text = await save(page, 'a!b');
  check(`${tag}: short name refused in the browser (${text})`, text === TEXT.format);
  check(`${tag}: no key after a refused name`, !(await store(page)).kode);
  const typed = await page.evaluate(() => {
    const input = document.querySelector('.nm');
    input.value = 'a b!?-c<d>';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return input.value;
  });
  check(`${tag}: input keeps only name characters (${typed})`, typed === 'a b-cd');
  const sentBefore = stub.log.filter(l => l.body && l.body.action === 'submit').length;

  text = await save(page, 'ABC');
  const kodeEl = await page.$('.saved .nm-kode');
  const shownKey = kodeEl ? await kodeEl.textContent() : '';
  const after = await store(page);
  check(
    `${tag}: first save message (${text.slice(0, 60)})`,
    text.startsWith('Gemt. Navnet er dit. Din navnekode: ') &&
      text.includes('Skriv den ned, så du kan få navnet igen på en ny telefon.'),
  );
  check(
    `${tag}: code shown as four groups (${shownKey})`,
    KEY_SHAPE.test(shownKey.replace(/-/g, '')) && /^\w{4}(-\w{4}){3}$/.test(shownKey),
  );
  check(
    `${tag}: key and name written after the server accepted (${JSON.stringify(after)})`,
    after.kode === shownKey.replace(/-/g, '') && after.navne === '["ABC"]' && after.navn === 'ABC',
  );
  const mine = await page.$$eval('.board li.me .nn', els => els.map(e => e.textContent));
  check(`${tag}: own row on the board ${mine}`, mine.includes('ABC'));
  check(`${tag}: saved view fits the card`, (await layoutOk(page)).bad.length === 0);
  await sheetShot(page, `${tag}-2-saved`);
  const code = after.kode;
  if (!REAL) {
    const sent = stub.log.filter(l => l.body && l.body.action === 'submit');
    check(
      `${tag}: key sent only with the save`,
      sent.length === sentBefore + 1 && sent[sent.length - 1].body.kode === code,
    );
    check(
      `${tag}: key sent nowhere else`,
      !stub.log.some(l => l.body && l.body.action !== 'submit' && l.body.kode),
    );
  }

  const second = await launchContext(browser, kind, size, makeStub() && stub, {});
  await openOver(second.page);
  text = await save(second.page, 'abc');
  const other = await store(second.page);
  const stillOpen = await second.page.evaluate(() => !document.querySelector('.save').hidden);
  check(`${tag}: a taken name is refused, form stays (${text})`, text === TEXT.taken && stillOpen);
  check(`${tag}: no key after a taken name`, !other.kode && !other.navne && !other.navn);
  check(
    `${tag}: focus back in the name field`,
    (await second.page.evaluate(() => document.activeElement.id)) === 'nm',
  );
  text = await save(second.page, 'Å-bleskive');
  check(
    `${tag}: another name works on the other browser (${text})`,
    text.startsWith('Gemt. Navnet er dit.'),
  );
  await closeOver(second.page);
  check(`${tag}: second browser problems ${second.problems}`, second.problems.length === 0);
  await second.context.close();

  await closeOver(page);
  await openOver(page);
  const again = await page.evaluate(() => ({
    value: document.querySelector('.nm').value,
    noteHidden: document.querySelector('.nm-note').hidden,
    own: [...document.querySelectorAll('.nm-pick')].map(b => b.textContent),
    slips: [...document.querySelectorAll('.nm-slip')].map(b => b.textContent),
  }));
  check(
    `${tag}: second visit: name prefilled, note gone, own names ${again.own}`,
    again.value === 'ABC' && again.noteHidden && again.own.join() === 'ABC',
  );
  check(`${tag}: Slip navnet button`, again.slips.join() === 'Slip navnet');
  text = await save(page, 'ABC');
  check(
    `${tag}: later save has no code (${text})`,
    /^Gemt\. Du er nr\. \d+ i dag\.$/.test(text) && !(await page.$('.saved .nm-kode')),
  );
  await closeOver(page);

  const names = ['Olle', 'Pia'];
  for (const name of names) {
    await openOver(page);
    text = await save(page, name);
    check(`${tag}: name ${name} saved (${text})`, text.startsWith('Gemt'));
    await closeOver(page);
  }
  await openOver(page);
  text = await save(page, 'Zed');
  const owned = JSON.parse((await store(page)).navne);
  check(
    `${tag}: fourth name refused (${text}), ${owned}`,
    text === TEXT.limit && owned.length === 3,
  );
  check(
    `${tag}: three names kept, no fourth ${(await store(page)).navne}`,
    (await store(page)).navne === '["ABC","Olle","Pia"]',
  );
  await page.click('.nm-pick >> nth=1');
  check(`${tag}: tapping an own name fills the field`, (await page.inputValue('.nm')) === 'Olle');
  check(
    `${tag}: no focus ring after a click`,
    await page.evaluate(
      () => !document.activeElement.matches('.nm-pick:focus-visible, .nm-slip:focus-visible'),
    ),
  );
  check(`${tag}: three names fit the card`, (await layoutOk(page)).bad.length === 0);
  const list = await page.$$eval('.nm-own li', items => items.map(i => i.textContent));
  check(`${tag}: three rows ${list}`, list.length === 3);
  await page.click('.nm-slip >> nth=2');
  const armed = await page.textContent('.nm-slip.sure');
  check(`${tag}: first press asks (${armed})`, armed === TEXT.confirm);
  check(
    `${tag}: confirm label fits`,
    (await layoutOk(page)).bad.length === 0 && !(await layoutOk(page)).overflow,
  );
  await sheetShot(page, `${tag}-3-names`);
  await page.click('.nm-slip.sure');
  await page.waitForFunction(
    () => document.querySelector('.saved').textContent === 'Navnet er slettet.',
  );
  const gone = await store(page);
  check(
    `${tag}: Pia deleted in the browser and on the server (${gone.navne})`,
    gone.navne === '["ABC","Olle"]' && !(await serverOwns(page, code)).includes('Pia'),
  );
  await closeOver(page);

  const third = await launchContext(browser, kind, size, stub, {});
  await openOver(third.page);
  await third.page.click('.nm-har summary');
  await sheetShot(third.page, `${tag}-4-recover-open`);
  const wrongShape = async value => {
    await third.page.fill('#nm-kode', value);
    await third.page.click('.nm-hent');
    await third.page.waitForFunction(() => !document.querySelector('.nm-hent').disabled);
    return third.page.textContent('.nm-fund');
  };
  check(`${tag}: a code of the wrong shape is refused`, (await wrongShape('abc')) === TEXT.code);
  check(
    `${tag}: an unknown code is refused`,
    (await wrongShape('ABCD-EFGH-JKLM-NPQR')) === TEXT.code,
  );
  check(`${tag}: no key kept after a wrong code`, !(await store(third.page)).kode);
  const spaced = `${code.slice(0, 4).toLowerCase()} ${code.slice(4, 8)}-${code.slice(8, 12)} ${code.slice(12)}`;
  const found = await wrongShape(spaced);
  check(`${tag}: recovery by code (${found})`, found === 'Du har fået 2 navne tilbage.');
  const recovered = await store(third.page);
  check(
    `${tag}: recovered key and names stored`,
    recovered.kode === code && recovered.navne === '["ABC","Olle"]',
  );
  check(`${tag}: field filled with the first name`, (await third.page.inputValue('.nm')) === 'ABC');
  check(
    `${tag}: own names listed after recovery`,
    (await third.page.$$eval('.nm-pick', b => b.length)) === 2 &&
      (await third.page.$eval('.nm-note', n => n.hidden)),
  );
  await sheetShot(third.page, `${tag}-5-recovered`);
  text = await save(third.page, 'Olle');
  check(`${tag}: recovered browser saves under its own name (${text})`, /^Gemt/.test(text));
  await closeOver(third.page);
  await openOver(third.page);
  await third.page.focus('.nm-slip >> nth=0');
  await third.page.keyboard.press('Enter');
  const kbArmed = await third.page.textContent('.nm-slip.sure');
  await third.page.keyboard.press('Enter');
  await third.page.waitForFunction(
    () => document.querySelector('.saved').textContent === 'Navnet er slettet.',
  );
  check(
    `${tag}: delete by keyboard, focus goes to the field`,
    kbArmed === TEXT.confirm &&
      (await third.page.evaluate(() => document.activeElement.id)) === 'nm',
  );
  await third.page.click('.nm-slip');
  await third.page.click('.nm-slip.sure');
  await third.page.waitForFunction(() => !localStorage.getItem('bmo-navnekode'));
  const empty = await store(third.page);
  check(
    `${tag}: deleting the last name removes the key (${JSON.stringify(empty)})`,
    !empty.kode && !empty.navne && !empty.navn,
  );
  check(
    `${tag}: server holds no names for the key`,
    (await serverOwns(third.page, code)).length === 0,
  );
  check(`${tag}: third browser problems ${third.problems}`, third.problems.length === 0);
  await third.context.close();

  const fourth = await launchContext(browser, kind, size, stub, {});
  await openOver(fourth.page);
  text = await save(fourth.page, 'Pia');
  check(`${tag}: a released name can be taken (${text})`, text.startsWith('Gemt. Navnet er dit.'));
  const single = (await store(fourth.page)).kode;
  await fourth.context.close();

  const fifth = await launchContext(browser, kind, size, stub, {});
  await openOver(fifth.page);
  text = await save(fifth.page, 'Bodil');
  const ownKey = (await store(fifth.page)).kode;
  check(`${tag}: the fifth browser has a name of its own`, /^Gemt/.test(text) && ownKey !== single);
  await closeOver(fifth.page);
  await openOver(fifth.page);
  await fifth.page.click('.nm-har summary');
  await fifth.page.fill('#nm-kode', single);
  await fifth.page.click('.nm-hent');
  await fifth.page.waitForFunction(() => !document.querySelector('.nm-hent').disabled);
  const one = await fifth.page.textContent('.nm-fund');
  check(`${tag}: recovery of one name says navn (${one})`, one === 'Du har fået 1 navn tilbage.');
  const both = await store(fifth.page);
  check(
    `${tag}: the own name is kept beside the recovered one (${both.navne})`,
    both.kode === single && both.navne === '["Pia","Bodil"]',
  );
  check(
    `${tag}: the server holds both names under the typed code`,
    (await fifth.page.inputValue('.nm')) === 'Pia' &&
      (await serverOwns(fifth.page, single)).join('|') === 'Pia|Bodil' &&
      (await serverOwns(fifth.page, ownKey)).length === 0,
  );
  text = await save(fifth.page, 'Bodil');
  check(`${tag}: the own name still saves after the recovery (${text})`, /^Gemt/.test(text));
  await fifth.context.close();

  check(`${tag}: problems ${first.problems}`, first.problems.length === 0);
  await first.context.close();
}

async function junkAndRefusal(browser, kind, size, label) {
  const stub = makeStub();
  const junk = await launchContext(browser, kind, size, stub, {
    seed: {
      'bmo-navne': JSON.stringify([
        '<img src=x onerror=alert(1)>',
        'Kaj',
        'Kaj',
        'a',
        { x: 1 },
        'Zoé',
      ]),
      'bmo-navnekode': 'abcd-efgh-jkln-pqrs',
      'bmo-navn': '<b>x</b>',
    },
  });
  await openOver(junk.page);
  const rows = await junk.page.$$eval('.nm-pick', b => b.map(x => x.textContent));
  const html = await junk.page.evaluate(() => document.querySelector('.nm-own').innerHTML);
  check(
    `${label}: junk in storage is dropped (${rows})`,
    rows.join() === 'Kaj,Zoé' && !html.includes('<img'),
  );
  check(`${label}: junk last name not prefilled`, (await junk.page.inputValue('.nm')) === '');
  check(`${label}: junk problems ${junk.problems}`, junk.problems.length === 0);
  await junk.context.close();

  const refuse = await launchContext(browser, kind, size, stub, { refuse: true });
  await openOver(refuse.page);
  let text = await save(refuse.page, 'Nilla');
  const keyText = await refuse.page.$eval('.saved .nm-kode', e => e.textContent).catch(() => '');
  const kept = await store(refuse.page);
  check(
    `${label}: storage refuses: saved, code still shown (${keyText}), nothing stored`,
    text.startsWith('Gemt. Navnet er dit.') &&
      KEY_SHAPE.test(keyText.replace(/-/g, '')) &&
      !kept.kode,
  );
  await closeOver(refuse.page);
  await openOver(refuse.page);
  text = await save(refuse.page, 'Nilla');
  check(
    `${label}: second save in the same page keeps ownership (${text})`,
    /^Gemt\./.test(text) && text !== TEXT.taken,
  );
  check(`${label}: refusal problems ${refuse.problems}`, refuse.problems.length === 0);
  await refuse.context.close();
}

const data = fs.mkdtempSync(path.join(os.tmpdir(), 'bmo-navne-'));
const server = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', path.join(ROOT, 'site')], {
  env: { ...process.env, BMO_DATA: data },
  stdio: 'ignore',
});
await wait(800);
const resetData = () => {
  if (!REAL) return;
  for (const file of fs.readdirSync(data))
    if (file !== 'secret.key') fs.rmSync(path.join(data, file), { force: true });
};
try {
  const sizes = [
    ['desk', 'desk', { width: 1440, height: 900 }],
    ['390', 'iphone', { width: 390, height: 844 }],
    ['320', 'iphone', { width: 320, height: 640 }],
  ];
  for (const [name, engine] of [
    ['chromium', chromium],
    ['webkit', webkit],
  ].filter(([name]) => !process.env.ENGINES || process.env.ENGINES.includes(name))) {
    const browser = await engine.launch();
    for (const [size, kind, viewport] of sizes) {
      if (process.env.SIZES && !process.env.SIZES.includes(size)) continue;
      const label = `${name} ${size}`;
      resetData();
      await scenario(
        browser,
        kind === 'desk' ? 'desk' : 'iphone',
        viewport,
        label.replace(' ', '-'),
      );
      resetData();
      if (size !== '320')
        await junkAndRefusal(browser, kind === 'desk' ? 'desk' : 'iphone', viewport, label);
    }
    await browser.close();
  }
} finally {
  server.kill();
}
finish();
