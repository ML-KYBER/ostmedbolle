<?php
declare(strict_types=1);

const STATION_REACH = 1200;
const UNVISITED_REACH = 90;
const SCORE_FIELDS = ['bolle', 'smor', 'ost', 'kaffe', 'sodt'];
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

function round1(float $x): float
{
    return floor($x * 10 + 0.5) / 10;
}

function score_bmo(array $visit): float
{
    $ost = (float) $visit['ost'];
    $bolle = (float) $visit['bolle'];
    $smor = (float) $visit['smor'];
    $spread = max($ost, $bolle, $smor) - min($ost, $bolle, $smor);
    return round1(($ost * 2 + $bolle * 3 + $smor) / 6 - $spread / 12);
}

function score_kit(array $visit): float
{
    $all = array_map(static fn(string $field): float => (float) $visit[$field], SCORE_FIELDS);
    $spread = max($all) - min($all);
    return round1(
        ((float) $visit['sodt'] * 2 +
            (float) $visit['kaffe'] +
            (float) $visit['ost'] * 2 +
            (float) $visit['bolle'] * 3 +
            (float) $visit['smor']) /
            9 -
            $spread / 18,
    );
}

function slug_base(string $name): string
{
    static $fold = null;
    if ($fold === null) {
        $fold = [];
        foreach (SLUG_LETTERS as $plain => $letters) {
            foreach (preg_split('//u', $letters, -1, PREG_SPLIT_NO_EMPTY) as $letter) {
                $fold[$letter] = $plain;
            }
        }
    }
    $text = (string) preg_replace('/\p{Mn}+/u', '', strtr(strtolower($name), $fold));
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
    $id = db_run('SELECT id FROM sted WHERE slug_h = ?', [lookup('slug', $slug)])->fetchColumn();
    return $id !== false && $id !== $self;
}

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

function metres_between(float $lat, float $lon, float $otherLat, float $otherLon): float
{
    return hypot(
        ($lat - $otherLat) * 111320,
        ($lon - $otherLon) * 111320 * cos(deg2rad(($lat + $otherLat) / 2)),
    );
}

function station_list(): array
{
    static $list = null;
    if ($list === null) {
        $json = @file_get_contents(app_dir() . '/stations.json');
        $list = $json === false ? null : json_decode($json, true, 8);
        if (!is_array($list)) {
            throw new RuntimeException('stationer');
        }
    }
    return $list;
}

function place_station(float $lat, float $lon): ?array
{
    $best = null;
    foreach (station_list() as $index => $station) {
        foreach (
            $station['punkter'] ?? [[$station['lat'], $station['lon']]]
            as [$pointLat, $pointLon]
        ) {
            $metres = metres_between($lat, $lon, $pointLat, $pointLon);
            if ($best === null || $metres < $best[1]) {
                $best = [$index, $metres];
            }
        }
    }
    return $best !== null && $best[1] <= STATION_REACH ? [$best[0], (int) round($best[1])] : null;
}

function invalid_field(string $field): never
{
    fail(422, 'ugyldig', ['felt' => $field]);
}

function clean_text(mixed $value, string $field, int $max): string
{
    if (!is_string($value)) {
        invalid_field($field);
    }
    $value = trim($value);
    if (preg_match('/^[^\p{Cc}]{1,' . $max . '}$/Du', $value) !== 1) {
        invalid_field($field);
    }
    return $value;
}

function clean_number(mixed $value, string $field, float $min, float $max): float
{
    if (
        (!is_int($value) && !is_float($value)) ||
        !is_finite((float) $value) ||
        $value < $min ||
        $value > $max
    ) {
        invalid_field($field);
    }
    return (float) $value;
}

function clean_coordinate(mixed $value, string $field, float $limit): float
{
    return round(clean_number($value, $field, -$limit, $limit), 6);
}

function clean_score(mixed $value, string $field): float
{
    $score = clean_number($value, $field, 0.0, 7.0);
    if ($score * 2 !== floor($score * 2)) {
        invalid_field($field);
    }
    return $score;
}

function clean_price(mixed $value, string $field): ?float
{
    if ($value === null) {
        return null;
    }
    $price = clean_number($value, $field, 0.0, 2000.0);
    if (abs($price * 100 - round($price * 100)) > 1e-6) {
        invalid_field($field);
    }
    return round($price, 2);
}

function clean_flag(mixed $value, string $field): int
{
    if ($value === true || $value === 1) {
        return 1;
    }
    if ($value === false || $value === 0) {
        return 0;
    }
    invalid_field($field);
}

function clean_bun(mixed $value): int
{
    if (!is_int($value) || $value < 1 || $value > 6) {
        invalid_field('bun');
    }
    return $value;
}

