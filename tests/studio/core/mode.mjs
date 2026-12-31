import fs from 'node:fs';
import path from 'node:path';
import { emptyFolder, serve } from '../../support/server.mjs';
import { studioCopy } from '../../support/studio/server.mjs';
import { createStudioClient } from '../../support/studio/client.mjs';
import { poll } from '../../support/studio/suite.mjs';
import { ROOT } from '../../support/paths.mjs';
import { admin, check, failure, php } from './common.mjs';

async function theBuiltInServerNeedsTheTestMode() {
  const site = studioCopy();
  const data = path.join(emptyFolder('studio-core-mode'), 'studio');
  let log = '';
  const server = await serve({
    root: path.join(site, 'public'),
    router: path.join(ROOT, 'tests/support/studio/router.php'),
    env: { STUDIO_MODE: undefined, STUDIO_DATA: data },
    onError: chunk => (log += chunk),
  });
  const port = new URL(server.address).port;
  const answer = await createStudioClient(port).request('h=puls');
  await poll(() => log.includes('studio: '), 2000);
  server.stop();
  check('mode: the built-in server without it is 500', failure(answer, 500, 'server'), answer.text);
  check('mode: the log says why', /studio: the built-in server .*STUDIO_MODE=test/.test(log), log);
  check(
    'mode: and no data folder is made',
    !fs.existsSync(data) && !fs.existsSync(path.join(site, 'data')),
  );
}

function anUnknownValueIsRefused() {
  const data = path.join(emptyFolder('studio-core-mode'), 'studio');
  for (const mode of ['prod', '']) {
    const run = admin(data, ['noegler', 'vis'], { STUDIO_MODE: mode });
    check(
      `mode: "${mode}" is refused on the command line`,
      run.status === 1 &&
        run.stdout === '' &&
        run.stderr === 'studio: STUDIO_MODE must be production or test\n' &&
        !fs.existsSync(data),
      run.stdout + run.stderr,
    );
  }
}

function productionIsTheDefault() {
  const data = emptyFolder('studio-core-mode');
  fs.writeFileSync(path.join(data, 'test-offset'), '40000000', { mode: 0o600 });
  const code = `require getenv('STUDIO_APP') . '/start.php';
    echo json_encode([config('origin'), abs(now() - time()) < 5]);`;
  const ask = mode =>
    php('-r', [code], {
      STUDIO_MODE: mode,
      STUDIO_DATA: data,
      STUDIO_APP: path.join(studioCopy(), 'app'),
    }).stdout;
  const real = JSON.stringify(['https://studio.ostmedbolle.dk', true]).replaceAll('/', '\\/');
  for (const mode of [undefined, 'production']) {
    const said = ask(mode);
    check(`mode: ${mode ?? 'unset'} is production, without the test clock`, said === real, said);
  }
}

function theRulesTakeAVersionAndAServer() {
  const code = `require $argv[1] . '/guard.php';
    echo json_encode([
      'old' => [php_refusal(70400, '7.4.33'), php_refusal(80499, '8.4.99')],
      'new' => [php_refusal(80500, '8.5.0'), php_refusal(80600, '8.6.0')],
      'web' => mode_refusal('test', 'fpm-fcgi'),
      'live' => [mode_refusal(false, 'fpm-fcgi'), mode_refusal('production', 'apache2handler')],
    ]);`;
  const said = JSON.parse(
    php('-r', [code, '--', path.join(studioCopy(), 'app')], {}).stdout || '{}',
  );
  check(
    'php: below 8.5 is refused, with both versions named',
    said.old?.[0] === 'PHP 8.5 or newer is needed, found 7.4.33' &&
      said.old[1]?.endsWith('found 8.4.99') &&
      said.new?.every(answer => answer === null),
    said,
  );
  check(
    'mode: the test mode is refused on any other web server',
    /only for the built-in server/.test(said.web) && said.live?.every(answer => answer === null),
    said,
  );
}

export async function theModeIsStated() {
  await theBuiltInServerNeedsTheTestMode();
  anUnknownValueIsRefused();
  productionIsTheDefault();
  theRulesTakeAVersionAndAServer();
}
