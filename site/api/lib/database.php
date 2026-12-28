<?php
declare(strict_types=1);

require_once __DIR__ . '/http.php';
require_once __DIR__ . '/storage.php';

/** Written in the file once nothing deleted before `secure_delete` was on is left in it. */
const CLEANED_FILE = 1;

/** @param callable(PDO, int): void $build gets the version it finds, 0 for a new file */
function open_database(string $name, int $version, callable $build): PDO
{
    $file = data_folder() . "/$name.sqlite";
    $db = connect($file, ['busy_timeout = 5000', 'secure_delete = ON']);
    if (database_version($db) === $version && is_cleaned($db)) {
        return $db;
    }
    $lock = open_file(data_folder() . "/$name.lock", 'c');
    flock($lock, LOCK_EX);
    $found = database_version($db);
    if ($found !== $version) {
        @chmod($file, 0600);
        $db->exec('PRAGMA journal_mode = WAL');
        $build($db, $found);
        $db->exec("PRAGMA user_version = $version");
    }
    if (!is_cleaned($db)) {
        clean_file($db);
    }
    flock($lock, LOCK_UN);
    fclose($lock);
    return $db;
}

function is_cleaned(PDO $db): bool
{
    return query_int($db, 'PRAGMA application_id') === CLEANED_FILE;
}

/** Whoever comes meanwhile waits at the lock. When it fails the next request tries again. */
function clean_file(PDO $db): void
{
    try {
        $db->exec('VACUUM');
        $isBusy = query_int($db, 'PRAGMA wal_checkpoint(TRUNCATE)') !== 0;
        if (!$isBusy) {
            $db->exec('PRAGMA application_id = ' . CLEANED_FILE);
        }
    } catch (PDOException $error) {
        log_failure($error);
    }
}

/** @param list<string> $pragmas */
function connect(string $file, array $pragmas): PDO
{
    $db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    foreach ($pragmas as $pragma) {
        $db->exec("PRAGMA $pragma");
    }
    return $db;
}

function database_version(PDO $db): int
{
    return query_int($db, 'PRAGMA user_version');
}

/** @param array<mixed> $values */
function query(PDO $db, string $sql, array $values = []): PDOStatement
{
    $statement = $db->prepare($sql);
    $statement->execute($values);
    return $statement;
}

/** @param array<mixed> $values */
function query_int(PDO $db, string $sql, array $values = []): int
{
    return (int) query($db, $sql, $values)->fetchColumn();
}

/**
 * @param array<mixed> $values
 * @return array<string, mixed>|null
 */
function query_row(PDO $db, string $sql, array $values = []): ?array
{
    return query($db, $sql, $values)->fetch(PDO::FETCH_ASSOC) ?: null;
}

/**
 * @template Result
 * @param callable(): Result $work
 * @return Result
 */
function transaction(PDO $db, callable $work): mixed
{
    $db->exec('BEGIN IMMEDIATE');
    try {
        $result = $work();
        $db->exec('COMMIT');
        return $result;
    } catch (Throwable $error) {
        $db->exec('ROLLBACK');
        throw $error;
    }
}
