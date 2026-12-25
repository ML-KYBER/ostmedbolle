<?php
declare(strict_types=1);

/**
 * @param array{string, int, int}|null $limit name, requests, seconds
 * @param callable(array<string, mixed>): array<string, mixed> $run
 * @return Route
 */
function open_route(string $method, ?array $limit, callable $run): array
{
    return ['method' => $method, 'needs' => null, 'limit' => $limit, 'run' => $run];
}

/**
 * @param array{string, int, int}|null $limit name, requests, seconds
 * @param callable(array<string, mixed>, Session): array<string, mixed> $run
 * @return Route
 */
function member_route(string $method, ?array $limit, callable $run): array
{
    return ['method' => $method, 'needs' => 'session', 'limit' => $limit, 'run' => $run];
}

/**
 * For a member who has shown the passkey again within the last five minutes.
 *
 * @param array{string, int, int}|null $limit name, requests, seconds
 * @param callable(array<string, mixed>, Session): array<string, mixed> $run
 * @return Route
 */
function stepup_route(string $method, ?array $limit, callable $run): array
{
    return ['method' => $method, 'needs' => 'stepup', 'limit' => $limit, 'run' => $run];
}
