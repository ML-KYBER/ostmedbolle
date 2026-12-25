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
    $commands = [];
    $files = glob($app . '/cli/*.php') ?: [];
    sort($files, SORT_STRING);
    foreach ($files as $file) {
        if (!preg_match('/^[a-z0-9][a-z0-9-]*\.php$/D', basename($file))) {
            continue;
        }
        try {
            $set = load_return($file);
            if (!is_array($set) || $set === []) {
                throw new UnexpectedValueException('kommandoer');
            }
            foreach ($set as $name => $command) {
                if (
                    !is_string($name) ||
                    !preg_match('/^[a-z][a-z-]*( [a-z][a-z-]*)?$/D', $name) ||
                    isset($commands[$name]) ||
                    !is_array($command) ||
                    !is_string($command['help'] ?? null) ||
                    !is_callable($command['run'] ?? null)
                ) {
                    throw new UnexpectedValueException('kommandoer');
                }
            }
        } catch (Throwable $error) {
            load_failure($file, $error);
            continue;
        }
        $commands += $set;
    }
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
