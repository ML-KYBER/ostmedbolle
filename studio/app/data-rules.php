<?php
declare(strict_types=1);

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

function is_opening_span(mixed $span): bool
{
    if (!is_array($span) || !array_is_list($span) || count($span) !== 2) {
        return false;
    }
    [$from, $to] = $span;
    return is_int($from) && is_int($to) && $from >= 0 && $from < $to && $to <= 1800;
}

/** @return array<mixed>|null seven days of up to three spans, as [1000, 1730] */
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
            if (!is_opening_span($span)) {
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

// A calendar day, not 86400 seconds: the night the clock changes is shorter or longer.
function day_after(int $time): string
{
    return date('Y-m-d', strtotime('+1 day', $time));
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
    if ($value < '2015-01-01' || $value > day_after(now())) {
        invalid_field('dato');
    }
    return $value;
}

/** A device that still has the team's old key may not leave a note behind under it. */
function clean_note(mixed $value, ?string $stored): ?string
{
    if ($value === null || $value === $stored) {
        return $value;
    }
    try {
        $box = is_string($value) ? b64u_decode($value) : '';
    } catch (InvalidArgumentException) {
        $box = '';
    }
    if ($box === '' || strlen($box) > 4096) {
        invalid_field('note');
    }
    if ($box[0] === "\x01" && box_key($box) < (team_keys()['nr'] ?? 0)) {
        fail(403, 'laast');
    }
    return $value;
}

/**
 * What is not sent keeps the stored value, or gets its default in a new row.
 *
 * @param array<string, callable(mixed): mixed> $cleaners
 * @param array<mixed> $input
 * @param Row|null $current
 * @param Row $defaults
 * @return Row
 */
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

/**
 * @param array<mixed> $input
 * @param Row|null $current
 * @return Row
 */
function place_clean(array $input, ?array $current): array
{
    return clean_fields(
        [
            'navn' => static fn(mixed $value): string => clean_text($value, 'navn', 60),
            'by' => static fn(mixed $value): string => clean_text($value, 'by', 40),
            'lat' => static fn(mixed $value): float => clean_coordinate($value, 'lat', 90.0),
            'lon' => static fn(mixed $value): float => clean_coordinate($value, 'lon', 180.0),
            'bun' => static fn(mixed $value): int => clean_bun($value),
            't' => static fn(mixed $value): ?array => clean_hours($value),
            'web' => static fn(mixed $value): ?string => clean_address($value, 'web'),
            'menu' => static fn(mixed $value): ?string => clean_address($value, 'menu'),
            'lukket' => static fn(mixed $value): int => clean_flag($value, 'lukket'),
        ],
        $input,
        $current,
        ['t' => null, 'web' => null, 'menu' => null, 'lukket' => 0],
    );
}

/**
 * @param array<mixed> $input
 * @param Row|null $current
 * @return Row
 */
function visit_clean(array $input, ?array $current): array
{
    $score = static fn(string $field): Closure => static fn(mixed $value): float => clean_score(
        $value,
        $field,
    );
    return clean_fields(
        [
            'dato' => static fn(mixed $value): string => clean_date($value),
            'bolle' => $score('bolle'),
            'smor' => $score('smor'),
            'ost' => $score('ost'),
            'kaffe' => $score('kaffe'),
            'sodt' => $score('sodt'),
            'ostetype' => static fn(mixed $value): ?string => $value === null
                ? null
                : clean_text($value, 'ostetype', 60),
            'pris' => static fn(mixed $value): ?float => clean_price($value, 'pris'),
            'prisKit' => static fn(mixed $value): ?float => clean_price($value, 'prisKit'),
            'link' => static fn(mixed $value): ?string => clean_link($value),
            'note' => static fn(mixed $value): ?string => clean_note(
                $value,
                $current['note'] ?? null,
            ),
        ],
        $input,
        $current,
        ['ostetype' => null, 'pris' => null, 'prisKit' => null, 'link' => null, 'note' => null],
    );
}

/**
 * @param array<mixed> $input
 * @param Row $row
 */
function want_rev(array $input, array $row): void
{
    if (!is_int($input['rev'] ?? null)) {
        invalid_field('rev');
    }
    if ($input['rev'] !== $row['rev']) {
        fail(409, 'rev');
    }
}
