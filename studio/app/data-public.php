<?php
declare(strict_types=1);

const PUBLIC_VISIT_FIELDS = [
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
];

/** @return list<array{place: Row, visits: non-empty-list<Row>, first: string}> */
function public_places(): array
{
    $visits = visits_grouped(' AND skjult = 0');
    $places = [];
    foreach (db_rows('SELECT * FROM sted WHERE skjult = 0 AND slettet IS NULL') as $row) {
        $own = $visits[$row['id']] ?? [];
        if ($own !== []) {
            $places[] = [
                'place' => row_open('sted', $row),
                'visits' => $own,
                'first' => end($own)['dato'],
            ];
        }
    }
    usort(
        $places,
        static fn(array $a, array $b): int => strcmp($a['first'], $b['first']) ?:
        strcmp($a['place']['slug'], $b['place']['slug']),
    );
    return $places;
}

/** @return list<string> */
function public_leaves(): array
{
    return array_map(
        static fn(array $entry): string => public_leaf($entry['place'], $entry['visits']),
        public_places(),
    );
}

/**
 * The text of one place in the signed list. The order of the fields is part of what is signed.
 *
 * @param Row $place
 * @param list<Row> $visits
 */
function public_leaf(array $place, array $visits): string
{
    $leaf = [
        'navn' => $place['navn'],
        'slug' => $place['slug'],
        'by' => $place['by'],
        'lat' => $place['lat'],
        'lon' => $place['lon'],
        'besog' => array_map(
            static fn(array $visit): array => array_intersect_key(
                visit_api($visit),
                array_flip(PUBLIC_VISIT_FIELDS),
            ),
            $visits,
        ),
    ];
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
    return json_exact($leaf);
}

/** @return array{anmeldelser: int, steder: int, snit: float|null, seneste: Row|null} */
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

/** The places that differ from the signed file. */
function pending_count(): int
{
    $signed = publish_signed_leaves();
    $current = publish_leaves_by_slug(public_leaves());
    $published = db_int('SELECT COALESCE(MAX(tid), 0) FROM udgivelse');
    if ($signed === null && $published > 0) {
        return db_int(
            'SELECT COUNT(*)
             FROM (
                 SELECT
                     MAX(
                         s.aendret,
                         COALESCE((SELECT MAX(b.aendret) FROM besoeg b WHERE b.sted = s.id), 0)
                     ) AS sidst,
                     s.udgivet AS udgivet,
                     (
                         s.skjult = 0
                         AND s.slettet IS NULL
                         AND EXISTS (
                             SELECT 1 FROM besoeg b
                             WHERE b.sted = s.id AND b.skjult = 0 AND b.slettet IS NULL
                         )
                     ) AS aaben
                 FROM sted s
             )
             WHERE sidst > ? AND (aaben = 1 OR udgivet IS NOT NULL)',
            [$published],
        );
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
