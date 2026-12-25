<?php
declare(strict_types=1);

/** @return string|null the field that is wrong */
function import_problem(mixed $place): ?string
{
    if (!is_array($place)) {
        return 'sted';
    }
    foreach (['navn', 'by'] as $field) {
        if (!is_string($place[$field] ?? null) || $place[$field] === '') {
            return $field;
        }
    }
    foreach (['lat', 'lon'] as $field) {
        if (!is_number($place[$field] ?? null)) {
            return $field;
        }
    }
    $visits = $place['besog'] ?? null;
    if (!is_int($place['bun'] ?? null) || !is_array($visits) || $visits === []) {
        return 'bun';
    }
    return array_all($visits, static fn(mixed $visit): bool => is_import_visit($visit))
        ? null
        : 'besog';
}

function is_import_visit(mixed $visit): bool
{
    return is_array($visit) &&
        is_string($visit['dato'] ?? null) &&
        array_all(
            SCORE_FIELDS,
            static fn(string $field): bool => is_number($visit[$field] ?? null),
        );
}

function is_number(mixed $value): bool
{
    return is_int($value) || is_float($value);
}

/**
 * @param array<mixed> $stations
 * @return bool false when the list is the same as before
 */
function stations_save(array $stations): bool
{
    $file = app_dir() . '/stations.json';
    $text = json_exact($stations) . "\n";
    if (@file_get_contents($file) === $text) {
        return false;
    }
    $temp = $file . '.ny-' . bin2hex(random_bytes(4));
    if (file_put_contents($temp, $text, LOCK_EX) === false || !rename($temp, $file)) {
        @unlink($temp);
        throw new RuntimeException('stationer');
    }
    return true;
}

/**
 * @param list<Row> $places
 * @return array{steder: int, besoeg: int}|'findes'|'kurv' the counts, or why not
 */
function import_places(array $places, bool $again): array|string
{
    return tx(static function () use ($places, $again): array|string {
        if (db_exists('SELECT 1 FROM sted')) {
            if (!$again) {
                return 'findes';
            }
            if (
                db_exists('SELECT 1 FROM sted WHERE slettet IS NOT NULL') ||
                db_exists('SELECT 1 FROM besoeg WHERE slettet IS NOT NULL')
            ) {
                return 'kurv';
            }
            db_run('DELETE FROM aendring WHERE tabel IN (?, ?)', ['sted', 'besoeg']);
            db_run('DELETE FROM besoeg');
            db_run('DELETE FROM sted');
        }
        $time = now();
        $visits = 0;
        $slugs = [];
        foreach ($places as $place) {
            $slug = $place['slug'] ?? null;
            if (!is_string($slug) || $slug === '' || isset($slugs[$slug])) {
                $slug = slug_free($place['navn'], null);
            }
            $slugs[$slug] = true;
            $id = import_place($place, $slug, $time);
            foreach ($place['besog'] as $visit) {
                visit_insert($id, bin2hex(random_bytes(16)), import_visit($visit), $time);
                $visits++;
            }
        }
        $count = ['steder' => count($places), 'besoeg' => $visits];
        log_append('import', null, $count + ['igen' => $again]);
        return $count;
    });
}

/**
 * @param Row $place
 * @return string its id
 */
function import_place(array $place, string $slug, int $time): string
{
    $id = random_id();
    row_insert(
        'sted',
        $id,
        [
            'slug_h' => lookup('slug', $slug),
            'skjult' => 0,
            'slettet' => null,
            'udgivet' => $time,
            'rev' => 1,
            'oprettet' => $time,
            'aendret' => $time,
        ],
        [
            'slug' => $slug,
            'navn' => $place['navn'],
            'by' => $place['by'],
            'lat' => (float) $place['lat'],
            'lon' => (float) $place['lon'],
            'bun' => $place['bun'],
            't' => $place['t'] ?? null,
            'web' => $place['web'] ?? null,
            'menu' => $place['menu'] ?? null,
            'lukket' => (int) ($place['lukket'] ?? 0),
        ],
    );
    return $id;
}

/**
 * A visit with scores that do not give the sums in the file stops the import.
 *
 * @param Row $visit
 * @return Row
 */
function import_visit(array $visit): array
{
    $values = [
        'dato' => $visit['dato'],
        'bolle' => (float) $visit['bolle'],
        'smor' => (float) $visit['smor'],
        'ost' => (float) $visit['ost'],
        'kaffe' => (float) $visit['kaffe'],
        'sodt' => (float) $visit['sodt'],
        'ostetype' => $visit['ostetype'] ?? null,
        'pris' => isset($visit['pris']) ? (float) $visit['pris'] : null,
        'prisKit' => isset($visit['prisKit']) ? (float) $visit['prisKit'] : null,
        'link' => $visit['link'] ?? null,
        'note' => null,
    ];
    if (!isset($visit['bmo'])) {
        return $values;
    }
    $isBmoRight = score_bmo($values) === (float) $visit['bmo'];
    if (!$isBmoRight || score_kit($values) !== (float) ($visit['kit'] ?? -1)) {
        throw new RuntimeException('karakter');
    }
    return $values;
}
