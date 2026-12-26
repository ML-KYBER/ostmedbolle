<?php
declare(strict_types=1);

function client_key(): string
{
    $address = $_SERVER['REMOTE_ADDR'] ?? null;
    $bytes = is_string($address) ? @inet_pton($address) : false;
    if (!is_string($bytes)) {
        return 'ukendt';
    }
    if (strlen($bytes) === 16 && str_starts_with($bytes, str_repeat("\0", 10) . "\xff\xff")) {
        $bytes = substr($bytes, 12);
    }
    if (strlen($bytes) === 16) {
        return bin2hex(substr($bytes, 0, 8)) . '::/64';
    }
    return (string) inet_ntop($bytes);
}

/** @return array{int, int} attempts so far, seconds until the window ends */
function limit_tally(string $bucket, string $key, int $window): array
{
    if ($window < 1 || $bucket === '') {
        throw new InvalidArgumentException('graense');
    }
    $time = now();
    $end = (intdiv($time, $window) + 1) * $window;
    return tx(static function () use ($bucket, $key, $end, $time): array {
        $name = bin2hex(sodium_crypto_generichash($bucket . "\0" . $key, subkey(4), 32));
        db_run('DELETE FROM forsoeg WHERE vindue <= ?', [$time]);
        db_run(
            'INSERT INTO forsoeg (n, vindue, antal)
             VALUES (?, ?, 1)
             ON CONFLICT (n, vindue) DO UPDATE SET antal = antal + 1',
            [$name, $end],
        );
        $count = db_int('SELECT antal FROM forsoeg WHERE n = ? AND vindue = ?', [$name, $end]);
        return [$count, $end - $time];
    });
}

function limit(string $bucket, string $key, int $max, int $window): void
{
    if ($max < 1) {
        throw new InvalidArgumentException('graense');
    }
    if (in_tx()) {
        throw new LogicException('graense');
    }
    [$count, $left] = limit_tally($bucket, $key, $window);
    if ($count > $max) {
        fail(429, 'ofte', ['vent' => max(1, $left)]);
    }
}
