<?php
declare(strict_types=1);

function row_open(string $table, array $row): array
{
    foreach (SEALED_COLUMNS[$table][1] as $column) {
        $row[$column] = open_sealed($table, $column, $row['id'], $row[$column]);
    }
    return $row;
}

function row_find(string $table, string $id): ?array
{
    $row = db_run('SELECT * FROM ' . $table . ' WHERE id = ?', [$id])->fetch();
    return $row === false ? null : row_open($table, $row);
}

function row_live(string $table, mixed $id): array
{
    $row =
        is_string($id) && preg_match('/^[0-9a-f]{16}$/D', $id) === 1 ? row_find($table, $id) : null;
    if ($row === null || $row['slettet'] !== null) {
        fail(404, 'mangler');
    }
    return $row;
}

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
            implode(', ', array_fill(0, count($names), '?')) .
            ')',
        $params,
    );
}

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

function row_snapshot(string $table, array $row): array
{
    $snapshot = ['skjult' => $row['skjult'], 'slettet' => $row['slettet']];
    foreach (SEALED_COLUMNS[$table][1] as $column) {
        $snapshot[$column] = $row[$column];
    }
    return $snapshot;
}

function row_title(string $table, array $row): string
{
    return $table === 'sted'
        ? $row['navn']
        : (string) (row_find('sted', $row['sted'])['navn'] ?? '');
}

function change_record(string $table, string $id, ?array $before, string $member): string
{
    $change = random_id();
    db_run(
        'INSERT INTO aendring (id, medlem, tid, tabel, raekke, foer, fortrudt) VALUES (?, ?, ?, ?, ?, ?, NULL)',
        [$change, $member, now(), $table, $id, seal('aendring', 'foer', $change, $before)],
    );
    return $change;
}

function changed_fields(array $clean, array $row): array
{
    return array_keys(
        array_filter(
            $clean,
            static fn(mixed $value, string $field): bool => ($row[$field] ?? null) !== $value,
            ARRAY_FILTER_USE_BOTH,
        ),
    );
}

function visit_columns(array $clean): array
{
    $columns = $clean;
    $columns['pris_kit'] = $columns['prisKit'];
    unset($columns['prisKit']);
    return $columns;
}

function visit_api(array $row): array
{
    $visit = [
        'id' => $row['id'],
        'uid' => $row['uid'],
        'rev' => $row['rev'],
        'dato' => $row['dato'],
        'bolle' => $row['bolle'],
        'smor' => $row['smor'],
        'ost' => $row['ost'],
        'kaffe' => $row['kaffe'],
        'sodt' => $row['sodt'],
    ];
    return $visit + [
        'bmo' => score_bmo($row),
        'kit' => score_kit($row),
        'ostetype' => $row['ostetype'],
        'pris' => $row['pris'],
        'prisKit' => $row['pris_kit'],
        'link' => $row['link'],
        'note' => $row['note'],
        'skjult' => $row['skjult'],
    ];
}

function visit_newest_first(array $a, array $b): int
{
    return strcmp($b['dato'], $a['dato']) ?:
        $b['oprettet'] <=> $a['oprettet'] ?:
        strcmp($a['id'], $b['id']);
}

function visits_grouped(string $filter, array $params = []): array
{
    $grouped = [];
    foreach (
        db_run('SELECT * FROM besoeg WHERE slettet IS NULL' . $filter, $params)->fetchAll()
        as $row
    ) {
        $grouped[$row['sted']][] = row_open('besoeg', $row);
    }
    foreach ($grouped as &$list) {
        usort($list, 'visit_newest_first');
    }
    return $grouped;
}

function place_api(array $place, array $visits): array
{
    return [
        'id' => $place['id'],
        'rev' => $place['rev'],
        'navn' => $place['navn'],
        'slug' => $place['slug'],
        'by' => $place['by'],
        'lat' => $place['lat'],
        'lon' => $place['lon'],
        'bun' => $place['bun'],
        't' => $place['t'],
        'web' => $place['web'],
        'menu' => $place['menu'],
        'lukket' => (int) $place['lukket'],
        'skjult' => $place['skjult'],
        'udgivet' => $place['udgivet'],
        'besog' => array_map('visit_api', $visits),
    ];
}

function name_key(string $name): string
{
    $lower = function_exists('mb_strtolower') ? mb_strtolower($name) : strtolower($name);
    return strtr($lower, ['æ' => '{a', 'ø' => '{b', 'å' => '{c']);
}

