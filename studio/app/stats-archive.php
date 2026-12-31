<?php
declare(strict_types=1);

require_once __DIR__ . '/stats.php';
require_once __DIR__ . '/team-keys.php';

const STATS_HOURS_PER_LOAD = 2400;

/** @return array<int, array{id: int, t: int, boks: string}> one more than a load, if there is more */
function stats_hours(PDO $conn, int $from): array
{
    $rows = pdo_run($conn, 'SELECT id, t, boks FROM time WHERE t >= ? ORDER BY t, id LIMIT ?', [
        $from,
        STATS_HOURS_PER_LOAD + 1,
    ]);
    return array_map(
        static fn(array $row): array => [
            'id' => (int) $row['id'],
            't' => (int) $row['t'],
            'boks' => b64u($row['boks']),
        ],
        $rows->fetchAll(),
    );
}

/** @return array<int, array{dag: string, rev: int, boks: string}> */
function stats_days(PDO $conn, string $from): array
{
    $rows = pdo_run($conn, 'SELECT dag, rev, boks FROM dag WHERE dag >= ? ORDER BY dag', [$from]);
    return array_map(
        static fn(array $row): array => [
            'dag' => $row['dag'],
            'rev' => (int) $row['rev'],
            'boks' => b64u($row['boks']),
        ],
        $rows->fetchAll(),
    );
}

/** @return list<int> */
function stats_read_ids(mixed $ids, string $field): array
{
    $valid =
        is_array($ids) &&
        array_is_list($ids) &&
        count($ids) <= STATS_HOURS_PER_LOAD &&
        array_all($ids, static fn(mixed $id): bool => is_int($id) && $id >= 1);
    return $valid ? $ids : invalid_field($field);
}

/**
 * @param int $nr the team's key, which every box must name
 * @return non-empty-array<string, array{rev: int, box: string}>
 */
function stats_read_days(mixed $list, int $nr, int $now): array
{
    if (!is_array($list) || !array_is_list($list) || $list === [] || count($list) > 40) {
        invalid_field('dage');
    }
    $days = [];
    foreach ($list as $item) {
        $day = $item['dag'] ?? null;
        if (!stats_is_open_day($day, $now) || isset($days[$day])) {
            invalid_field('dag');
        }
        $rev = $item['rev'] ?? null;
        if (!is_int($rev) || $rev < 0) {
            invalid_field('rev');
        }
        $box = body_bytes($item['boks'] ?? null, 'boks', 31, 16384);
        if ($box[0] !== "\x01") {
            invalid_field('boks');
        }
        require_box_key($box, $nr);
        $days[$day] = ['rev' => $rev, 'box' => $box];
    }
    return $days;
}

/** @phpstan-assert-if-true =string $day */
function stats_is_open_day(mixed $day, int $now): bool
{
    return is_string($day) &&
        preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $day, $part) === 1 &&
        checkdate((int) $part[2], (int) $part[3], (int) $part[1]) &&
        $day < date('Y-m-d', $now) &&
        $day >= stats_oldest_day($now);
}

/**
 * @param int $nr the key the days are sealed with, which can have been changed since they were read
 * @param array<string, array{rev: int, box: string}> $days
 * @param list<int> $hours
 * @return 'laast'|'optaget'|'ugyldig'|null why not
 */
function stats_save(PDO $conn, int $nr, array $days, array $hours, int $now): ?string
{
    return stats_tx($conn, static function () use ($conn, $days, $hours, $now, $nr): ?string {
        if (team_key_now() !== $nr) {
            return 'laast';
        }
        $fault = stats_hours_fault($conn, $days, $hours);
        if ($fault !== null) {
            return $fault;
        }
        foreach ($days as $day => $item) {
            $stored = pdo_run($conn, 'SELECT rev FROM dag WHERE dag = ?', [$day])->fetchColumn();
            if ((int) $stored !== $item['rev']) {
                return 'optaget';
            }
        }
        foreach ($days as $day => $item) {
            pdo_run(
                $conn,
                'INSERT INTO dag (dag, boks, rev, aendret)
                 VALUES (?, ?, ?, ?)
                 ON CONFLICT (dag) DO UPDATE
                 SET boks = excluded.boks, rev = excluded.rev, aendret = excluded.aendret',
                [$day, $item['box'], $item['rev'] + 1, $now],
            );
        }
        if ($hours !== []) {
            pdo_run($conn, 'DELETE FROM time WHERE id IN (' . placeholders($hours) . ')', $hours);
        }
        pdo_run($conn, 'DELETE FROM dag WHERE dag < ?', [stats_oldest_day($now)]);
        return null;
    });
}

/**
 * @param array<string, mixed> $days
 * @param list<int> $hours
 * @return 'optaget'|'ugyldig'|null
 */
function stats_hours_fault(PDO $conn, array $days, array $hours): ?string
{
    if ($hours === []) {
        return null;
    }
    $times = pdo_run(
        $conn,
        'SELECT t FROM time WHERE id IN (' . placeholders($hours) . ')',
        $hours,
    )->fetchAll(PDO::FETCH_COLUMN);
    if (count($times) !== count($hours)) {
        return 'optaget';
    }
    $fits = array_all(
        $times,
        static fn(mixed $time): bool => isset($days[date('Y-m-d', (int) $time)]),
    );
    return $fits ? null : 'ugyldig';
}

/**
 * With a new key in place of an old one, the hours the new key cannot open are deleted.
 *
 * @param list<int>|null $keep the hours the browser could open, or null to keep them all
 * @return int how many hours are gone
 */
function stats_key_set(PDO $conn, string $pk, ?array $keep, int $now): int
{
    return stats_tx($conn, static function () use ($conn, $pk, $keep, $now): int {
        $set = $conn->prepare(
            'INSERT INTO noegle (id, pk, sat)
             VALUES (1, ?, ?)
             ON CONFLICT (id) DO UPDATE SET pk = excluded.pk, sat = excluded.sat',
        );
        $set->bindValue(1, $pk, PDO::PARAM_LOB);
        $set->bindValue(2, $now, PDO::PARAM_INT);
        $set->execute();
        if ($keep === null) {
            return 0;
        }
        $sql = $keep === [] ? '' : ' WHERE id NOT IN (' . placeholders($keep) . ')';
        return pdo_run($conn, 'DELETE FROM time' . $sql, $keep)->rowCount();
    });
}
