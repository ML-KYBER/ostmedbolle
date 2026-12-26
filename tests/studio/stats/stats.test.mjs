import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { chromium } from '../../support/browsers.mjs';
import { startStudio, studioCopy } from '../../support/studio-server.mjs';
import { setTimeout as pause } from 'node:timers/promises';
import { emptyFolder } from '../../support/server.mjs';
import { check, counter, finish, shared } from './common.mjs';
import { counting, theFirstMember } from './the-team-key-and-the-counter.mjs';
import { loading, pruning, savingIsRefused } from './days-are-stored-sealed.mjs';
import { newsletterList } from './the-newsletter-list.mjs';
import { aWaitingMember, theScreen } from './the-statistics-screen.mjs';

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

function watch() {
  document.addEventListener('securitypolicyviolation', event =>
    window.__statsTest(`${event.violatedDirective} ${event.blockedURI}`),
  );
}

async function main() {
  const site = studioCopy();
  const data = emptyFolder('studio-stats');
  const dbFile = path.join(data, 'stat.sqlite');
  const studio_ = await startStudio({ build: site, data, env: { BMO_DATA: data } });
  const { base, env } = studio_;

  const php = (code, input) => {
    const run = spawnSync('php', ['-r', code], {
      encoding: 'utf8',
      input: JSON.stringify(input ?? null),
      timeout: 30000,
      env,
    });
    if (run.status !== 0) throw new Error(`php: ${run.stderr || run.stdout}`);
    return run.stdout;
  };
  const read = '$in = json_decode(stream_get_contents(STDIN), true);';
  const open = `$db = new PDO('sqlite:' . getenv('BMO_DATA') . '/stat.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]); $db->exec('PRAGMA busy_timeout = 5000');`;
  const studio = "require getenv('STUDIO_APP') . '/start.php';";
  const sql = (query, params = []) =>
    JSON.parse(
      php(
        `${open} ${read} $s = $db->prepare($in[0]); $s->execute($in[1]); echo json_encode($s->fetchAll(PDO::FETCH_ASSOC));`,
        [query, params],
      ),
    );
  const insert = (t, counts) =>
    php(
      `${open} ${read} $add = $db->prepare('INSERT INTO taeller (t, felt, vaerdi, n) VALUES (?, ?, ?, ?) ON CONFLICT (t, felt, vaerdi) DO UPDATE SET n = n + excluded.n'); foreach ($in['c'] as $f => $vs) { foreach ($vs as $v => $n) { $add->execute([$in['t'], $f, (string) $v, $n]); } }`,
      { t, c: counts },
    );
  const count = (side, headers) =>
    php(
      `require '${counter}'; ${read} $_SERVER = [...$_SERVER, ...$in[1]]; count_page_view(page_view($in[0]));`,
      [side, headers],
    );
  const cli = (...args) => {
    const run = spawnSync('php', [path.join(site, 'app/studio_admin.php'), ...args], {
      encoding: 'utf8',
      timeout: 30000,
      env,
    });
    return run.stdout ?? '';
  };
  const inviteCode = name => /#invit=([A-Za-z0-9_-]{43})/.exec(cli('inviter', name))?.[1];

  const record = { bodies: [], errors: [], violations: [] };
  const browser = await chromium.launch();
  const contexts = [];
  const openPage = async who => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    contexts.push(context);
    await context.exposeBinding('__statsTest', (source, value) => record.violations.push(value));
    await context.addInitScript(watch);
    const page = await context.newPage();
    page.on('request', request =>
      record.bodies.push({ who, url: request.url(), body: request.postData() ?? '' }),
    );
    page.on('pageerror', error => record.errors.push(`${who}: ${error.message}`));
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: AUTHENTICATOR });
    return page;
  };
  const join = async (page, code) => {
    await page.goto(`${base}/#invit=${code}`);
    await page.waitForSelector('#invit:not([hidden])', { timeout: 10000 });
    await page.click('#invit-knap');
    await page.waitForSelector('body[data-vis="app"]', { timeout: 20000 });
  };
  const waitState = async (page, test) => {
    let last = null;
    for (let attempt = 0; attempt < 150; attempt += 1) {
      last = await page.evaluate(() =>
        import('/assets/js/core/state.js').then(({ state }) => ({
          locked: state.locked,
          reason: state.lockReason ?? null,
        })),
      );
      if (test(last)) return last;
      await pause(100);
    }
    return last;
  };
  const call = (page, h, body, query = '') =>
    page.evaluate(
      ([url, payload]) =>
        fetch(
          url,
          payload === null
            ? {}
            : {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              },
        ).then(async response => ({ status: response.status, body: await response.json() })),
      [`/api.php?h=${h}${query}`, body ?? null],
    );
  const mods = (page, fn, arg) =>
    page.evaluate(`(async () => {
      const m = window.__statsModules ?? (window.__statsModules = {
        keys: await import('/assets/js/keys/e2e-keys.js'),
        stats: await import('/assets/js/stats/stats-data.js'),
        b64: await import('/assets/js/core/base64url.js'),
        log: await import('/assets/js/security/log-lines.js'),
        shell: await import('/assets/js/core/shell.js'),
      });
      return (${fn.toString()})(m, ${JSON.stringify(arg ?? null)});
    })()`);
  const go = (page, hash) => mods(page, (m, target) => m.shell.navigate(target), hash);
  const signGem = (page, body) =>
    mods(
      page,
      async (m, payload) => {
        const text = `bmo-stat/v1/gem|${payload.dage.map(day => `${day.dag}.${day.rev}.${day.boks}`).join(',')}|${payload.timer.join(',')}`;
        return { ...payload, sig: m.b64.encode(await m.keys.signers().ed(text)) };
      },
      body,
    );
  const gem = async (page, body) => call(page, 'statistik-gem', await signGem(page, body));
  const sent = (who, h) =>
    record.bodies.filter(item => item.who === who && new URL(item.url).searchParams.get('h') === h)
      .length;

  try {
    await run({
      base,
      data,
      dbFile,
      php,
      studio,
      read,
      sql,
      insert,
      count,
      inviteCode,
      openPage,
      join,
      waitState,
      call,
      mods,
      go,
      gem,
      signGem,
      open,
      sent,
      record,
    });
  } catch (error) {
    check('no exception', false, error?.stack ?? error);
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    await browser.close();
  }
  finish();
}

async function run(t) {
  shared.t = t;
  await theFirstMember();
  await counting();
  await loading();
  await savingIsRefused();
  await pruning();
  await newsletterList();
  await aWaitingMember();
  await theScreen();
}

main();
