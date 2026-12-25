<?php
declare(strict_types=1);

const EXPORT_HEAD = [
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
];

/** @return list<array{place: Row, visit: Row}> every visit that is not in the bin, by date */
function export_rows(): array
{
    $rows = [];
    $visits = visits_grouped('');
    foreach (db_rows('SELECT * FROM sted WHERE slettet IS NULL') as $row) {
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
}

/** A text that looks like a formula gets an apostrophe, so a spreadsheet does not run it. */
function csv_cell(mixed $value): string
{
    $text = is_float($value)
        ? rtrim(rtrim(number_format($value, 2, '.', ''), '0'), '.')
        : (string) $value;
    if (is_string($value) && $text !== '' && str_contains("=+-@\t\r", $text[0])) {
        $text = "'" . $text;
    }
    return preg_match('/[",\r\n]/', $text) === 1
        ? '"' . str_replace('"', '""', $text) . '"'
        : $text;
}

function export_csv(): string
{
    $score = static fn(mixed $value): string => number_format((float) $value, 1, '.', '');
    $lines = [implode(',', EXPORT_HEAD)];
    foreach (export_rows() as ['place' => $place, 'visit' => $visit]) {
        $cells = [
            $place['navn'],
            $place['by'],
            $visit['dato'],
            $score($visit['bolle']),
            $score($visit['smor']),
            $score($visit['ost']),
            $score($visit['kaffe']),
            $score($visit['sodt']),
            $score(score_bmo($visit)),
            $score(score_kit($visit)),
            $visit['ostetype'],
            $visit['pris'],
            $visit['pris_kit'],
            $visit['link'],
            $visit['skjult'] || $place['skjult'] ? 'ja' : 'nej',
        ];
        $lines[] = implode(',', array_map(csv_cell(...), $cells));
    }
    return implode("\n", $lines) . "\n";
}

function export_json(): string
{
    $places = [];
    foreach (export_rows() as ['place' => $place, 'visit' => $visit]) {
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
    return json_exact(['v' => 1, 'steder' => array_values($places)], JSON_PRETTY_PRINT);
}
