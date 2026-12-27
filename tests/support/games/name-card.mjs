import { openVisitor } from '../visitor.mjs';

// The name field on the card after a game: opening it, saving, and what the browser keeps.
export const openOver = async (page, id = 'ost') => {
  const start = await page.evaluate(
    id =>
      fetch('api/score.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start', game: id }),
      }).then(r => r.json()),
    id,
  );
  const score = 7;
  await page.evaluate(
    async ({ id, token, score }) => {
      const [{ state }, { createRun }, { gameOver }] = await Promise.all([
        import('/assets/js/front/state.js'),
        import('/assets/js/games/run.js'),
        import('/assets/js/games/session.js'),
      ]);
      const run = createRun(id);
      run.token = token;
      run.game = { score };
      run.over = true;
      state.run = run;
      state.gameId = id;
      state.gameModule = { stop() {}, update() {}, draw() {} };
      state.mode = 'play';
      gameOver();
    },
    { id, token: start.token, score },
  );
  await page.waitForSelector('.over:not([hidden])');
  await page.waitForTimeout(700);
};

export const closeOver = page =>
  page.evaluate(() => {
    document.querySelector('.over').hidden = true;
  });

export const store = page =>
  page.evaluate(() => ({
    kode: localStorage.getItem('bmo-navnekode'),
    navne: localStorage.getItem('bmo-navne'),
    navn: localStorage.getItem('bmo-navn'),
  }));

const savedText = page => page.evaluate(() => document.querySelector('.saved').textContent);

export const save = async (page, name) => {
  await page.fill('.nm', name);
  await page.click('.save button[type=submit]');
  await page.waitForFunction(() => !document.querySelector('.save button[type=submit]').disabled);
  await page.waitForTimeout(50);
  return savedText(page);
};

export const serverOwns = (page, kode) =>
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

export const layoutOk = page =>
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

// The score endpoint is answered with refusals on purpose; the browser reports each of them.
const REFUSALS = /status of 4\d\d|^4\d\d /;

const refuseStorage = () => {
  Storage.prototype.setItem = function () {
    throw new DOMException('refused', 'QuotaExceededError');
  };
};

/** What the stand-in answers when the connection goes before the answer is there. */
export const LOST = Symbol('lost');

/** A browser of its own, on the town, with the stand-in for the score endpoint. */
export const openCard = async (browser, base, device, stub, { store: kept, refuse } = {}) => {
  const visit = await openVisitor(browser, base, {
    device,
    store: kept,
    session: { 'by-klar': '1' },
  });
  const { context, page } = visit;
  if (refuse) await context.addInitScript(refuseStorage);
  await context.route('**/api/score.php*', async route => {
    const request = route.request();
    const body = request.method() === 'POST' ? JSON.parse(request.postData() || '{}') : null;
    const answer = await stub.handle(request.method(), body);
    if (answer === LOST) return route.abort();
    const [status, data] = answer;
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
  });
  await page.goto(`${base}/`, { referer: `${base}/pitch/` });
  await page.waitForSelector('.gade .uk', { timeout: 45000 });
  const problems = async () => [
    ...visit.troubles.filter(text => !REFUSALS.test(text)),
    ...(await visit.violations()),
  ];
  return { ...visit, problems };
};

export const noProblems = async (check, name, visit) => {
  const found = await visit.problems();
  check(name, found.length === 0, found);
};
