import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import {
  LOST,
  closeOver,
  openCard,
  openOver,
  save,
  serverOwns,
  store,
} from '../../../support/games/name-card.mjs';
import { makeStub } from '../../../support/games/name-stub.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';

const BASE = await siteAddress();
const FIRST_SAVE = 'Gemt. Navnet er dit. Din navnekode: ';
const NOT_SAVED = 'Scoren kunne ikke gemmes. Prøv igen.';
const { part, finish } = createSuite();

/** A stand-in that saves a game once, as the server does, and can be told how to answer next. */
const makeSlowStub = () => {
  const stub = makeStub();
  const { handle } = stub;
  const used = new Set();
  const plans = { GET: [], submit: [] };
  stub.next = (kind, plan) => plans[kind].push(plan);
  stub.keys = () =>
    stub.log.filter(({ body }) => body?.action === 'submit').map(({ body }) => body.kode);
  const answer = (method, body) => {
    if (body?.action !== 'submit') return handle(method, body);
    if (used.has(body.token)) {
      stub.log.push({ method, body });
      return [400, { error: 'token' }];
    }
    const saved = handle(method, body);
    if (saved[0] === 200) used.add(body.token);
    return saved;
  };
  stub.handle = (method, body) => {
    const plan = plans[method === 'GET' ? 'GET' : body?.action]?.shift();
    return plan ? plan(() => answer(method, body)) : answer(method, body);
  };
  return stub;
};

const held = () => {
  let release;
  const gate = new Promise(resolve => {
    release = resolve;
  });
  return { release, plan: work => gate.then(work) };
};

const settle = page => page.waitForTimeout(250);

const card = page =>
  page.evaluate(() => ({
    names: [...document.querySelectorAll('.board .nn')].map(name => name.textContent),
    empty: document.querySelector('.board .empty')?.textContent ?? '',
    form: !document.querySelector('.save').hidden,
    button: !document.querySelector('.save button[type=submit]').disabled,
    saved: document.querySelector('.saved').hidden
      ? ''
      : document.querySelector('.saved').textContent,
  }));

const lostAnswer = async (open, check) => {
  const stub = makeSlowStub();
  const visit = await open(stub);
  const { page } = visit;
  await openOver(page);
  stub.next('submit', work => {
    work();
    return LOST;
  });
  check('a lost answer says that it failed', (await save(page, 'Kaj')) === NOT_SAVED);
  const { kode } = await store(page);
  check('the key is kept, the name has it', stub.owned(kode).join() === 'Kaj', kode);
  const again = await save(page, 'Kaj');
  const now = await card(page);
  check(
    'the second try finds the saved name and shows its code',
    again.startsWith(FIRST_SAVE) && again.replace(/-/g, '').includes(kode) && !now.form,
    { again, now },
  );
  check('and the board', now.names.join() === 'Kaj', now);
  check('the browser knows the name', (await store(page)).navne === '["Kaj"]');
  await visit.close();
};

const lostAnswerAndReload = async (open, check) => {
  const stub = makeSlowStub();
  const visit = await open(stub);
  const { page } = visit;
  await openOver(page);
  stub.next('submit', work => {
    work();
    return LOST;
  });
  await save(page, 'Kaj');
  await page.reload();
  await page.waitForSelector('.gade .uk', { timeout: 45000 });
  await openOver(page);
  check(
    'after a reload the note still says that the name will be yours',
    await page.isVisible('.nm-note'),
  );
  const text = await save(page, 'Kaj');
  check('and the next game is saved under the name', text.startsWith(FIRST_SAVE), text);
  await visit.close();
};

const failedSave = async (open, check) => {
  const stub = makeSlowStub();
  const visit = await open(stub);
  const { page } = visit;
  await openOver(page);
  stub.next('submit', () => [500, '']);
  check('a failed save says so', (await save(page, 'Kaj')) === NOT_SAVED);
  const { kode } = await store(page);
  const text = await save(page, 'Kaj');
  check('the second try is the first save', text.startsWith(FIRST_SAVE), text);
  check('with the same key', stub.keys().at(-1) === kode, { kode, sent: stub.keys() });
  await visit.close();
};

const namesWithoutKey = async (open, check) => {
  const visit = await open(makeSlowStub(), { store: { 'bmo-navne': '["Kaj"]' } });
  await openOver(visit.page);
  const text = await save(visit.page, 'Kaj');
  check('a new key is shown, also beside an old name', text.startsWith(FIRST_SAVE), text);
  await visit.close();
};

const lateBoard = async (open, check) => {
  const stub = makeSlowStub();
  const visit = await open(stub);
  const { page } = visit;
  const rows = name => ({ day: [{ n: name, s: 3 }], all: [{ n: name, s: 3 }] });
  for (const [what, late] of [
    ['the list', [200, rows('Gammel')]],
    ['the failure', [500, '']],
  ]) {
    const [first, second] = [held(), held()];
    stub.next('GET', () => first.plan(() => late));
    stub.next('GET', () => second.plan(() => [200, rows('Ny')]));
    await openOver(page, 'ost');
    await closeOver(page);
    await openOver(page, 'fang');
    first.release();
    await settle(page);
    const waiting = await card(page);
    check(`${what} of the game before is not shown`, waiting.empty === 'Henter listen...', waiting);
    second.release();
    await settle(page);
    const now = await card(page);
    check(`the new list is, after ${what}`, now.names.join() === 'Ny', now);
    await closeOver(page);
  }
  await visit.close();
};

const lateSave = async (open, check) => {
  const stub = makeSlowStub();
  const visit = await open(stub);
  const { page } = visit;
  const first = held();
  stub.next('submit', first.plan);
  await openOver(page, 'ost');
  await page.fill('.nm', 'Kaj');
  await page.click('.save button[type=submit]');
  await closeOver(page);
  await openOver(page, 'fang');
  const before = await card(page);
  check('a new game can be saved while the last one is on its way', before.button, before);
  first.release();
  await settle(page);
  const after = await card(page);
  check(
    'the late answer leaves the form and the message of the new game alone',
    after.form && after.button && after.saved === '',
    after,
  );
  const { kode, navne } = await store(page);
  check('but the name is remembered', navne === '["Kaj"]', navne);
  check('and is ours', (await serverOwns(page, kode)).join() === 'Kaj');
  const text = await save(page, 'Kaj');
  check('the next save shows the code nobody has seen yet', text.startsWith(FIRST_SAVE), text);
  await closeOver(page);
  await openOver(page, 'ost');
  const third = await save(page, 'Kaj');
  check('once', /^Gemt\. Du er nr\. \d+ i dag\.$/.test(third), third);

  const refused = held();
  stub.next('submit', () => refused.plan(() => [429, { error: 'rate' }]));
  await closeOver(page);
  await openOver(page, 'ost');
  await page.click('.save button[type=submit]');
  await closeOver(page);
  await openOver(page, 'fang');
  refused.release();
  await settle(page);
  const last = await card(page);
  check('a late refusal is not shown on the new game', last.form && last.saved === '', last);
  await visit.close();
};

for (const [label, engine, device] of [
  ['chromium desk', chromium, { viewport: { width: 1440, height: 900 } }],
  ['webkit 390', webkit, devices['iPhone 13']],
]) {
  const browser = await engine.launch();
  const open = (stub, more) => openCard(browser, BASE, device, stub, more);
  for (const [name, run] of Object.entries({
    lostAnswer,
    lostAnswerAndReload,
    failedSave,
    namesWithoutKey,
    lateBoard,
    lateSave,
  }))
    await run(open, part(`${label} ${name}`));
  await browser.close();
}
finish();