function clean_hours(mixed $value): ?array
{
    if ($value === null) {
        return null;
    }
    if (!is_array($value) || !array_is_list($value) || count($value) !== 7) {
        invalid_field('t');
    }
    foreach ($value as $day) {
        if (!is_array($day) || !array_is_list($day) || count($day) > 3) {
            invalid_field('t');
        }
        foreach ($day as $span) {
            if (
                !is_array($span) ||
                !array_is_list($span) ||
                count($span) !== 2 ||
                !is_int($span[0]) ||
                !is_int($span[1]) ||
                $span[0] < 0 ||
                $span[0] >= $span[1] ||
                $span[1] > 1800
            ) {
                invalid_field('t');
            }
        }
    }
    return $value;
}

function clean_address(mixed $value, string $field): ?string
{
    if ($value === null) {
        return null;
    }
    if (
        !is_string($value) ||
        strlen($value) > 200 ||
        preg_match('#^https://[A-Za-z0-9][A-Za-z0-9._~:/?\#\[\]@!$&()*+,;=%-]*$#D', $value) !== 1
    ) {
        invalid_field($field);
    }
    return $value;
}

function clean_link(mixed $value): ?string
{
    if ($value === null) {
        return null;
    }
    if (
        !is_string($value) ||
        preg_match(
            '#^https://(?:www\.)?instagram\.com/(p|reel)/([A-Za-z0-9_-]{5,30})(?:[/?\#].*)?$#D',
            trim($value),
            $match,
        ) !== 1
    ) {
        invalid_field('link');
    }
    return 'https://www.instagram.com/' . $match[1] . '/' . $match[2] . '/';
}

function clean_date(mixed $value): string
{
    if (
        !is_string($value) ||
        preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $value, $match) !== 1 ||
        !checkdate((int) $match[2], (int) $match[3], (int) $match[1])
    ) {
        invalid_field('dato');
    }
    if ($value < '2015-01-01' || $value > date('Y-m-d', now() + 86400)) {
        invalid_field('dato');
    }
    return $value;
}

function clean_note(mixed $value): ?string
{
    if ($value === null) {
        return null;
    }
    try {
        $size = is_string($value) ? strlen(b64u_decode($value)) : 0;
    } catch (InvalidArgumentException) {
        $size = 0;
    }
    if ($size < 1 || $size > 4096) {
        invalid_field('note');
    }
    return $value;
}

function clean_fields(array $cleaners, array $input, ?array $current, array $defaults): array
{
    $out = [];
    foreach ($cleaners as $field => $clean) {
        $stored = $current[$field] ?? null;
        if (array_key_exists($field, $input)) {
            $out[$field] =
                $current !== null && $input[$field] === $stored ? $stored : $clean($input[$field]);
        } elseif ($current !== null) {
            $out[$field] = $stored;
        } else {
            $out[$field] = array_key_exists($field, $defaults) ? $defaults[$field] : $clean(null);
        }
    }
    return $out;
}

function place_clean(array $input, ?array $current): array
{
    return clean_fields(
        [
            'navn' => static fn(mixed $v): string => clean_text($v, 'navn', 60),
            'by' => static fn(mixed $v): string => clean_text($v, 'by', 40),
            'lat' => static fn(mixed $v): float => clean_coordinate($v, 'lat', 90.0),
            'lon' => static fn(mixed $v): float => clean_coordinate($v, 'lon', 180.0),
            'bun' => static fn(mixed $v): int => clean_bun($v),
            't' => static fn(mixed $v): ?array => clean_hours($v),
            'web' => static fn(mixed $v): ?string => clean_address($v, 'web'),
            'menu' => static fn(mixed $v): ?string => clean_address($v, 'menu'),
            'lukket' => static fn(mixed $v): int => clean_flag($v, 'lukket'),
        ],
        $input,
        $current,
        ['t' => null, 'web' => null, 'menu' => null, 'lukket' => 0],
    );
}

function visit_clean(array $input, ?array $current): array
{
    $score = static fn(string $field): Closure => static fn(mixed $v): float => clean_score(
        $v,
        $field,
    );
    return clean_fields(
        [
            'dato' => static fn(mixed $v): string => clean_date($v),
            'bolle' => $score('bolle'),
            'smor' => $score('smor'),
            'ost' => $score('ost'),
            'kaffe' => $score('kaffe'),
            'sodt' => $score('sodt'),
            'ostetype' => static fn(mixed $v): ?string => $v === null
                ? null
                : clean_text($v, 'ostetype', 60),
            'pris' => static fn(mixed $v): ?float => clean_price($v, 'pris'),
            'prisKit' => static fn(mixed $v): ?float => clean_price($v, 'prisKit'),
            'link' => static fn(mixed $v): ?string => clean_link($v),
            'note' => static fn(mixed $v): ?string => clean_note($v),
        ],
        $input,
        $current,
        ['ostetype' => null, 'pris' => null, 'prisKit' => null, 'link' => null, 'note' => null],
    );
}

function want_rev(array $input, array $row): void
{
    if (!is_int($input['rev'] ?? null)) {
        invalid_field('rev');
    }
    if ($input['rev'] !== $row['rev']) {
        fail(409, 'rev');
    }
}
