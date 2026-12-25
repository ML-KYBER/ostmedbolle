<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli' || getenv('STUDIO_TEST') !== '1' || (string) getenv('STUDIO_DATA') === '') {
    fwrite(STDERR, "Kun til test: kræver STUDIO_TEST=1 og STUDIO_DATA\n");
    exit(2);
}

$app = (string) getenv('STUDIO_APP') ?: dirname(__DIR__, 2) . '/studio/app';
require $app . '/start.php';

require __DIR__ . '/studio-core/fixtures.php';

$ops = [];
foreach (['crypto', 'logbook', 'rotation', 'schema', 'session', 'team-keys'] as $group) {
    $ops += require __DIR__ . "/studio-core/$group.php";
}

$input = json_decode((string) stream_get_contents(STDIN), true, 64, JSON_THROW_ON_ERROR);
echo json_exact($ops[$input['op']]($input)), "\n";
