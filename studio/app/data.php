<?php
declare(strict_types=1);

require_once __DIR__ . '/data-rules.php';
require_once __DIR__ . '/data-rows.php';
require_once __DIR__ . '/data-bin.php';

function place_save(array $input, string $member): array
{
    return tx(static function () use ($input, $member): array {
        bin_purge($member);
        $time = now();
        if (($input['id'] ?? null) === null) {
            $clean = place_clean($input, null);
            $id = place_insert(
                $clean,
                slug_unvisited($clean, null) ?? slug_free($clean['navn'], null),
                $time,
            );
            $change = change_record('sted', $id, null, $member);
            log_append('ret', $member, [
                'tabel' => 'sted',
                'raekke' => $id,
                'navn' => $clean['navn'],
                'ny' => 1,
            ]);
            return ['sted' => place_get($id), 'aendring' => $change];
        }
        $row = row_live('sted', $input['id']);
        want_rev($input, $row);
        $clean = place_clean($input, $row);
        $changes = $clean;
        if ($row['udgivet'] === null && $clean['navn'] !== $row['navn']) {
            $changes['slug'] =
                slug_unvisited($clean, $row['id']) ?? slug_free($clean['navn'], $row['id']);
        }
        $change = change_record('sted', $row['id'], row_snapshot('sted', $row), $member);
        row_apply('sted', $row, $changes, $time);
        log_append('ret', $member, [
            'tabel' => 'sted',
            'raekke' => $row['id'],
            'navn' => $clean['navn'],
            'felter' => changed_fields($clean, $row),
        ]);
        return ['sted' => place_get($row['id']), 'aendring' => $change];
    });
}

function visit_save(string $place, array $input, string $member): array
{
    return tx(static function () use ($place, $input, $member): array {
        bin_purge($member);
        $time = now();
        $parent = row_live('sted', $place);
        if (($input['id'] ?? null) === null) {
            $uid = $input['uid'] ?? bin2hex(random_bytes(16));
            if (!is_string($uid) || preg_match('/^[0-9a-f]{32}$/D', $uid) !== 1) {
                invalid_field('uid');
            }
            $clean = visit_clean($input, null);
            if (db_run('SELECT 1 FROM besoeg WHERE uid = ?', [$uid])->fetchColumn() !== false) {
                fail(409, 'optaget');
            }
            $id = visit_insert($place, $uid, $clean, $time);
            db_run('DELETE FROM kladde WHERE id = ?', [$uid]);
            $change = change_record('besoeg', $id, null, $member);
            log_append('ret', $member, [
                'tabel' => 'besoeg',
                'raekke' => $id,
                'navn' => $parent['navn'],
                'ny' => 1,
            ]);
            return ['besoeg' => visit_api(row_find('besoeg', $id)), 'aendring' => $change];
        }
        $row = row_live('besoeg', $input['id']);
        if ($row['sted'] !== $place) {
            fail(404, 'mangler');
        }
        want_rev($input, $row);
        if (array_key_exists('uid', $input) && $input['uid'] !== $row['uid']) {
            invalid_field('uid');
        }
        $current = visit_api($row);
        $clean = visit_clean($input, $current);
        $change = change_record('besoeg', $row['id'], row_snapshot('besoeg', $row), $member);
        row_apply('besoeg', $row, visit_columns($clean), $time);
        log_append('ret', $member, [
            'tabel' => 'besoeg',
            'raekke' => $row['id'],
            'navn' => $parent['navn'],
            'felter' => changed_fields($clean, $current),
        ]);
        return ['besoeg' => visit_api(row_find('besoeg', $row['id'])), 'aendring' => $change];
    });
}

function row_switch(
    string $table,
    string $id,
    ?int $rev,
    string $member,
    string $kind,
    array $changes,
    bool $binned,
): array {
    return tx(static function () use ($table, $id, $rev, $member, $kind, $changes, $binned): array {
        bin_purge($member);
        $row = preg_match('/^[0-9a-f]{16}$/D', $id) === 1 ? row_find($table, $id) : null;
        if ($row === null || ($row['slettet'] !== null) !== $binned) {
            fail(404, 'mangler');
        }
        if ($rev !== null && $rev !== $row['rev']) {
            fail(409, 'rev');
        }
        $change = change_record($table, $id, row_snapshot($table, $row), $member);
        $newRev = row_apply($table, $row, $changes, now());
        log_append($kind, $member, [
            'tabel' => $table,
            'raekke' => $id,
            'navn' => row_title($table, $row),
        ]);
        return ['rev' => $newRev, 'aendring' => $change];
    });
}

function set_hidden(string $type, string $id, int $rev, bool $hidden, string $member): array
{
    return row_switch(
        $type,
        $id,
        $rev,
        $member,
        $hidden ? 'skjul' : 'vis',
        ['skjult' => $hidden ? 1 : 0],
        false,
    );
}

function trash(string $type, string $id, int $rev, string $member): array
{
    return row_switch($type, $id, $rev, $member, 'slet', ['slettet' => now()], false);
}

function restore(string $type, string $id, string $member): array
{
    return row_switch($type, $id, null, $member, 'gendan', ['slettet' => null], true);
}
