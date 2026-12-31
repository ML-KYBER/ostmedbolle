import fs from 'node:fs';
import path from 'node:path';
import { theActionsHaveTheRightShape } from './actions.mjs';
import { check, finish, server, site } from './common.mjs';
import { httpIsStrict, theSetupAndSchema } from './setup-and-http.mjs';
import { faultsAreLogged } from './faults.mjs';
import { theModeIsStated } from './mode.mjs';
import { sessionsAreSealed } from './sessions.mjs';
import { keysRotate, sealingAndLookups, theLogbookIsAChain } from './sealing.mjs';
import { postQuantumBoxes } from './post-quantum-boxes.mjs';
import { theTeamsKey } from './team-key.mjs';

const TEST_ACTIONS = `<?php
declare(strict_types=1);
return [
    'test-ind' => ['method' => 'GET', 'needs' => 'session', 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['session' => $s]],
    'test-trin' => ['method' => 'GET', 'needs' => STEPUP_CONTENT, 'limit' => null, 'run' => static fn (array $b, ?array $s): array => []],
    'test-mark' => ['method' => 'POST', 'needs' => 'session', 'limit' => null, 'run' => static function (array $b, ?array $s): array { stepup_mark($b['handling']); return []; }],
    'test-en-gang' => ['method' => 'POST', 'needs' => ['skift'], 'limit' => null, 'run' => static fn (array $b, ?array $s): array => []],
    'test-begin' => ['method' => 'POST', 'needs' => null, 'limit' => null, 'run' => static function (array $b, ?array $s): array { session_begin($b['medlem'], $b['passkey']); return []; }],
    'test-end' => ['method' => 'POST', 'needs' => 'session', 'limit' => null, 'run' => static function (array $b, ?array $s): array { session_end(); return []; }],
    'test-graense' => ['method' => 'GET', 'needs' => null, 'limit' => ['test', 3, 60], 'run' => static fn (array $b, ?array $s): array => []],
    'test-kast' => ['method' => 'GET', 'needs' => null, 'limit' => null, 'run' => static function (array $b, ?array $s): array { echo 'LAEK'; throw new RuntimeException('hemmelig detalje'); }],
    'test-ekko' => ['method' => 'POST', 'needs' => null, 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['ekko' => $b]],
];
`;

fs.writeFileSync(path.join(site, 'app/actions/zz-test.php'), TEST_ACTIONS);

try {
  await theSetupAndSchema();
  await httpIsStrict();
  theActionsHaveTheRightShape();
  await faultsAreLogged();
  await theModeIsStated();
  await sessionsAreSealed();
  await sealingAndLookups();
  await theLogbookIsAChain();
  await keysRotate();
  await postQuantumBoxes();
  theTeamsKey();
} catch (error) {
  check('no crash', false, String(error?.stack ?? error));
} finally {
  await server.close();
}

finish();
