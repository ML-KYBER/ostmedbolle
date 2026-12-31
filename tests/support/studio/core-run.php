<?php
declare(strict_types=1);

if (
    PHP_SAPI !== 'cli' ||
    getenv('STUDIO_MODE') !== 'test' ||
    (string) getenv('STUDIO_DATA') === ''
) {
    fwrite(STDERR, "Only for tests: needs STUDIO_MODE=test and STUDIO_DATA\n");
    exit(2);
}

$app = (string) getenv('STUDIO_APP') ?: dirname(__DIR__, 3) . '/studio/app';
require $app . '/start.php';

require __DIR__ . '/core/fixtures.php';

$ops = [];
foreach (['actions', 'crypto', 'logbook', 'rotation', 'schema', 'session', 'team-keys'] as $group) {
    $ops += require __DIR__ . "/core/$group.php";
}

$input = json_decode((string) stream_get_contents(STDIN), true, 64, JSON_THROW_ON_ERROR);
echo json_exact($ops[$input['op']]($input)), "\n";
