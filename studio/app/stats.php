<?php
declare(strict_types=1);

require_once __DIR__ . '/query.php';

const STATS_VERSION = 1;
const STATS_HOURS_KEPT = 400 * 86400;
const STATS_MONTHS_KEPT = 25;
const STATS_MINUTES = 60;
const STATS_BLOCK = 256;
const STATS_SCHEMA = [
    'CREATE TABLE IF NOT EXISTS noegle (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        pk BLOB NOT NULL,
        sat INTEGER NOT NULL
    )',
    'CREATE TABLE IF NOT EXISTS taeller (
        t INTEGER NOT NULL,
        felt TEXT NOT NULL,
        vaerdi TEXT NOT NULL,
        n INTEGER NOT NULL,
        PRIMARY KEY (t, felt, vaerdi)
    ) WITHOUT ROWID',
    'CREATE TABLE IF NOT EXISTS minut (m INTEGER PRIMARY KEY, n INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS time (
        id INTEGER PRIMARY KEY,
        t INTEGER NOT NULL,
        boks BLOB NOT NULL
    )',
    'CREATE INDEX IF NOT EXISTS time_t ON time (t)',
    'CREATE TABLE IF NOT EXISTS dag (
        dag TEXT PRIMARY KEY,
        boks BLOB NOT NULL,
        rev INTEGER NOT NULL,
        aendret INTEGER NOT NULL
    )',
];

function stats_dir(): string
{
    if (is_test() || PHP_SAPI === 'cli') {
        $dir = getenv('BMO_DATA');
        if (is_string($dir) && $dir !== '' && $dir[0] === '/') {
            return rtrim($dir, '/');
        }
        if (is_test()) {
            return data_dir();
        }
    }
    return dirname(data_dir());
}

/** @return ($create is true ? PDO : PDO|null) */
function stats_db(bool $create = false): ?PDO
{
    $file = stats_dir() . '/stat.sqlite';
    if (!$create && !is_file($file)) {
        return null;
    }
    $conn = new PDO('sqlite:' . $file, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $conn->exec('PRAGMA busy_timeout = 5000');
    $conn->exec('PRAGMA secure_delete = ON');
    if ((int) pdo_run($conn, 'PRAGMA user_version')->fetchColumn() !== STATS_VERSION) {
        if (!$create) {
            return null;
        }
        $conn->exec('BEGIN IMMEDIATE');
        foreach (STATS_SCHEMA as $sql) {
            $conn->exec($sql);
        }
        $conn->exec('PRAGMA user_version = ' . STATS_VERSION);
        $conn->exec('COMMIT');
    }
    @chmod($file, 0600);
    return $conn;
}

/**
 * @template Result
 * @param callable(): Result $fn
 * @return Result
 */
function stats_tx(PDO $conn, callable $fn): mixed
{
    $conn->exec('BEGIN IMMEDIATE');
    try {
        $result = $fn();
        $conn->exec('COMMIT');
        return $result;
    } catch (Throwable $error) {
        $conn->exec('ROLLBACK');
        throw $error;
    }
}

/** @return non-empty-string|null */
function stats_key(PDO $conn): ?string
{
    $pk = pdo_run($conn, 'SELECT pk FROM noegle WHERE id = 1')->fetchColumn();
    return is_string($pk) && strlen($pk) === SODIUM_CRYPTO_SCALARMULT_BYTES ? $pk : null;
}

function stats_hour(int $time): int
{
    return intdiv($time, 3600) * 3600;
}

/** @param array<string, array<string, int>> $counts */
function stats_seal(string $pk, int $t, array $counts): string
{
    $secret = random_bytes(SODIUM_CRYPTO_SCALARMULT_SCALARBYTES);
    $epk = sodium_crypto_scalarmult_base($secret);
    $shared = sodium_crypto_scalarmult($secret, $pk);
    sodium_memzero($secret);
    $key = hash_hkdf('sha256', $shared, 32, 'bmo-stat/v1', $epk . $pk);
    sodium_memzero($shared);
    $json = json_encode(
        ['v' => STATS_VERSION, 't' => $t, 'taeller' => $counts],
        JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE,
    );
    $json .= str_repeat(' ', STATS_BLOCK - (strlen($json) % STATS_BLOCK));
    $iv = random_bytes(12);
    $tag = '';
    $box = openssl_encrypt(
        $json,
        'aes-256-gcm',
        $key,
        OPENSSL_RAW_DATA,
        $iv,
        $tag,
        'bmo-stat/v1|' . $t,
        16,
    );
    sodium_memzero($key);
    if (!is_string($box)) {
        throw new RuntimeException('segl');
    }
    return chr(STATS_VERSION) . $epk . $iv . $box . $tag;
}

/** Seals every hour that is over, and drops what is too old. */
function stats_close(PDO $conn, string $pk, int $now): void
{
    $hour = stats_hour($now);
    $rows = pdo_run($conn, 'SELECT t, felt, vaerdi, n FROM taeller WHERE t < ? ORDER BY t', [
        $hour,
    ]);
    $hours = [];
    foreach ($rows->fetchAll() as $row) {
        $hours[(int) $row['t']][$row['felt']][$row['vaerdi']] = (int) $row['n'];
    }
    foreach ($hours as $t => $counts) {
        pdo_run($conn, 'INSERT INTO time (t, boks) VALUES (?, ?)', [
            $t,
            stats_seal($pk, $t, $counts),
        ]);
    }
    if ($hours !== []) {
        pdo_run($conn, 'DELETE FROM taeller WHERE t < ?', [$hour]);
    }
    pdo_run($conn, 'DELETE FROM time WHERE t < ?', [$hour - STATS_HOURS_KEPT]);
    pdo_run($conn, 'DELETE FROM minut WHERE m < ?', [intdiv($now, 60) - STATS_MINUTES]);
    pdo_run($conn, 'DELETE FROM dag WHERE dag < ?', [stats_oldest_day($now)]);
}

/** @return string|null the key, when there is one */
function stats_seal_closed(?PDO $conn, int $now): ?string
{
    if ($conn === null) {
        return null;
    }
    $pk = stats_key($conn);
    if ($pk !== null) {
        stats_tx($conn, static fn() => stats_close($conn, $pk, $now));
    }
    return $pk;
}

function stats_oldest_day(int $now): string
{
    return date('Y-m-d', (int) strtotime('-' . STATS_MONTHS_KEPT . ' months', $now));
}

/**
 * @return array{array{t: int, taeller: object}, list<array{int, int}>} the hour that runs, and
 * the last sixty minutes as time and count
 */
function stats_current(PDO $conn, int $now): array
{
    $hour = stats_hour($now);
    $counts = [];
    $rows = pdo_run($conn, 'SELECT felt, vaerdi, n FROM taeller WHERE t >= ?', [$hour]);
    foreach ($rows->fetchAll() as $row) {
        $counts[$row['felt']][$row['vaerdi']] =
            ($counts[$row['felt']][$row['vaerdi']] ?? 0) + (int) $row['n'];
    }
    $minutes = [];
    $rows = pdo_run($conn, 'SELECT m, n FROM minut WHERE m >= ? ORDER BY m', [
        intdiv($now, 60) - STATS_MINUTES + 1,
    ]);
    foreach ($rows->fetchAll() as $row) {
        $minutes[] = [(int) $row['m'] * 60, (int) $row['n']];
    }
    return [['t' => $hour, 'taeller' => (object) $counts], $minutes];
}
