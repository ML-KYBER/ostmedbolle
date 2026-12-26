import fs from 'node:fs';
import path from 'node:path';
import { check, failures, finish, server, serverLog, site } from './common.mjs';
import { httpIsStrict, theSetupAndSchema } from './setup-and-http.mjs';
import { sessionsAreSealed } from './sessions.mjs';
import { keysRotate, sealingAndLookups, theLogbookIsAChain } from './sealing-and-the-logbook.mjs';
import { postQuantumBoxes } from './post-quantum-boxes.mjs';

const TEST_ACTIONS = `<?php
declare(strict_types=1);
return [
    'test-ind' => ['method' => 'GET', 'needs' => 'session', 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['session' => $s]],
    'test-trin' => ['method' => 'GET', 'needs' => 'stepup', 'limit' => null, 'run' => static fn (array $b, ?array $s): array => []],
    'test-mark' => ['method' => 'POST', 'needs' => 'session', 'limit' => null, 'run' => static function (array $b, ?array $s): array { stepup_mark(); return []; }],
    'test-begin' => ['method' => 'POST', 'needs' => null, 'limit' => null, 'run' => static function (array $b, ?array $s): array { session_begin($b['medlem'], $b['passkey']); return []; }],
    'test-end' => ['method' => 'POST', 'needs' => 'session', 'limit' => null, 'run' => static function (array $b, ?array $s): array { session_end(); return []; }],
    'test-graense' => ['method' => 'GET', 'needs' => null, 'limit' => ['test', 3, 60], 'run' => static fn (array $b, ?array $s): array => []],
    'test-kast' => ['method' => 'GET', 'needs' => null, 'limit' => null, 'run' => static function (array $b, ?array $s): array { echo 'LAEK'; throw new RuntimeException('hemmelig detalje'); }],
    'test-ekko' => ['method' => 'POST', 'needs' => null, 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['ekko' => $b]],
];
`;

fs.writeFileSync(path.join(site, 'app/actions/zz-test.php'), TEST_ACTIONS);

fs.writeFileSync(path.join(site, 'app/actions/zz-kaputt.php'), "<?php\nreturn ['kaputt' => [\n");

fs.writeFileSync(
  path.join(site, 'app/actions/zz-forkert.php'),
  "<?php\nreturn ['forkert' => ['method' => 'GET']];\n",
);

try {
  await theSetupAndSchema();
  await httpIsStrict();
  await sessionsAreSealed();
  await sealingAndLookups();
  await theLogbookIsAChain();
  await keysRotate();
  await postQuantumBoxes();
} catch (error) {
  check('no crash', false, String(error?.stack ?? error));
} finally {
  await server.close();
}

if (failures() > 0 && process.env.STUDIO_LOG) console.log(serverLog);

finish();
