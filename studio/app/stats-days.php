<?php
declare(strict_types=1);

require_once __DIR__ . '/stats.php';

const STATS_PER_DAY = [
    'bedom' => [
        'bedom.sqlite',
        'SELECT oprettet, COUNT(*) FROM bedom WHERE oprettet >= ? GROUP BY oprettet',
    ],
    'stemmer' => ['stem.sqlite', 'SELECT dag, COUNT(*) FROM stemme WHERE dag >= ? GROUP BY dag'],
];
const STATS_PER_TIME = [
    'tilmeldinger' => ['nyhed.sqlite', 'SELECT tid FROM tilmeldt WHERE tid >= ?'],
    'samtykker' => ['samtykke.sqlite', "SELECT tid FROM samtykke WHERE valg = 'ja' AND tid >= ?"],
];

/** Opens one of the public site's databases, for reading only. */
function stats_open_store(string $name): ?PDO
{
    $file = stats_dir() . '/' . $name;
    if (!is_file($file)) {
        return null;
    }
    $conn = new PDO('sqlite:' . $file, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 2,
    ]);
    $conn->exec('PRAGMA busy_timeout = 2000');
    $conn->exec('PRAGMA query_only = ON');
    return $conn;
}

/** @return array<int, list<mixed>> nothing when the database is missing or cannot be read */
function stats_store_rows(string $name, string $sql, int|string $from): array
{
    try {
        $conn = stats_open_store($name);
        return $conn === null ? [] : pdo_run($conn, $sql, [$from])->fetchAll(PDO::FETCH_NUM);
    } catch (Throwable) {
        return [];
    }
}

/** @return array<string> the day of every score on the lists */
function stats_score_days(): array
{
    $file = stats_dir() . '/scores.json';
    $handle = is_file($file) ? @fopen($file, 'r') : false;
    if ($handle === false) {
        return [];
    }
    flock($handle, LOCK_SH);
    $boards = json_decode((string) stream_get_contents($handle), true);
    flock($handle, LOCK_UN);
    fclose($handle);
    $days = [];
    foreach (is_array($boards) ? $boards : [] as $key => $board) {
        if (($key === 'e' || str_starts_with((string) $key, 'e_')) && is_array($board)) {
            $days = [...$days, ...array_column($board, 'd')];
        }
    }
    return array_filter($days, is_string(...));
}

/** @return array<string, array<string, int>> what visitors did, by day and kind */
function stats_actions(string $from): array
{
    $counts = [];
    foreach (STATS_PER_DAY as $kind => [$file, $sql]) {
        $counts[$kind] = array_column(stats_store_rows($file, $sql, $from), 1, 0);
    }
    $since = (int) strtotime($from);
    foreach (STATS_PER_TIME as $kind => [$file, $sql]) {
        $times = array_column(stats_store_rows($file, $sql, $since), 0);
        $counts[$kind] = array_count_values(
            array_map(static fn(mixed $time): string => date('Y-m-d', (int) $time), $times),
        );
    }
    $counts['spil'] = array_count_values(stats_score_days());
    $days = [];
    foreach ($counts as $kind => $perDay) {
        foreach ($perDay as $day => $count) {
            $day = (string) $day;
            if ($day >= $from && preg_match('/^\d{4}-\d{2}-\d{2}$/D', $day) === 1) {
                $days[$day][$kind] = (int) $count;
            }
        }
    }
    ksort($days);
    return $days;
}

/** @return array<int, int> */
function stats_publishes(int $from): array
{
    $rows = db_rows("SELECT tid FROM logbog WHERE art = 'udgiv' AND tid >= ? ORDER BY tid", [
        $from,
    ]);
    return array_map(static fn(array $row): int => (int) $row['tid'], $rows);
}
