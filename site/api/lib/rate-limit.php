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
    query($db, 'DELETE FROM rl WHERE t < ?', [$now - DAY]);
    $count = 'SELECT COUNT(*) FROM rl WHERE ip IN (?, ?) AND t > ?';
    if (
        query_int($db, $count, [...$codes, $now - HOUR]) >= $perHour ||
        query_int($db, $count, [...$codes, $now - DAY]) >= $perDay
    ) {
        refuse(429, 'rate');
    }
}
