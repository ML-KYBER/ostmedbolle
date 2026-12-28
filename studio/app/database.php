<?php
declare(strict_types=1);

require_once __DIR__ . '/query.php';
require_once __DIR__ . '/schema.php';

function data_dir_ready(): string
{
    $dir = data_dir();
    if (!is_dir($dir) && !@mkdir($dir, 0700) && !is_dir($dir)) {
        throw new RuntimeException('data');
    }
    if ((fileperms($dir) & 0777) !== 0700) {
        chmod($dir, 0700);
    }
    return $dir;
}

/**
 * @template Result
 * @param callable(): Result $fn
 * @return Result
 */
function setup_lock(callable $fn): mixed
{
    static $depth = 0;
    if ($depth > 0) {
        return $fn();
    }
    $handle = fopen(data_dir_ready() . '/studio.lock', 'c');
    if ($handle === false || !flock($handle, LOCK_EX)) {
        throw new RuntimeException('laas');
    }
    $depth++;
    try {
        return $fn();
    } finally {
        $depth--;
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }
    $file = data_dir_ready() . '/studio.sqlite';
    $conn = new PDO('sqlite:' . $file, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $conn->exec('PRAGMA busy_timeout = 5000');
    $conn->exec('PRAGMA foreign_keys = ON');
    $conn->exec('PRAGMA secure_delete = ON');
    if (!schema_ready($conn)) {
        setup_lock(static function () use ($conn): void {
            if (!schema_ready($conn)) {
                schema_version($conn) === null ? schema_create($conn) : schema_upgrade($conn);
            }
        });
    }
    $pdo = $conn;
    return $pdo;
}

/** @param array<mixed> $values */
function db_run(string $sql, array $values = []): PDOStatement
{
    return pdo_run(db(), $sql, $values);
}

/**
 * @param array<mixed> $values
 * @return Row|null
 */
function db_row(string $sql, array $values = []): ?array
{
    return db_run($sql, $values)->fetch() ?: null;
}

/**
 * @param array<mixed> $values
 * @return array<int, Row>
 */
function db_rows(string $sql, array $values = []): array
{
    return db_run($sql, $values)->fetchAll();
}

/**
 * The first column of the first row, false when there is no row.
 *
 * @param array<mixed> $values
 */
function db_value(string $sql, array $values = []): mixed
{
    return db_run($sql, $values)->fetchColumn();
}

/** @param array<mixed> $values */
function db_int(string $sql, array $values = []): int
{
    return (int) db_value($sql, $values);
}

/** @param array<mixed> $values */
function db_exists(string $sql, array $values = []): bool
{
    return db_value($sql, $values) !== false;
}

function key_sync(): void
{
    key_use(schema_key_version(db_value("SELECT v FROM meta WHERE k = 'schema'")));
}

function meta_read(string $key): mixed
{
    $blob = db_value('SELECT v FROM meta WHERE k = ?', [$key]);
    return $blob === false ? null : open_sealed('meta', 'v', $key, $blob);
}

function meta_write(string $key, mixed $value): void
{
    db_run('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', [
        $key,
        seal('meta', 'v', $key, $value),
    ]);
}

function in_tx(): bool
{
    return db()->inTransaction();
}

/**
 * @template Result
 * @param callable(): Result $fn
 * @return Result
 */
function tx(callable $fn): mixed
{
    $pdo = db();
    if ($pdo->inTransaction()) {
        return $fn();
    }
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        key_sync();
        $result = $fn();
        $pdo->exec('COMMIT');
        return $result;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->exec('ROLLBACK');
        }
        throw $error;
    }
}
