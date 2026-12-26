<?php
declare(strict_types=1);

require_once __DIR__ . '/database.php';
require_once __DIR__ . '/secret.php';

const CHALLENGE_VERSION = 'v1';
const CHALLENGE_BITS = 18;
const CHALLENGE_MIN_SECONDS = 4;
const CHALLENGE_MAX_SECONDS = 1800;

/** @return array{c: string, bits: int} */
function new_challenge(string $purpose, int $now): array
{
    $challenge = implode('.', [CHALLENGE_VERSION, bin2hex(random_bytes(8)), $now, CHALLENGE_BITS]);
    return [
        'c' => $challenge . '.' . keyed_hash("$purpose|$challenge"),
        'bits' => CHALLENGE_BITS,
    ];
}

/**
 * @param array<mixed> $request
 * @return string the nonce, to be spent when the request is carried out
 */
function solved_challenge(string $purpose, array $request, int $now): string
{
    $challenge = is_string($request['c'] ?? null) ? $request['c'] : '';
    $parts = explode('.', $challenge);
    if (count($parts) !== 5 || !own_challenge($purpose, $parts)) {
        refuse(400, 'token');
    }
    $age = $now - (int) $parts[2];
    if ($age < CHALLENGE_MIN_SECONDS) {
        refuse(400, 'tid');
    }
    if ($age > CHALLENGE_MAX_SECONDS) {
        refuse(400, 'token');
    }
    if (!is_solution($challenge, $request['n'] ?? null)) {
        refuse(400, 'arbejde');
    }
    return $parts[1];
}

/** @param array{string, string, string, string, string} $parts */
function own_challenge(string $purpose, array $parts): bool
{
    [$version, , , $bits, $signature] = $parts;
    $signed = implode('.', array_slice($parts, 0, 4));
    return $version === CHALLENGE_VERSION &&
        $bits === (string) CHALLENGE_BITS &&
        hash_equals(keyed_hash("$purpose|$signed"), $signature);
}

function is_solution(string $challenge, mixed $number): bool
{
    return is_int($number) &&
        $number >= 0 &&
        $number <= 4294967295 &&
        leading_zero_bits(hash('sha256', "$challenge:$number", true)) >= CHALLENGE_BITS;
}

function leading_zero_bits(string $hash): int
{
    $bits = 0;
    foreach (str_split($hash) as $byte) {
        if ($byte !== "\0") {
            return $bits + 8 - strlen(decbin(ord($byte)));
        }
        $bits += 8;
    }
    return $bits;
}

function spend_challenge(PDO $db, string $nonce, int $now): void
{
    $sql = 'INSERT INTO brugt (nonce, t) VALUES (?, ?) ON CONFLICT (nonce) DO NOTHING';
    if (query($db, $sql, [$nonce, $now])->rowCount() === 0) {
        refuse(400, 'token');
    }
}

function forget_spent_challenges(PDO $db, int $now): void
{
    query($db, 'DELETE FROM brugt WHERE t < ?', [$now - CHALLENGE_MAX_SECONDS - 60]);
}
