<?php
declare(strict_types=1);

require_once __DIR__ . '/lib/guard.php';
require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/votes.php';

serve(['GET', 'POST'], function (string $method): array {
    $now = clock();
    if ($method === 'GET') {
        return current_vote($now);
    }
    $request = read_request();
    return match ($request['action'] ?? '') {
        'start' => new_challenge('stem', $now),
        'stem' => vote($request, $now),
        'fortryd' => withdraw($request, $now),
        default => refuse(400, 'input'),
    };
});

/**
 * @param array<mixed> $request
 * @return array<string, mixed>
 */
function vote(array $request, int $now): array
{
    $device = device_code($request);
    $place = $request['sted'] ?? null;
    if (!is_string($place) || !isset(vote_candidates()[$place])) {
        refuse(400, 'input');
    }
    refuse_when_closed($now);
    return save_vote($device, $place, solved_challenge('stem', $request, $now), $now);
}

/**
 * @param array<mixed> $request
 * @return array<string, mixed>
 */
function withdraw(array $request, int $now): array
{
    $device = device_code($request);
    refuse_when_closed($now);
    return remove_vote($device, $now);
}

function refuse_when_closed(int $now): void
{
    [, $end] = vote_round($now);
    if ($now >= $end) {
        refuse(400, 'lukket');
    }
}
