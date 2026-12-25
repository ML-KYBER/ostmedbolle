<?php
declare(strict_types=1);

$bodyType = static function (array $body): string {
    $type = $body['type'] ?? null;
    if ($type !== 'sted' && $type !== 'besoeg') {
        invalid_field('type');
    }
    return $type;
};

$bodyId = static function (array $body, string $field): string {
    $id = $body[$field] ?? null;
    if (!is_string($id) || preg_match('/^[0-9a-f]{16}$/D', $id) !== 1) {
        invalid_field($field);
    }
    return $id;
};

$bodyObject = static function (array $body, string $field): array {
    $value = $body[$field] ?? null;
    if (!is_array($value)) {
        invalid_field($field);
    }
    return $value;
};

$memberNames = static function (): array {
    $names = [];
    foreach (db_run('SELECT id, navn FROM medlem')->fetchAll() as $row) {
        $names[$row['id']] = open_sealed('medlem', 'navn', $row['id'], $row['navn']);
    }
    return $names;
};

$csvCell = static function (mixed $value): string {
    if ($value === null) {
        return '';
    }
    $text = is_string($value)
        ? $value
        : (is_float($value)
            ? rtrim(rtrim(number_format($value, 2, '.', ''), '0'), '.')
            : (string) $value);
    if (is_string($value) && $text !== '' && str_contains("=+-@\t\r", $text[0])) {
        $text = "'" . $text;
    }
    return preg_match('/[",\r\n]/', $text) === 1
        ? '"' . str_replace('"', '""', $text) . '"'
        : $text;
};

$exportRows = static function (): array {
    $rows = [];
    $visits = visits_grouped('');
    foreach (db_run('SELECT * FROM sted WHERE slettet IS NULL')->fetchAll() as $row) {
        $place = row_open('sted', $row);
        foreach ($visits[$place['id']] ?? [] as $visit) {
            $rows[] = ['place' => $place, 'visit' => $visit];
        }
    }
    usort(
        $rows,
        static fn(array $a, array $b): int => strcmp($a['visit']['dato'], $b['visit']['dato']) ?:
        strcmp($a['place']['slug'], $b['place']['slug']),
    );
    return $rows;
};

$exportCsv = static function () use ($exportRows, $csvCell): string {
    $one = static fn(float $value): string => number_format($value, 1, '.', '');
    $lines = [
        implode(',', [
            'Navn',
            'By',
            'Besøgt den',
            'Bolle',
            'Smør',
            'Ost',
            'Kaffe',
            'Sødt',
            'BMO_Score',
            'KIT_Score',
            'Oste_type',
            'Pris_BMO',
            'Pris_kit',
            'Link',
            'Skjult',
        ]),
    ];
    foreach ($exportRows() as ['place' => $place, 'visit' => $visit]) {
        $cells = [
            $place['navn'],
            $place['by'],
            $visit['dato'],
            $one((float) $visit['bolle']),
            $one((float) $visit['smor']),
            $one((float) $visit['ost']),
            $one((float) $visit['kaffe']),
            $one((float) $visit['sodt']),
            $one(score_bmo($visit)),
            $one(score_kit($visit)),
            $visit['ostetype'],
            $visit['pris'],
            $visit['pris_kit'],
            $visit['link'],
            $visit['skjult'] || $place['skjult'] ? 'ja' : 'nej',
        ];
        $lines[] = implode(',', array_map($csvCell, $cells));
    }
    return implode("\n", $lines) . "\n";
};

$exportJson = static function () use ($exportRows): string {
    $places = [];
    foreach ($exportRows() as ['place' => $place, 'visit' => $visit]) {
        $key = $place['id'];
        $places[$key] ??= [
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
            'besog' => [],
        ];
        $api = visit_api($visit);
        unset($api['id'], $api['uid'], $api['rev'], $api['note']);
        $places[$key]['besog'][] = $api;
    }
    return json_encode(
        ['v' => 1, 'steder' => array_values($places)],
        SEAL_JSON | JSON_PRETTY_PRINT,
    );
};

return [
    'hjem' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use ($memberNames): array {
            $names = $memberNames();
            $latest = db_run('SELECT nr, tid FROM udgivelse ORDER BY nr DESC LIMIT 1')->fetch();
            $log = array_map(
                static fn(array $line): array => [
                    'nr' => $line['nr'],
                    'tid' => $line['tid'],
                    'navn' => $names[$line['medlem']] ?? null,
                    'art' => $line['art'],
                    'tekst' => $line['tekst'],
                    'kaede' => substr($line['kaede'], 0, 12),
                ],
                log_lines(null, 5),
            );
            return [
                'tal' => data_summary(),
                'venter' => pending_count(),
                'udgivet' =>
                    $latest === false ? null : ['nr' => $latest['nr'], 'tid' => $latest['tid']],
                'log' => $log,
            ];
        },
    ],
    'steder' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => null,
        'run' => static fn(array $body, ?array $session): array => ['steder' => place_list()],
    ],
    'sted' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => null,
        'run' => static function (array $body, ?array $session): array {
            $place = place_get((string) param('id'));
            if ($place === null) {
                fail(404, 'mangler');
            }
            return ['sted' => $place];
        },
    ],
    'sted-gem' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static fn(array $body, ?array $session): array => place_save(
            $bodyObject($body, 'sted'),
            $session['medlem'],
        ),
    ],
    'besoeg-gem' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static fn(array $body, ?array $session): array => visit_save(
            $bodyId($body, 'sted'),
            $bodyObject($body, 'besoeg'),
            $session['medlem'],
        ),
    ],
    'skjul' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use ($bodyType, $bodyId): array {
            $type = $bodyType($body);
            $id = $bodyId($body, 'id');
            if (!is_int($body['rev'] ?? null)) {
                invalid_field('rev');
            }
            return set_hidden(
                $type,
                $id,
                $body['rev'],
                clean_flag($body['skjult'] ?? null, 'skjult') === 1,
                $session['medlem'],
            );
        },
    ],
    'slet' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use ($bodyType, $bodyId): array {
            $type = $bodyType($body);
            $id = $bodyId($body, 'id');
            if (!is_int($body['rev'] ?? null)) {
                invalid_field('rev');
            }
            return ['aendring' => trash($type, $id, $body['rev'], $session['medlem'])['aendring']];
        },
    ],
    'gendan' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static fn(array $body, ?array $session): array => restore(
            $bodyType($body),
            $bodyId($body, 'id'),
            $session['medlem'],
        ),
    ],
    'papirkurv' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => null,
        'run' => static fn(array $body, ?array $session): array => ['ting' => bin_list()],
    ],
    'fortryd' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use ($bodyId): array {
            undo($bodyId($body, 'aendring'), $session['medlem']);
            return [];
        },
    ],
    'eksport' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => ['eksport', 60, 600],
        'run' => static function (array $body, ?array $session) use (
            $exportCsv,
            $exportJson,
        ): array {
            $format = param('format');
            if ($format !== 'csv' && $format !== 'json') {
                invalid_field('format');
            }
            $name = 'bmo-anmeldelser-' . date('Y-m-d', now()) . '.' . $format;
            return ['navn' => $name, 'indhold' => $format === 'csv' ? $exportCsv() : $exportJson()];
        },
    ],
];
