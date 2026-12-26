<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit(1);
}

$app = is_file(__DIR__ . '/start.php') ? __DIR__ : __DIR__ . '/app';
require $app . '/start.php';

/** @return array<string, array{help: string, run: callable(list<string>): int}> */
function admin_commands(string $app): array
{
    $files = glob($app . '/cli/*.php') ?: [];
    $commands = array_merge(...array_map(static fn(string $file): array => require $file, $files));
    ksort($commands);
    return $commands;
}

/** @param array<string, array{help: string, ...}> $commands */
function admin_help(array $commands): void
{
    echo "Brug: php studio_admin.php <kommando>\n\n";
    foreach ($commands as $name => $command) {
        echo '  ' . str_pad($name, 20) . $command['help'] . "\n";
    }
}

/** @param list<string> $args */
function admin_main(string $app, array $args): int
{
    $commands = admin_commands($app);
    $pair = count($args) >= 2 ? $args[0] . ' ' . $args[1] : null;
    if ($pair !== null && isset($commands[$pair])) {
        [$name, $rest] = [$pair, array_slice($args, 2)];
    } elseif (isset($args[0], $commands[$args[0]])) {
        [$name, $rest] = [$args[0], array_slice($args, 1)];
    } else {
        admin_help($commands);
        return $args === [] ? 0 : 2;
    }
    try {
        return $commands[$name]['run']($rest);
    } catch (Throwable $error) {
        fwrite(STDERR, 'Fejl: ' . get_class($error) . ': ' . $error->getMessage() . "\n");
        return 1;
    }
}

exit(admin_main($app, array_values(array_slice($_SERVER['argv'], 1))));
