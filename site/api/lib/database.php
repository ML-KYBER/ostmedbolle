<?php
declare(strict_types=1);

require_once __DIR__ . '/storage.php';

/** @param callable(PDO, int): void $build gets the version it finds, 0 for a new file */
function open_database(string $name, int $version, callable $build): PDO
{
    $file = data_folder() . "/$name.sqlite";
    $db = connect($file, ['busy_timeout = 5000']);
    if (database_version($db) === $version) {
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
    flock($lock, LOCK_UN);
    fclose($lock);
    return $db;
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
