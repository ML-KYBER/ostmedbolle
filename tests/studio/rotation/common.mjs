import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { chromium } from '../../support/browsers.mjs';
import * as ref from '../../support/studio/e2e-reference.mjs';
import { addAuthenticator, call, join, waitState } from '../../support/studio/member-page.mjs';
import { importPlaces, setClock, startStudio, studioAdmin } from '../../support/studio/server.mjs';
import { createStudioSuite } from '../../support/studio/suite.mjs';
import { emptyFolder } from '../../support/server.mjs';
import { capture } from '../e2e/leaks.mjs';

export const { check, finish, step } = createStudioSuite();
export { call, ref, waitState };

export const HOME = '[data-skaerm="hjem"]';
export const PRINT = /^([0-9a-f]{4} ){7}[0-9a-f]{4}$/;
export const fromText = text => Buffer.from(text, 'base64url');

export const printOf = (...parts) =>
  createHash('sha256')
    .update(Buffer.concat(parts))
    .digest('hex')
    .slice(0, 32)
    .replace(/(.{4})(?=.)/g, '$1 ');

const UNSEALED = `
require_once getenv('STUDIO_APP') . '/stats.php';
$open = static fn(string $table, string $id, array $row): array => array_map(
    static fn(string $column): mixed => open_sealed($table, $column, $id, $row[$column]),
    array_combine(SEALED_COLUMNS[$table][1], SEALED_COLUMNS[$table][1]),
);
$rows = static fn(string $table, string $id): array => array_map(
    static fn(array $row): array => $open($table, (string) $row[$id], $row) + $row,
    db_rows('SELECT * FROM ' . $table),
);
$out = [
    'hold' => $rows('hold', 'nr'),
    'e2e' => $rows('e2e', 'passkey'),
    'kladde' => $rows('kladde', 'id'),
    'besoeg' => $rows('besoeg', 'id'),
    'aendring' => $rows('aendring', 'id'),
    'dage' => [],
    'timer' => [],
    'statistik' => null,
];
$conn = stats_db();
if ($conn !== null) {
    $all = static fn(string $sql): array => pdo_run($conn, $sql)->fetchAll();
    $box = static fn(array $row): array => ['boks' => b64u($row['boks'])] + $row;
    $out['dage'] = array_map($box, $all('SELECT dag, rev, boks FROM dag ORDER BY dag'));
    $out['timer'] = array_map($box, $all('SELECT id, t, boks FROM time ORDER BY id'));
    $key = stats_key($conn);
    $out['statistik'] = $key === null ? null : b64u($key);
}
array_walk_recursive($out, static function (mixed &$value): void {
    if (is_string($value) && !mb_check_encoding($value, 'UTF-8')) {
        $value = null;
    }
});
echo json_encode($out);`;

/** Studio with a browser that opens a page for each member, on a phone of their own. */
export async function setUp() {
  const data = emptyFolder('studio-data');
  const env = { BMO_DATA: data, STUDIO_NODE: process.execPath };
  const studio = await startStudio({ data, env });
  importPlaces(studio.env);
  const php = (code, ...args) => {
    const run = spawnSync(
      'php',
      ['-r', `require getenv('STUDIO_APP') . '/start.php'; ${code}`, '--', ...args],
      { env: studio.env, encoding: 'utf8', maxBuffer: 2 ** 26 },
    );
    if (run.status !== 0) throw new Error(run.stderr || run.stdout);
    return run.stdout;
  };
  const cli = (...args) => studioAdmin(studio.env, args).stdout;
  // At noon the day has hours behind it, whatever time the test runs.
  const offset = Number(php("echo strtotime('today 12:20') - time();"));
  setClock(studio.data, offset);
  const browser = await chromium.launch();
  const errors = [];
  const prf = {};

  const open = async (who, device) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.exposeBinding('__e2eTest', (source, kind, value) => {
      if (kind === 'prf') prf[who] = Buffer.from(value, 'hex');
    });
    await context.addInitScript(capture);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(`${who}: ${error.message}`));
    await addAuthenticator(page, device);
    return page;
  };
  const joinAs = async (who, name, device) => {
    const page = await open(who, device);
    const code = /#invit=([A-Za-z0-9_-]{43})/.exec(cli('inviter', name))[1];
    await join(page, studio.base, code);
    return page;
  };
  /** What the server has, with its own seal taken off. */
  const stored = () => JSON.parse(php(UNSEALED));
  /** The team's secret, worked out here from the Face ID secret of one member's phone. */
  const secretOf = (who, passkey) => {
    const { hold } = ref.aad;
    const row = stored().e2e.find(item => item.passkey === passkey);
    const bundle = ref.openSk(ref.deviceKey(prf[who]), passkey, fromText(row.sk));
    return ref.unwrap(fromText(row.hold), bundle, hold(row.hold_nr, passkey));
  };
  const prfOf = who => [...prf[who]];
  const close = async () => {
    await browser.close();
    await studio.close();
  };
  return { studio, offset, php, cli, open, joinAs, stored, secretOf, prfOf, errors, close };
}

/** Presses the button of the sheet that asks for Face ID, and gives what it asked for. */
export async function faceId(page) {
  await page.waitForSelector('.trin-ark', { timeout: 15000 });
  const text = await page.textContent('.trin-ark .sub');
  await page.click('.trin-ark .knapper .btn:not(.papir)');
  await page.waitForSelector('.trin-ark', { state: 'detached', timeout: 15000 });
  return text;
}

/** Confirms one kind of action, as the page itself does when the server asks for it. */
export async function confirmFor(page, kind) {
  await page.evaluate(which => {
    import('/assets/js/keys/step-up.js').then(({ stepUp }) => stepUp(which));
  }, kind);
  return faceId(page);
}

export const shownPrint = async (page, within) =>
  (await page.locator(`${within} .aftryk-felt`).textContent()).trim();

export const go = (page, hash) =>
  page.evaluate(to => import('/assets/js/core/shell.js').then(shell => shell.navigate(to)), hash);

/** A button on Hjem, which stays behind when a sheet is open. */
export const button = (page, text) => page.locator(`${HOME} button:has-text("${text}")`);
export const inSheet = (page, text) => page.locator(`.ark button:has-text("${text}")`);

/** Runs code in the page with Studio's own modules at hand. */
export const inPage = (page, fn, arg) =>
  page.evaluate(`(async () => {
    const [keys, api, stats, state] = await Promise.all([
      import('/assets/js/keys/e2e-keys.js'),
      import('/assets/js/core/api-client.js'),
      import('/assets/js/stats/stats-data.js'),
      import('/assets/js/core/state.js'),
    ]);
    return (${fn.toString()})({ keys, api, stats, state: state.state }, ${JSON.stringify(arg ?? null)});
  })()`);

/** What a draft says on one member's phone. */
export const readDraft = (page, id) =>
  inPage(
    page,
    async ({ keys, api }, which) => {
      const { kladder } = await api.get('kladder');
      return (await keys.openDraft(which, kladder.find(row => row.id === which).boks)).navn;
    },
    id,
  );

export const shared = {};
