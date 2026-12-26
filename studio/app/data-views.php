<?php
declare(strict_types=1);

/**
 * @param Row $row
 * @return Row
 */
function visit_api(array $row): array
{
    return [
        'id' => $row['id'],
        'uid' => $row['uid'],
        'rev' => $row['rev'],
        'dato' => $row['dato'],
        'bolle' => $row['bolle'],
        'smor' => $row['smor'],
        'ost' => $row['ost'],
        'kaffe' => $row['kaffe'],
        'sodt' => $row['sodt'],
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

/**
 * @param Row $a
 * @param Row $b
 */
function visit_newest_first(array $a, array $b): int
{
    if ($a['dato'] !== $b['dato']) {
        return strcmp($b['dato'], $a['dato']);
    }
    if ($a['oprettet'] !== $b['oprettet']) {
        return $b['oprettet'] <=> $a['oprettet'];
    }
    return strcmp($a['id'], $b['id']);
}

/**
 * @param array<mixed> $params
 * @return array<list<Row>> the newest first, by place
 */
function visits_grouped(string $filter, array $params = []): array
{
    $grouped = [];
    foreach (db_rows('SELECT * FROM besoeg WHERE slettet IS NULL' . $filter, $params) as $row) {
        $grouped[$row['sted']][] = row_open('besoeg', $row);
    }
    foreach (array_keys($grouped) as $place) {
        usort($grouped[$place], visit_newest_first(...));
    }
    return $grouped;
}

/**
 * @param Row $place
 * @param list<Row> $visits
 * @return Row
 */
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
        'besog' => array_map(visit_api(...), $visits),
    ];
}

/** Sorts as Danish does, with æ, ø and å last. */
function name_key(string $name): string
{
    $lower = function_exists('mb_strtolower') ? mb_strtolower($name) : strtolower($name);
    return strtr($lower, ['æ' => '{a', 'ø' => '{b', 'å' => '{c']);
}

/** @return list<Row> */
function place_list(): array
{
    $visits = visits_grouped(' AND skjult = 0');
    $items = [];
    foreach (db_rows('SELECT * FROM sted WHERE slettet IS NULL') as $row) {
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

/** @return Row|null */
function place_get(string $id): ?array
{
    $row = is_row_id($id) ? row_find('sted', $id) : null;
    if ($row === null || $row['slettet'] !== null) {
        return null;
    }
    return place_api($row, visits_grouped(' AND sted = ?', [$id])[$id] ?? []);
}

/** @return Row|null the place that a visit belongs to, with all its visits */
function place_of_visit(string $visit): ?array
{
    $place = db_value('SELECT sted FROM besoeg WHERE id = ? AND slettet IS NULL', [$visit]);
    return $place === false ? null : place_get($place);
}

/** @return list<string> the cheese of every visit that has one, as often as it was eaten */
function cheese_names(): array
{
    $rows = db_rows(
        'SELECT besoeg.id, besoeg.ostetype
         FROM besoeg JOIN sted ON sted.id = besoeg.sted
         WHERE besoeg.slettet IS NULL AND sted.slettet IS NULL',
    );
    $names = array_map(
        static fn(array $row): mixed => open_sealed(
            'besoeg',
            'ostetype',
            $row['id'],
            $row['ostetype'],
        ),
        $rows,
    );
    return array_values(array_filter($names, is_string(...)));
}
