<?php
declare(strict_types=1);

require_once __DIR__ . '/data-stations.php';

const UNVISITED_REACH = 90;
const SLUG_LETTERS = [
    'a' => 'ÀÁÂÃÄÅàáâãäåĀāĂăĄąǍǎǞǟǠǡǺǻȀȁȂȃȦȧ',
    'ae' => 'ÆæǢǣǼǽ',
    'c' => 'ÇçĆćĈĉĊċČč',
    'd' => 'Ďď',
    'e' => 'ÈÉÊËèéêëĒēĔĕĖėĘęĚěȄȅȆȇȨȩ',
    'g' => 'ĜĝĞğĠġĢģǦǧǴǵ',
    'h' => 'ĤĥȞȟ',
    'i' => 'ÌÍÎÏìíîïĨĩĪīĬĭĮįİǏǐȈȉȊȋ',
    'j' => 'Ĵĵǰ',
    'k' => 'ĶķǨǩ',
    'l' => 'ĹĺĻļĽľ',
    'n' => 'ÑñŃńŅņŇňǸǹ',
    'o' => 'ÒÓÔÕÖØòóôõöøŌōŎŏŐőƠơǑǒǪǫǬǭǾǿȌȍȎȏȪȫȬȭȮȯȰȱ',
    'r' => 'ŔŕŖŗŘřȐȑȒȓ',
    's' => 'ŚśŜŝŞşŠšȘș',
    't' => 'ŢţŤťȚț',
    'u' => 'ÙÚÛÜùúûüŨũŪūŬŭŮůŰűŲųƯưǓǔǕǖǗǘǙǚǛǜȔȕȖȗ',
    'w' => 'Ŵŵ',
    'y' => 'ÝýÿŶŷŸȲȳ',
    'z' => 'ŹźŻżŽž',
];

/** @return array<string, string> every letter with an accent and what it becomes */
function slug_letters(): array
{
    static $plain = [];
    if ($plain === []) {
        foreach (SLUG_LETTERS as $letter => $variants) {
            preg_match_all('/./u', $variants, $match);
            $plain += array_fill_keys($match[0], $letter);
        }
    }
    return $plain;
}

function slug_base(string $name): string
{
    $text = (string) preg_replace('/\p{Mn}+/u', '', strtr(strtolower($name), slug_letters()));
    return trim((string) preg_replace('/[^a-z0-9]+/', '-', $text), '-');
}

function slug_free(string $name, ?string $self): string
{
    $base = slug_base($name);
    $base = $base === '' ? 'sted' : $base;
    $slug = $base;
    for ($n = 2; ; $n++) {
        if (!slug_taken($slug, $self)) {
            return $slug;
        }
        $slug = $base . '-' . $n;
    }
}

function slug_taken(string $slug, ?string $self): bool
{
    $id = db_value('SELECT id FROM sted WHERE slug_h = ?', [lookup('slug', $slug)]);
    return $id !== false && $id !== $self;
}

/**
 * A place that the map already lists as not visited yet keeps the address it has there.
 *
 * @param Row $place
 */
function slug_unvisited(array $place, ?string $self): ?string
{
    $base = slug_base($place['navn']);
    $list = json_decode((string) @file_get_contents(app_dir() . '/flere.json'), true) ?? [];
    foreach ($base === '' ? [] : $list as [$slug, $name, $lat, $lon]) {
        $other = slug_base($name);
        $isNamesake = str_starts_with($base, $other) || str_starts_with($other, $base);
        if (
            $isNamesake &&
            metres_between($place['lat'], $place['lon'], $lat, $lon) < UNVISITED_REACH &&
            !slug_taken($slug, $self)
        ) {
            return $slug;
        }
    }
    return null;
}