function place_list(): array
{
    $visits = visits_grouped(' AND skjult = 0');
    $items = [];
    foreach (db_run('SELECT * FROM sted WHERE slettet IS NULL')->fetchAll() as $row) {
        $place = row_open('sted', $row);
        $seen = $visits[$place['id']] ?? [];
        $items[] = [
            'id' => $place['id'],
            'rev' => $place['rev'],
            'navn' => $place['navn'],
            'slug' => $place['slug'],
            'by' => $place['by'],
            'bun' => $place['bun'],
            'lukket' => (int) $place['lukket'],
            'skjult' => $place['skjult'],
            'bmo' => $seen === [] ? null : score_bmo($seen[0]),
            'besog' => count($seen),
            'tider' => $place['t'] !== null,
        ];
    }
    usort(
        $items,
        static fn(array $a, array $b): int => strcmp(name_key($a['navn']), name_key($b['navn'])) ?:
        strcmp($a['id'], $b['id']),
    );
    return $items;
}

function place_get(string $id): ?array
{
    $row = preg_match('/^[0-9a-f]{16}$/D', $id) === 1 ? row_find('sted', $id) : null;
    if ($row === null || $row['slettet'] !== null) {
        return null;
    }
    return place_api($row, visits_grouped(' AND sted = ?', [$id])[$id] ?? []);
}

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

function public_places(): array
{
    $visits = visits_grouped(' AND skjult = 0');
    $places = [];
    foreach (
        db_run('SELECT * FROM sted WHERE skjult = 0 AND slettet IS NULL')->fetchAll()
        as $row
    ) {
        if (!isset($visits[$row['id']])) {
            continue;
        }
        $own = $visits[$row['id']];
        $places[] = [
            'place' => row_open('sted', $row),
            'visits' => $own,
            'first' => end($own)['dato'],
        ];
    }
    usort(
        $places,
        static fn(array $a, array $b): int => strcmp($a['first'], $b['first']) ?:
        strcmp($a['place']['slug'], $b['place']['slug']),
    );
    return $places;
}

function public_leaves(): array
{
    $leaves = [];
    foreach (public_places() as $entry) {
        $place = $entry['place'];
        $leaf = [
            'navn' => $place['navn'],
            'slug' => $place['slug'],
            'by' => $place['by'],
            'lat' => $place['lat'],
            'lon' => $place['lon'],
        ];
        $leaf['besog'] = array_map(static function (array $visit): array {
            $api = visit_api($visit);
            return array_intersect_key(
                $api,
                array_flip([
                    'dato',
                    'bolle',
                    'smor',
                    'ost',
                    'kaffe',
                    'sodt',
                    'bmo',
                    'kit',
                    'ostetype',
                    'pris',
                    'prisKit',
                    'link',
                ]),
            );
        }, $entry['visits']);
        foreach (['web', 'menu'] as $field) {
            if ($place[$field] !== null) {
                $leaf[$field] = $place[$field];
            }
        }
        if ($place['lukket']) {
            $leaf['lukket'] = 1;
        }
        $station = place_station((float) $place['lat'], (float) $place['lon']);
        if ($station !== null) {
            $leaf['st'] = $station;
        }
        $leaf['bun'] = $place['bun'];
        if ($place['t'] !== null) {
            $leaf['t'] = $place['t'];
        }
        $leaves[] = json_encode($leaf, SEAL_JSON);
    }
    return $leaves;
}

function data_summary(): array
{
    $count = 0;
    $sum = 0.0;
    $latest = null;
    $places = public_places();
    foreach ($places as $entry) {
        foreach ($entry['visits'] as $visit) {
            $bmo = score_bmo($visit);
            $count++;
            $sum += $bmo;
            if ($latest === null || strcmp($visit['dato'], $latest['dato']) > 0) {
                $latest = [
                    'navn' => $entry['place']['navn'],
                    'dato' => $visit['dato'],
                    'bmo' => $bmo,
                ];
            }
        }
    }
    return [
        'anmeldelser' => $count,
        'steder' => count($places),
        'snit' => $count > 0 ? round($sum / $count, 1) : null,
        'seneste' => $latest,
    ];
}

function pending_count(): int
{
    $signed = publish_signed_leaves();
    $current = publish_leaves_by_slug(public_leaves());
    $published = (int) db_run('SELECT COALESCE(MAX(tid), 0) FROM udgivelse')->fetchColumn();
    if ($signed === null && $published > 0) {
        return (int) db_run(
            'SELECT COUNT(*) FROM (SELECT MAX(s.aendret, COALESCE((SELECT MAX(b.aendret) FROM besoeg b WHERE b.sted = s.id), 0)) AS sidst, s.udgivet AS udgivet, (s.skjult = 0 AND s.slettet IS NULL AND EXISTS (SELECT 1 FROM besoeg b WHERE b.sted = s.id AND b.skjult = 0 AND b.slettet IS NULL)) AS aaben FROM sted s) WHERE sidst > ? AND (aaben = 1 OR udgivet IS NOT NULL)',
            [$published],
        )->fetchColumn();
    }
    if ($signed === null) {
        return count($current);
    }
    $count = count(array_diff_key($signed, $current));
    foreach ($current as $slug => $text) {
        $count += ($signed[$slug] ?? null) === $text ? 0 : 1;
    }
    return $count;
}
