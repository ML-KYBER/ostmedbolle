<?php
declare(strict_types=1);

require_once __DIR__ . '/database.php';
require_once __DIR__ . '/secret.php';

const RUN_TOKEN_VERSION = '2';
const RUN_SECONDS = 7200;
const RUN_GRACE_SECONDS = 600;
const RUNS_PER_ADDRESS = 300;
const RUNS_WINDOW_SECONDS = 600;
const SAVES_PER_ADDRESS = 120;
const SAVES_WINDOW_SECONDS = 600;
const RUN_BYTES = 6000000;
const ADDRESS_BYTES = 100000000;
const ALL_BYTES = 400000000;

function now_ms(): int
{
    return (int) round(microtime(true) * 1000);
}

function runs_database(): PDO
{
    return open_database('spil', 2, function (PDO $db): void {
        $db->exec('DROP TABLE IF EXISTS runs');
        $db->exec('DROP TABLE IF EXISTS chunks');
        $db->exec(
            'CREATE TABLE runs (
                nonce TEXT PRIMARY KEY,
                game TEXT NOT NULL,
                ip TEXT NOT NULL,
                head TEXT NOT NULL,
                seq INTEGER NOT NULL,
                tick INTEGER NOT NULL,
                last INTEGER NOT NULL,
                lag REAL NOT NULL,
                paused INTEGER NOT NULL,
                pauses INTEGER NOT NULL,
                size INTEGER NOT NULL,
                flaw TEXT,
                done INTEGER NOT NULL,
                used INTEGER NOT NULL,
                made INTEGER NOT NULL
            )',
        );
        $db->exec('CREATE INDEX runs_made ON runs (made)');
        $db->exec('CREATE INDEX runs_ip ON runs (ip, made)');
        $db->exec(
            'CREATE TABLE chunks (
                nonce TEXT NOT NULL,
                seq INTEGER NOT NULL,
                body TEXT NOT NULL,
                PRIMARY KEY (nonce, seq)
            )',
        );
    });
}

/** @return array{token: string, seed: int} */
function new_run(string $game): array
{
    $nonce = bin2hex(random_bytes(8));
    $started = now_ms();
    $signature = run_signature($nonce, $started, $game);
    return [
        'token' => implode('.', [RUN_TOKEN_VERSION, $nonce, $started, $signature]),
        'seed' => run_seed($nonce),
    ];
}

function run_signature(string $nonce, int|string $started, string $game): string
{
    return keyed_hash('spil|' . RUN_TOKEN_VERSION . ".$nonce.$started.$game");
}

function run_seed(string $nonce): int
{
    return (int) hexdec(substr(keyed_hash("frø|$nonce"), 0, 8));
}

/** @return array{string, int} the nonce, and when the game started in milliseconds */
function open_run(mixed $token, string $game): array
{
    $parts = explode('.', is_string($token) ? $token : '');
    if (count($parts) !== 4) {
        refuse(400, 'token');
    }
    [$version, $nonce, $started, $signature] = $parts;
    if (
        $version !== RUN_TOKEN_VERSION ||
        !preg_match('/^[0-9a-f]{16}$/', $nonce) ||
        !ctype_digit($started) ||
        !hash_equals(run_signature($nonce, $started, $game), $signature) ||
        now_ms() - (int) $started > RUN_SECONDS * 1000
    ) {
        refuse(400, 'token');
    }
    return [$nonce, (int) $started];
}

/** @return array<string, mixed>|null */
function find_run(PDO $db, string $nonce): ?array
{
    return query_row($db, 'SELECT * FROM runs WHERE nonce = ?', [$nonce]);
}

/**
 * @param array{w: int, h: int, top: int} $field
 * @return array<string, mixed>
 */
function begin_run(
    PDO $db,
    string $nonce,
    string $game,
    string $player,
    array $field,
    int $started,
): array {
    $now = time();
    $expired = [$now - RUN_SECONDS - RUN_GRACE_SECONDS];
    query(
        $db,
        'DELETE FROM chunks WHERE nonce IN (SELECT nonce FROM runs WHERE made < ?)',
        $expired,
    );
    query($db, 'DELETE FROM runs WHERE made < ?', $expired);
    $recent = 'SELECT COUNT(*) FROM runs WHERE ip = ? AND made > ?';
    if (query_int($db, $recent, [$player, $now - RUNS_WINDOW_SECONDS]) >= RUNS_PER_ADDRESS) {
        refuse(429, 'rate');
    }
    $run = [
        'nonce' => $nonce,
        'game' => $game,
        'ip' => $player,
        'head' => json_encode(['seed' => run_seed($nonce), ...$field], JSON_THROW_ON_ERROR),
        'seq' => -1,
        'tick' => 0,
        'last' => $started,
        'lag' => 0.0,
        'paused' => 0,
        'pauses' => 0,
        'size' => 0,
        'flaw' => null,
        'done' => 0,
        'used' => 0,
        'made' => $now,
    ];
    query(
        $db,
        'INSERT INTO runs (
             nonce, game, ip, head, seq, tick, last, lag, paused, pauses, size, flaw, done, used,
             made
         )
         VALUES (
             :nonce, :game, :ip, :head, :seq, :tick, :last, :lag, :paused, :pauses, :size, :flaw,
             :done, :used, :made
         )',
        $run,
    );
    return $run;
}

function limit_run_bytes(PDO $db, string $player): void
{
    $own = 'SELECT COALESCE(SUM(size), 0) FROM runs WHERE ip = ?';
    if (
        query_int($db, 'SELECT COALESCE(SUM(size), 0) FROM runs') > ALL_BYTES ||
        query_int($db, $own, [$player]) > ADDRESS_BYTES
    ) {
        refuse(429, 'rate');
    }
}

function clear_run(PDO $db, string $nonce): void
{
    query($db, 'DELETE FROM chunks WHERE nonce = ?', [$nonce]);
    query($db, 'UPDATE runs SET size = 0 WHERE nonce = ?', [$nonce]);
}

function release_run(PDO $db, string $nonce): void
{
    query($db, 'UPDATE runs SET used = 0 WHERE nonce = ?', [$nonce]);
}

/**
 * A claimed run holds the time it was claimed, so those that are refused after the replay count too.
 *
 * @return array<string, mixed>
 */
function claim_run(PDO $db, string $nonce, string $game): array
{
    $run = find_run($db, $nonce);
    if ($run === null || $run['game'] !== $game || (int) $run['used'] !== 0) {
        refuse(400, 'token');
    }
    if ($run['flaw'] !== null) {
        refuse(400, $run['flaw']);
    }
    if ((int) $run['done'] === 0) {
        refuse(400, 'unfinished');
    }
    $now = time();
    $recent = 'SELECT COUNT(*) FROM runs WHERE ip = ? AND used > ?';
    if (query_int($db, $recent, [$run['ip'], $now - SAVES_WINDOW_SECONDS]) >= SAVES_PER_ADDRESS) {
        refuse(429, 'rate');
    }
    $claim = 'UPDATE runs SET used = ? WHERE nonce = ? AND used = 0';
    $claimed = query($db, $claim, [$now, $nonce]);
    if ($claimed->rowCount() !== 1) {
        refuse(400, 'token');
    }
    return $run;
}
