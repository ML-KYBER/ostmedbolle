import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { RESULTS, ROOT } from '../../../support/paths.mjs';
import { emptyFolder, serve } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openVisitor } from '../../../support/visitor.mjs';

export const { check, finish } = createSuite();

export const shots = path.join(RESULTS, 'natbyg3');
export const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';
export const BODY_START = 'Vi vil gerne vide, hvor mange der kigger forbi';

// The statistics count nothing before the Studio has handed the server its public key.
const MAKE_STATS_KEY =
  'require "studio/app/config.php"; require "studio/app/stats.php"; $db = stats_db(true); $s = $db->prepare("INSERT INTO noegle (id, pk, sat) VALUES (1, ?, ?)"); $s->bindValue(1, sodium_crypto_scalarmult_base(random_bytes(32)), PDO::PARAM_LOB); $s->bindValue(2, time()); $s->execute();';

/** The site with statistics that are ready to count, and a look into what they stored. */
export const startServer = async () => {
  const data = emptyFolder('dialogue');
  execFileSync('php', ['-r', MAKE_STATS_KEY], {
    cwd: ROOT,
    env: { ...process.env, BMO_DATA: data },
  });
  const { address, stop } = await serve({ env: { BMO_DATA: data } });
  const query = (file, sql) =>
    fs.existsSync(path.join(data, file))
      ? execFileSync('sqlite3', [path.join(data, file), sql], { encoding: 'utf8' }).trim()
      : '';
  return {
    base: address,
    stop,
    records: () =>
      query('samtykke.sqlite', 'SELECT valg, version FROM samtykke ORDER BY rowid')
        .split('\n')
        .filter(Boolean),
    reset: () => {
      execFileSync('sqlite3', [
        path.join(data, 'stat.sqlite'),
        'DELETE FROM taeller; DELETE FROM minut;',
      ]);
      if (fs.existsSync(path.join(data, 'samtykke.sqlite')))
        execFileSync('sqlite3', [path.join(data, 'samtykke.sqlite'), 'DELETE FROM samtykke;']);
    },
  };
};

const privacySignal = () =>
  Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {
    get: () => true,
    configurable: true,
  });

/** A first visit that has not been asked about statistics; `quiet` keeps the card away. */
export const newPage = async (browser, address, options = {}) => {
  const { gpc, dark, quiet = true, reduce, ...rest } = options;
  const visitor = await openVisitor(browser, address, {
    device: {
      viewport: { width: 1440, height: 900 },
      userAgent: CHROME,
      ...(reduce ? { reducedMotion: 'reduce' } : {}),
      ...rest,
    },
    first: true,
    dark,
    store: { 'bmo-rum': '1', 'bmo-by': '1' },
    session: quiet ? { 'bmo-samtykke-vist': '1' } : {},
  });
  const { context, page, troubles } = visitor;
  if (gpc) await context.addInitScript(privacySignal);
  const sent = [];
  page.on('request', request => {
    const url = request.url();
    if (url.includes('/api/stat.php') || url.includes('/api/samtykke.php'))
      sent.push(
        `${request.method()} ${new URL(url).pathname} ${(request.postData() ?? '').replace(/"id":"[^"]*"/, '"id":"X"')}`,
      );
  });
  return { context, page, problems: troubles, sent };
};

export const box = page => page.locator('.dialogue');

export const stored = page =>
  page.evaluate(() => JSON.parse(localStorage.getItem('bmo-samtykke') ?? 'null'));

export const shape = value =>
  value
    ? {
        keys: Object.keys(value).sort().join(),
        v: value.v,
        valg: value.valg,
        id: Boolean(value.id),
        fresh: Math.abs(Date.now() - value.tid) < 60000,
      }
    : null;

export async function ask(page) {
  await page.evaluate(() => {
    window.__r = undefined;
    import('/assets/js/town/counter.js')
      .then(module => module.askToCount())
      .then(value => {
        window.__r = value === null ? 'null' : value;
      });
  });
}

export const result = page => page.evaluate(() => window.__r);

export async function waitBox(page, timeout = 6000) {
  try {
    await page.waitForSelector('.dialogue:not(.vent)', { timeout });
    await page.waitForTimeout(450);
    return true;
  } catch {
    return false;
  }
}

export async function waitResult(page, timeout = 4000) {
  try {
    await page.waitForFunction(() => window.__r !== undefined, null, { timeout });
  } catch {}
  return result(page);
}

export async function boxes(page) {
  return page.locator('.dialogue').count();
}

export async function openBox(page, base, path = '/indeks/') {
  await page.goto(`${base}${path}`);
  await page.waitForTimeout(400);
  await ask(page);
  return waitBox(page);
}

const coverLimit = ({ width, height }) => {
  if (width <= 480) return 0.63;
  return height < 640 ? 0.52 : 0.46;
};

export async function layout(label, page, phone) {
  const yes = box(page).getByRole('button', { name: 'Ja tak' });
  const no = box(page).getByRole('button', { name: 'Nej tak' });
  const [a, b] = [await yes.boundingBox(), await no.boundingBox()];
  check(
    `${label}: both answers are the same size`,
    a && b && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1,
    JSON.stringify([a, b]),
  );
  check(
    `${label}: both answers are at least 44 px tall`,
    a && a.height >= 44 && b.height >= 44,
    a?.height,
  );
  check(
    `${label}: both answers sit in one row`,
    a && b && Math.abs(a.y - b.y) < 2,
    JSON.stringify([a, b]),
  );
  const look = await Promise.all(
    [yes, no].map(button =>
      button.evaluate(el =>
        [
          'backgroundColor',
          'color',
          'borderTopColor',
          'borderTopWidth',
          'boxShadow',
          'fontWeight',
          'fontSize',
        ]
          .map(name => getComputedStyle(el)[name])
          .join('|'),
      ),
    ),
  );
  check(`${label}: both answers look the same`, look[0] === look[1], look.join(' / '));
  await placement(label, page, phone);
}

async function placement(label, page, phone) {
  const size = page.viewportSize();
  const rect = await box(page).boundingBox();
  check(
    `${label}: the box fits the screen`,
    rect &&
      rect.x >= 0 &&
      rect.x + rect.width <= size.width + 0.5 &&
      rect.y >= 0 &&
      rect.y + rect.height <= size.height,
    JSON.stringify(rect),
  );
  const cap = coverLimit(size);
  check(
    `${label}: the box covers at most about 45 percent`,
    rect && rect.height <= size.height * cap,
    `${rect?.height} of ${size.height}`,
  );
  check(
    `${label}: no sideways scroll`,
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  check(
    `${label}: the box is fixed to the screen`,
    (await box(page).evaluate(el => getComputedStyle(el).position)) === 'fixed',
  );
  const tab = await box(page).locator('.dialogue-navn').boundingBox();
  check(
    `${label}: the name tab is on screen`,
    tab && tab.x >= 0 && tab.x + tab.width <= size.width && tab.y >= 0,
    JSON.stringify(tab),
  );
  check(
    `${label}: there are two choices`,
    (await box(page).locator('button.dialogue-knap').count()) === 2,
  );
  if (phone)
    check(
      `${label}: the box sits inside the safe bottom`,
      rect.y + rect.height <= size.height - 4,
      JSON.stringify(rect),
    );
}
