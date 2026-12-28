<?php
declare(strict_types=1);

require_once __DIR__ . '/clock.php';
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/visitor.php';

/**
 * Yesterday's code is counted too, so that a limit of 24 hours also holds after midnight.
 *
 * @return array{string, string}
 */
function network_codes(string $purpose, int $now): array
{
    return [
        network_code($purpose, date('Y-m-d', $now)),
        network_code($purpose, date('Y-m-d', (int) strtotime('yesterday', $now))),
    ];
}

/** @param array{string, string} $codes */
function limit_network(PDO $db, array $codes, int $now, int $perHour, int $perDay): void
{
    forget_requests($db, $now - DAY);
    if (
        requests_since($db, $codes, $now - HOUR) >= $perHour ||
        requests_since($db, $codes, $now - DAY) >= $perDay
    ) {
        refuse(429, 'rate');
    }
}

function forget_requests(PDO $db, int $before): void
{
    query($db, 'DELETE FROM rl WHERE t < ?', [$before]);
}

/** @param array{string, string} $codes */
function requests_since(PDO $db, array $codes, int $time): int
{
    return query_int($db, 'SELECT COUNT(*) FROM rl WHERE ip IN (?, ?) AND t > ?', [
        ...$codes,
        $time,
    ]);
}
