<?php
declare(strict_types=1);

/**
 * @param Row $row
 * @return Row
 */
function row_open(string $table, array $row): array
{
    foreach (SEALED_COLUMNS[$table][1] as $column) {
        $row[$column] = open_sealed($table, $column, $row['id'], $row[$column]);
    }
    return $row;
}

/** @phpstan-assert-if-true =string $id */
function is_row_id(mixed $id): bool
{
    return is_string($id) && preg_match('/^[0-9a-f]{16}$/D', $id) === 1;
}

/** @return Row|null */
function row_find(string $table, string $id): ?array
{
    $row = db_row('SELECT * FROM ' . $table . ' WHERE id = ?', [$id]);
    return $row === null ? null : row_open($table, $row);
}

/** @return Row */
function row_live(string $table, mixed $id): array
{
    $row = is_row_id($id) ? row_find($table, $id) : null;
    if ($row === null || $row['slettet'] !== null) {
        fail(404, 'mangler');
    }
    return $row;
}

/**
 * @param Row $plain
 * @param Row $sealed
 */
function row_insert(string $table, string $id, array $plain, array $sealed): void
{
    $names = ['id'];
    $params = [$id];
    foreach ($plain as $name => $value) {
        $names[] = $name;
        $params[] = $value;
    }
    foreach ($sealed as $column => $value) {
        $names[] = $column;
        $params[] = seal($table, $column, $id, $value);
    }
    $quoted = array_map(static fn(string $name): string => '"' . $name . '"', $names);
    db_run(
        'INSERT INTO ' .
            $table .
            ' (' .
            implode(', ', $quoted) .
            ') VALUES (' .
            placeholders($names) .
            ')',
        $params,
    );
}

/**
 * @param Row $row
 * @param Row $changes
 * @return int the new revision
 */
function row_apply(string $table, array $row, array $changes, int $time): int
{
    $sealed = SEALED_COLUMNS[$table][1];
    $set = ['rev' => $row['rev'] + 1, 'aendret' => $time];
    foreach ($changes as $column => $value) {
        if ($column === 'slug') {
            $set['slug_h'] = lookup('slug', $value);
        }
        $set[$column] = in_array($column, $sealed, true)
            ? seal($table, $column, $row['id'], $value)
            : $value;
    }
    $assign = array_map(static fn(string $name): string => '"' . $name . '" = ?', array_keys($set));
    db_run('UPDATE ' . $table . ' SET ' . implode(', ', $assign) . ' WHERE id = ?', [
        ...array_values($set),
        $row['id'],
    ]);
    return $set['rev'];
}

/**
 * @param Row $row
 * @return Row
 */
function row_snapshot(string $table, array $row): array
{
    $snapshot = ['skjult' => $row['skjult'], 'slettet' => $row['slettet']];
    foreach (SEALED_COLUMNS[$table][1] as $column) {
        $snapshot[$column] = $row[$column];
    }
    return $snapshot;
}

/** @param Row $row */
function row_title(string $table, array $row): string
{
    return $table === 'sted'
        ? $row['navn']
        : (string) (row_find('sted', $row['sted'])['navn'] ?? '');
}

/**
 * @param Row|null $before null for a new row
 * @return string the id that undoes the change
 */
function change_record(string $table, string $id, ?array $before, string $member): string
{
    $change = random_id();
    db_run(
        'INSERT INTO aendring (id, medlem, tid, tabel, raekke, foer, fortrudt)
         VALUES (?, ?, ?, ?, ?, ?, NULL)',
        [$change, $member, now(), $table, $id, seal('aendring', 'foer', $change, $before)],
    );
    return $change;
}

/**
 * @param Row $clean
 * @param Row $row
 * @return list<string>
 */
function changed_fields(array $clean, array $row): array
{
    $changed = [];
    foreach ($clean as $field => $value) {
        if (($row[$field] ?? null) !== $value) {
            $changed[] = $field;
        }
    }
    return $changed;
}

/**
 * @param Row $clean
 * @return Row
 */
function visit_columns(array $clean): array
{
    $columns = $clean;
    $columns['pris_kit'] = $columns['prisKit'];
    unset($columns['prisKit']);
    return $columns;
}

/** @param Row $clean */
function place_insert(array $clean, string $slug, int $time): string
{
    $id = random_id();
    row_insert(
        'sted',
        $id,
        [
            'slug_h' => lookup('slug', $slug),
            'skjult' => 0,
            'slettet' => null,
            'udgivet' => null,
            'rev' => 1,
            'oprettet' => $time,
            'aendret' => $time,
        ],
        ['slug' => $slug] + $clean,
    );
    return $id;
}

/** @param Row $clean */
function visit_insert(string $place, string $uid, array $clean, int $time): string
{
    $id = random_id();
    row_insert(
        'besoeg',
        $id,
        [
            'sted' => $place,
            'uid' => $uid,
            'skjult' => 0,
            'slettet' => null,
            'rev' => 1,
            'oprettet' => $time,
            'aendret' => $time,
        ],
        visit_columns($clean),
    );
    return $id;
}
