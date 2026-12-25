<?php
declare(strict_types=1);

const BIN_DAYS = 30;
const UNDO_SECONDS = 30;
const MONTHS = [
    'jan.',
    'feb.',
    'mar.',
    'apr.',
    'maj',
    'jun.',
    'jul.',
    'aug.',
    'sep.',
    'okt.',
    'nov.',
    'dec.',
];

function undo(string $change, string $member): void
{
    $refused = tx(static function () use ($change, $member): ?string {
        $row = db_run(
            'SELECT rowid AS pos, id, medlem, tid, tabel, raekke, foer, fortrudt FROM aendring WHERE id = ?',
            [$change],
        )->fetch();
        if ($row === false) {
            return 'mangler';
        }
        if ($row['medlem'] !== $member) {
            log_append('afvist', $member, ['grund' => 'fortryd', 'aendring' => $change]);
            return 'mangler';
        }
        $newer = db_run(
            'SELECT 1 FROM aendring WHERE tabel = ? AND raekke = ? AND rowid > ? LIMIT 1',
            [$row['tabel'], $row['raekke'], $row['pos']],
        )->fetchColumn();
        if ($row['fortrudt'] !== null || now() - $row['tid'] > UNDO_SECONDS || $newer !== false) {
            return 'rev';
        }
        $table = $row['tabel'];
        $current = row_find($table, $row['raekke']);
        if ($current === null) {
            return 'mangler';
        }
        $before = open_sealed('aendring', 'foer', $change, $row['foer']);
        $title = row_title($table, $current);
        if ($before === null) {
            if (
                $table === 'sted' &&
                db_run('SELECT 1 FROM besoeg WHERE sted = ? LIMIT 1', [
                    $current['id'],
                ])->fetchColumn() !== false
            ) {
                return 'rev';
            }
            db_run('DELETE FROM ' . $table . ' WHERE id = ?', [$current['id']]);
        } else {
            if (
                isset($before['slug']) &&
                $before['slug'] !== $current['slug'] &&
                db_run('SELECT 1 FROM sted WHERE slug_h = ? AND id <> ?', [
                    lookup('slug', $before['slug']),
                    $current['id'],
                ])->fetchColumn() !== false
            ) {
                return 'optaget';
            }
            row_apply($table, $current, $before, now());
        }
        db_run('UPDATE aendring SET fortrudt = ? WHERE id = ?', [now(), $change]);
        log_append('fortryd', $member, [
            'tabel' => $table,
            'raekke' => $current['id'],
            'navn' => $title,
            'aendring' => $change,
        ]);
        return null;
    });
    if ($refused !== null) {
        fail($refused === 'rev' || $refused === 'optaget' ? 409 : 404, $refused);
    }
}

function bin_purge(?string $member): int
{
    $cutoff = now() - BIN_DAYS * 86400;
    $count = 0;
    foreach (
        db_run('SELECT * FROM sted WHERE slettet IS NOT NULL AND slettet < ?', [
            $cutoff,
        ])->fetchAll()
        as $row
    ) {
        $place = row_open('sted', $row);
        $visits = db_run('SELECT id FROM besoeg WHERE sted = ?', [$place['id']])->fetchAll(
            PDO::FETCH_COLUMN,
        );
        foreach ($visits as $visit) {
            db_run('DELETE FROM aendring WHERE tabel = ? AND raekke = ?', ['besoeg', $visit]);
        }
        db_run('DELETE FROM besoeg WHERE sted = ?', [$place['id']]);
        db_run('DELETE FROM aendring WHERE tabel = ? AND raekke = ?', ['sted', $place['id']]);
        db_run('DELETE FROM sted WHERE id = ?', [$place['id']]);
        log_append('ryd', $member, [
            'tabel' => 'sted',
            'raekke' => $place['id'],
            'navn' => $place['navn'],
            'besoeg' => count($visits),
        ]);
        $count++;
    }
    foreach (
        db_run('SELECT id, sted FROM besoeg WHERE slettet IS NOT NULL AND slettet < ?', [
            $cutoff,
        ])->fetchAll()
        as $row
    ) {
        $title = row_title('besoeg', $row);
        db_run('DELETE FROM aendring WHERE tabel = ? AND raekke = ?', ['besoeg', $row['id']]);
        db_run('DELETE FROM besoeg WHERE id = ?', [$row['id']]);
        log_append('ryd', $member, ['tabel' => 'besoeg', 'raekke' => $row['id'], 'navn' => $title]);
        $count++;
    }
    return $count;
}

function bin_list(): array
{
    $now = now();
    $days = static fn(int $deleted): int => max(
        0,
        (int) ceil(($deleted + BIN_DAYS * 86400 - $now) / 86400),
    );
    $counted = [];
    foreach (
        db_run('SELECT sted, COUNT(*) FROM besoeg WHERE slettet IS NULL GROUP BY sted')->fetchAll(
            PDO::FETCH_NUM,
        )
        as [$place, $total]
    ) {
        $counted[$place] = $total;
    }
    $items = [];
    foreach (db_run('SELECT * FROM sted WHERE slettet IS NOT NULL')->fetchAll() as $row) {
        $place = row_open('sted', $row);
        $total = $counted[$place['id']] ?? 0;
        $items[] = [
            'type' => 'sted',
            'id' => $place['id'],
            'navn' => $place['navn'],
            'sub' =>
                $total === 0
                    ? 'Sted uden anmeldelser'
                    : ($total === 1
                        ? 'Sted med 1 anmeldelse'
                        : 'Sted med ' . $total . ' anmeldelser'),
            'slettet' => $place['slettet'],
            'dage' => $days($place['slettet']),
        ];
    }
    foreach (db_run('SELECT * FROM besoeg WHERE slettet IS NOT NULL')->fetchAll() as $row) {
        $visit = row_open('besoeg', $row);
        $day = (int) substr($visit['dato'], 8, 2);
        $items[] = [
            'type' => 'besoeg',
            'id' => $visit['id'],
            'navn' => row_title('besoeg', $visit),
            'sub' =>
                'Anmeldelse, ' .
                $day .
                '. ' .
                MONTHS[(int) substr($visit['dato'], 5, 2) - 1] .
                ' ' .
                substr($visit['dato'], 0, 4),
            'slettet' => $visit['slettet'],
            'dage' => $days($visit['slettet']),
        ];
    }
    usort(
        $items,
        static fn(array $a, array $b): int => $b['slettet'] <=> $a['slettet'] ?:
        strcmp($a['id'], $b['id']),
    );
    return $items;
}
