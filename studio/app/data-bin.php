<?php
declare(strict_types=1);

require_once __DIR__ . '/dates.php';

const BIN_DAYS = 30;
const UNDO_SECONDS = 30;

function undo(string $change, string $member): void
{
    $refused = tx(static fn(): ?string => undo_change($change, $member));
    if ($refused !== null) {
        fail($refused === 'mangler' ? 404 : 409, $refused);
    }
}

/** @return 'mangler'|'optaget'|'rev'|null why not */
function undo_change(string $change, string $member): ?string
{
    $row = db_row(
        'SELECT rowid AS pos, id, medlem, tid, tabel, raekke, foer, fortrudt FROM aendring WHERE id = ?',
        [$change],
    );
    if ($row === null) {
        return 'mangler';
    }
    if ($row['medlem'] !== $member) {
        log_append('afvist', $member, ['grund' => 'fortryd', 'aendring' => $change]);
        return 'mangler';
    }
    $newer = db_exists(
        'SELECT 1 FROM aendring WHERE tabel = ? AND raekke = ? AND rowid > ? LIMIT 1',
        [$row['tabel'], $row['raekke'], $row['pos']],
    );
    if ($row['fortrudt'] !== null || now() - $row['tid'] > UNDO_SECONDS || $newer) {
        return 'rev';
    }
    $table = $row['tabel'];
    $current = row_find($table, $row['raekke']);
    if ($current === null) {
        return 'mangler';
    }
    $before = open_sealed('aendring', 'foer', $change, $row['foer']);
    $title = row_title($table, $current);
    $refused =
        $before === null
            ? undo_new_row($table, $current)
            : undo_changed_row($table, $current, $before);
    if ($refused !== null) {
        return $refused;
    }
    db_run('UPDATE aendring SET fortrudt = ? WHERE id = ?', [now(), $change]);
    log_append('fortryd', $member, [
        'tabel' => $table,
        'raekke' => $current['id'],
        'navn' => $title,
        'aendring' => $change,
    ]);
    return null;
}

/**
 * @param Row $row
 * @return 'rev'|null
 */
function undo_new_row(string $table, array $row): ?string
{
    if (
        $table === 'sted' &&
        db_exists('SELECT 1 FROM besoeg WHERE sted = ? LIMIT 1', [$row['id']])
    ) {
        return 'rev';
    }
    db_run('DELETE FROM ' . $table . ' WHERE id = ?', [$row['id']]);
    return null;
}

/**
 * @param Row $row
 * @param Row $before
 * @return 'optaget'|null
 */
function undo_changed_row(string $table, array $row, array $before): ?string
{
    if (
        isset($before['slug']) &&
        $before['slug'] !== $row['slug'] &&
        db_exists('SELECT 1 FROM sted WHERE slug_h = ? AND id <> ?', [
            lookup('slug', $before['slug']),
            $row['id'],
        ])
    ) {
        return 'optaget';
    }
    row_apply($table, $row, $before, now());
    return null;
}

/** Deletes for good what has lain in the bin for 30 days. */
function bin_purge(?string $member): int
{
    $cutoff = now() - BIN_DAYS * 86400;
    $places = db_rows('SELECT * FROM sted WHERE slettet IS NOT NULL AND slettet < ?', [$cutoff]);
    foreach ($places as $row) {
        purge_place(row_open('sted', $row), $member);
    }
    $visits = db_rows('SELECT id, sted FROM besoeg WHERE slettet IS NOT NULL AND slettet < ?', [
        $cutoff,
    ]);
    foreach ($visits as $row) {
        $title = row_title('besoeg', $row);
        purge_row('besoeg', $row['id']);
        log_append('ryd', $member, ['tabel' => 'besoeg', 'raekke' => $row['id'], 'navn' => $title]);
    }
    return count($places) + count($visits);
}

/** @param Row $place */
function purge_place(array $place, ?string $member): void
{
    $visits = db_rows('SELECT id FROM besoeg WHERE sted = ?', [$place['id']]);
    foreach ($visits as $visit) {
        purge_row('besoeg', $visit['id']);
    }
    purge_row('sted', $place['id']);
    log_append('ryd', $member, [
        'tabel' => 'sted',
        'raekke' => $place['id'],
        'navn' => $place['navn'],
        'besoeg' => count($visits),
    ]);
}

function purge_row(string $table, string $id): void
{
    db_run('DELETE FROM aendring WHERE tabel = ? AND raekke = ?', [$table, $id]);
    db_run('DELETE FROM ' . $table . ' WHERE id = ?', [$id]);
}

/** @return list<Row> what was deleted last comes first */
function bin_list(): array
{
    $now = now();
    $reviews = db_run(
        'SELECT sted, COUNT(*) FROM besoeg WHERE slettet IS NULL GROUP BY sted',
    )->fetchAll(PDO::FETCH_KEY_PAIR);
    $items = [];
    foreach (db_rows('SELECT * FROM sted WHERE slettet IS NOT NULL') as $row) {
        $place = row_open('sted', $row);
        $items[] = [
            'type' => 'sted',
            'id' => $place['id'],
            'navn' => $place['navn'],
            'sub' => match ($reviews[$place['id']] ?? 0) {
                0 => 'Sted uden anmeldelser',
                1 => 'Sted med 1 anmeldelse',
                default => 'Sted med ' . $reviews[$place['id']] . ' anmeldelser',
            },
            'slettet' => $place['slettet'],
            'dage' => bin_days_left($place['slettet'], $now),
        ];
    }
    foreach (db_rows('SELECT * FROM besoeg WHERE slettet IS NOT NULL') as $row) {
        $visit = row_open('besoeg', $row);
        [$year, $month, $day] = explode('-', $visit['dato']);
        $items[] = [
            'type' => 'besoeg',
            'id' => $visit['id'],
            'navn' => row_title('besoeg', $visit),
            'sub' => 'Anmeldelse, ' . short_date((int) $day, (int) $month) . ' ' . $year,
            'slettet' => $visit['slettet'],
            'dage' => bin_days_left($visit['slettet'], $now),
        ];
    }
    usort(
        $items,
        static fn(array $a, array $b): int => $b['slettet'] <=> $a['slettet'] ?:
        strcmp($a['id'], $b['id']),
    );
    return $items;
}

function bin_days_left(int $deleted, int $now): int
{
    return max(0, (int) ceil(($deleted + BIN_DAYS * 86400 - $now) / 86400));
}
