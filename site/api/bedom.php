<?php
declare(strict_types=1);

require_once __DIR__ . '/lib/guard.php';
require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/ratings.php';

const GRADES = ['bolle', 'ost', 'smor', 'kaffe', 'sodt'];

serve(['GET', 'POST'], function (string $method): array {
    if ($method === 'GET') {
        return ['steder' => (object) all_scores(), 'fra' => RATINGS_SHOWN_FROM];
    }
    $request = read_request();
    $now = clock();
    return match ($request['action'] ?? '') {
        'start' => new_challenge('bedom', $now),
        'bedom' => rate($request, $now),
        'slet' => take_back($request, $now),
        default => refuse(400, 'input'),
    };
});

/**
 * @param array<mixed> $request
 * @return array<string, mixed>
 */
function rate(array $request, int $now): array
{
    $places = rated_places();
    $device = device_code($request);
    $place = known_place($request, $places);
    if ($places[$place] !== 1) {
        refuse(400, 'lukket');
    }
    $grades = grades($request['k'] ?? null);
    $price = $request['pris'] ?? null;
    if ($price !== null && (!is_int($price) || $price < 5 || $price > 250)) {
        refuse(400, 'input');
    }
    $nonce = solved_challenge('bedom', $request, $now);
    return save_rating($device, $place, $grades, $price, $nonce, $now);
}

/**
 * Whoever has rated a place may take it back, also when the place is no longer on the list.
 *
 * @param array<mixed> $request
 * @return array<string, mixed>
 */
function take_back(array $request, int $now): array
{
    $device = device_code($request);
    $place = $request['sted'] ?? null;
    if (!is_string($place) || !has_rated($device, $place)) {
        $place = known_place($request, rated_places());
    }
    return remove_rating($device, $place, $now);
}

/**
 * @param array<mixed> $request
 * @param array<mixed> $places
 */
function known_place(array $request, array $places): string
{
    $place = $request['sted'] ?? null;
    return is_string($place) && isset($places[$place]) ? $place : refuse(400, 'input');
}

/** @return array{bolle: int, ost: int, smor: int, kaffe: int|null, sodt: int|null} */
function grades(mixed $given): array
{
    if (!is_array($given) || array_diff(array_keys($given), GRADES)) {
        refuse(400, 'input');
    }
    return [
        'bolle' => grade($given['bolle'] ?? null),
        'ost' => grade($given['ost'] ?? null),
        'smor' => grade($given['smor'] ?? null),
        'kaffe' => isset($given['kaffe']) ? grade($given['kaffe']) : null,
        'sodt' => isset($given['sodt']) ? grade($given['sodt']) : null,
    ];
}

function grade(mixed $grade): int
{
    return is_int($grade) && $grade >= 1 && $grade <= 6 ? $grade : refuse(400, 'input');
}
