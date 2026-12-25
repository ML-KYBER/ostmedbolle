<?php
declare(strict_types=1);

$importProblem = static function (array $place): ?string {
    foreach (['navn', 'by'] as $field) {
        if (!is_string($place[$field] ?? null) || $place[$field] === '') {
            return $field;
        }
    }
    foreach (['lat', 'lon'] as $field) {
        if (!is_int($place[$field] ?? null) && !is_float($place[$field] ?? null)) {
            return $field;
        }
    }
    if (
        !is_int($place['bun'] ?? null) ||
        !is_array($place['besog'] ?? null) ||
        $place['besog'] === []
    ) {
        return 'bun';
    }
    foreach ($place['besog'] as $visit) {
        if (!is_array($visit) || !is_string($visit['dato'] ?? null)) {
            return 'besog';
        }
        foreach (SCORE_FIELDS as $field) {
            if (!is_int($visit[$field] ?? null) && !is_float($visit[$field] ?? null)) {
                return 'besog';
            }
        }
    }
    return null;
};

$storeStations = static function (array $stations): bool {
    $file = app_dir() . '/stations.json';
    $text = json_encode($stations, SEAL_JSON) . "\n";
    if (@file_get_contents($file) === $text) {
        return false;
    }
    $temp = $file . '.ny-' . bin2hex(random_bytes(4));
    if (file_put_contents($temp, $text, LOCK_EX) === false || !rename($temp, $file)) {
        @unlink($temp);
        throw new RuntimeException('stationer');
    }
    return true;
};

$importPlaces = static function (array $places, bool $again): array {
    return tx(static function () use ($places, $again): array {
        if ((int) db_run('SELECT COUNT(*) FROM sted')->fetchColumn() > 0) {
            if (!$again) {
                return ['afvist' => 'findes'];
            }
            if (
                (int) db_run('SELECT COUNT(*) FROM sted WHERE slettet IS NOT NULL')->fetchColumn() +
                    (int) db_run(
                        'SELECT COUNT(*) FROM besoeg WHERE slettet IS NOT NULL',
                    )->fetchColumn() >
                0
            ) {
                return ['afvist' => 'kurv'];
            }
            db_run('DELETE FROM aendring WHERE tabel IN (?, ?)', ['sted', 'besoeg']);
            db_run('DELETE FROM besoeg');
            db_run('DELETE FROM sted');
        }
        $time = now();
        $visits = 0;
        $slugs = [];
        foreach ($places as $place) {
            $slug =
                is_string($place['slug'] ?? null) &&
                $place['slug'] !== '' &&
                !isset($slugs[$place['slug']])
                    ? $place['slug']
                    : slug_free($place['navn'], null);
            $slugs[$slug] = true;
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
            foreach ($place['besog'] as $visit) {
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
                if (
                    isset($visit['bmo']) &&
                    (score_bmo($values) !== (float) $visit['bmo'] ||
                        score_kit($values) !== (float) ($visit['kit'] ?? -1))
                ) {
                    throw new RuntimeException('karakter');
                }
                visit_insert($id, bin2hex(random_bytes(16)), $values, $time);
                $visits++;
            }
        }
        log_append('import', null, [
            'steder' => count($places),
            'besoeg' => $visits,
            'igen' => $again,
        ]);
        return ['steder' => count($places), 'besoeg' => $visits];
    });
};

return [
    'importer' => [
        'help' => 'Henter stederne ind fra en fil: importer <fil.json> [--igen]',
        'run' => static function (array $args) use (
            $importProblem,
            $importPlaces,
            $storeStations,
        ): int {
            $again = in_array('--igen', $args, true);
            $files = array_values(
                array_filter($args, static fn(string $arg): bool => $arg !== '--igen'),
            );
            if (count($files) !== 1 || str_starts_with($files[0], '--')) {
                echo "Brug: importer <fil.json> [--igen]\n";
                return 2;
            }
            $text = @file_get_contents($files[0]);
            $data = $text === false ? null : json_decode($text, true, 16);
            $places = is_array($data) ? $data['steder'] ?? null : null;
            if (!is_array($places) || $places === [] || !array_is_list($places)) {
                echo "Filen kan ikke læses som en liste af steder.\n";
                return 2;
            }
            foreach ($places as $index => $place) {
                $problem = is_array($place) ? $importProblem($place) : 'sted';
                if ($problem !== null) {
                    echo 'Sted ' . ($index + 1) . ' har en fejl i feltet ' . $problem . ".\n";
                    return 2;
                }
            }
            $result = $importPlaces($places, $again);
            if (isset($result['afvist'])) {
                echo $result['afvist'] === 'findes'
                    ? "Der er allerede steder. Brug --igen for at hente dem ind på ny.\n"
                    : "Papirkurven er ikke tom. Gendan eller ryd den først.\n";
                return 1;
            }
            if (is_array($data['stationer'] ?? null) && $storeStations($data['stationer'])) {
                echo "Stationslisten er opdateret.\n";
            }
            echo 'Hentet ' .
                $result['steder'] .
                ' steder og ' .
                $result['besoeg'] .
                " besøg ind.\n";
            return 0;
        },
    ],
    'ryd' => [
        'help' => 'Tømmer papirkurven for alt, der er slettet for mere end 30 dage siden',
        'run' => static function (array $args): int {
            $count = tx(static fn(): int => bin_purge(null));
            echo 'Ryddet: ' . $count . " ting.\n";
            return 0;
        },
    ],
];
